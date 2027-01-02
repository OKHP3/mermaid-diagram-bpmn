/**
 * bpmn-router.ts
 *
 * Orthogonal routing on the layout's grid.
 *
 * The grid has a vertical line through every column and one in every channel
 * between columns, and the same for rows. A connector is the cheapest path along
 * those lines that never enters an occupied cell, so no line can cross a shape.
 * Bends, crossings and shared lines cost extra. Nothing here knows about pixels.
 */

export type Side = 'E' | 'W' | 'N' | 'S';
const DIRECTIONS: readonly Side[] = ['E', 'W', 'N', 'S'];
const DX = [1, -1, 0, 0];
const DY = [0, 0, -1, 1];
const OPPOSITE = [1, 0, 3, 2];

export interface GridPoint { x: number; y: number }

/** A cell end: the center point, and what leaving or entering each side costs. */
export interface Terminal {
  x: number;
  y: number;
  sides: Partial<Record<Side, number>>;
}

/** A whole line as an end: any point on `y`, entered in direction `side`. */
export interface LineTerminal { line: number; side: 'N' | 'S'; near: number }

export interface RouteRequest {
  from: Terminal;
  to: Terminal | LineTerminal;
  /** Rows of the grid the path may use, inclusive. */
  minY: number;
  maxY: number;
  /** Connectors with the same key may share a line near that end. */
  fromKey: string;
  toKey: string;
  /** Connectors of one pair, such as a question and its answer, run side by side. */
  pair?: string;
  /** Rows of pools it has to go around. It passes them on the line beside all pools, and gets there between two of them. */
  barred?: (y: number) => boolean;
}

export interface Route {
  /** Grid points from the source's center to the target's, corners included. */
  points: GridPoint[];
  exit: Side;
  entry: Side;
}

const BEND = 3;
const CROSSING = 1.4;
const SHARED_LINE = 12;
const SHARED_END = 1.5;
const SHARED_CHANNEL = 0.3;
const FACING_CORNER = 1.5;
/** Just enough to choose the partner's way among equals. */
const BESIDE = 0.04;

/** The arms of a corner entered in direction `d` and left in direction `next`: 0 to 3. */
const cornerKind = (d: number, next: number) => (d < 2 ? OPPOSITE[d] * 2 + next - 2 : next * 2 + OPPOSITE[d] - 2);
const directionOf = (a: GridPoint, b: GridPoint) => (b.x > a.x ? 0 : b.x < a.x ? 1 : b.y < a.y ? 2 : 3);

class Heap {
  private keys: number[] = [];
  private values: number[] = [];
  get size() { return this.keys.length; }
  push(key: number, value: number) {
    const { keys, values } = this;
    let i = keys.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (keys[parent] <= key) break;
      keys[i] = keys[parent];
      values[i] = values[parent];
      i = parent;
    }
    keys[i] = key;
    values[i] = value;
  }
  pop(): number {
    const { keys, values } = this;
    const top = values[0];
    const key = keys.pop()!;
    const value = values.pop()!;
    const n = keys.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= n) break;
        if (child + 1 < n && keys[child + 1] < keys[child]) child++;
        if (keys[child] >= key) break;
        keys[i] = keys[child];
        values[i] = values[child];
        i = child;
      }
      keys[i] = key;
      values[i] = value;
    }
    return top;
  }
}

/** The connectors on one unit of line, counted by their ends, so a busy line is as quick to price as an empty one. */
class Traffic {
  total = 0;
  private readonly counts = new Map<string, number>();
  of(key: string): number { return this.counts.get(key) ?? 0; }
  add(request: RouteRequest) {
    this.total++;
    const { fromKey, toKey, pair } = request;
    const keys = [fromKey, toKey, fromKey + toKey];
    if (pair !== undefined) keys.push(pair, ...keys.map(key => `${pair}\n${key}`));
    for (const key of keys) this.counts.set(key, this.of(key) + 1);
  }
}

export class Router {
  private readonly cost: Float64Array;
  private readonly stamp: Int32Array;
  private readonly came: Int32Array;
  private round = 0;
  /** Steps taken so far, over all connectors. */
  work = 0;
  /** Connectors on each unit of line, by the unit's first point. */
  private readonly across = new Map<number, Traffic>();
  private readonly down = new Map<number, Traffic>();
  /** Corners at each point, counted by the two sides they join: `horizontal * 2 + vertical`. */
  private readonly turns: Int32Array;
  /** Connectors that pass straight through a point. */
  private readonly passAcross: Int32Array;
  private readonly passDown: Int32Array;
  /** The least it costs to get from row line 0 to each other one. */
  private readonly depth: Float64Array;

  constructor(
    private readonly width: number,
    private readonly height: number,
    /** Cells that hold a shape, as `y * width + x`. */
    private readonly blocked: ReadonlySet<number>,
    /** Whether a line runs through cells rather than between them. */
    private readonly centerX: (x: number) => boolean,
    private readonly centerY: (y: number) => boolean,
    /** Whether a line runs in the open between two pools, the best place for a message. */
    private readonly openY: (y: number) => boolean,
    /** Relative length of the step from row line `y` to `y + 1`. */
    private readonly stepY: (y: number) => number,
    /** Steps the search may take, over all connectors. After that they get plain paths. */
    private readonly budget = Infinity,
    /** The line to the right of all pools, for connectors that go around one. */
    private readonly outer = -1,
  ) {
    const states = width * height * 4;
    this.cost = new Float64Array(states);
    this.stamp = new Int32Array(states);
    this.came = new Int32Array(states);
    this.turns = new Int32Array(states);
    this.passAcross = new Int32Array(width * height);
    this.passDown = new Int32Array(width * height);
    this.depth = new Float64Array(height);
    for (let y = 1; y < height; y++) this.depth[y] = this.depth[y - 1] + stepY(y - 1) - BESIDE;
  }

  private shareCost(users: Traffic | undefined, request: RouteRequest, both: string, center: boolean): number {
    if (!users) return 0;
    const twins = users.of(both);
    const joined = users.of(request.fromKey) + users.of(request.toKey) - 2 * twins;
    let strangers = users.total - joined - twins;
    let cost = 0;
    if (request.pair !== undefined && users.of(request.pair)) {
      // Partners that share an end are no strangers already. Counting them twice would pay for a detour.
      const near = (key: string) => users.of(`${request.pair}\n${key}`);
      strangers -= users.of(request.pair) - near(request.fromKey) - near(request.toKey) + near(both);
      cost -= BESIDE;
    // Two other connectors between the same shapes must not hide each other.
    } else cost += twins * SHARED_LINE;
    // A trunk is one line, however many branches it has.
    return cost + (center ? strangers * SHARED_LINE + (joined ? SHARED_END : 0) : (strangers + joined) * SHARED_CHANNEL);
  }

  /**
   * A corner and an earlier one that share one arm and point the other way with the
   * second would overlap unless their tracks happen to be in the right order.
   */
  private cornerCost(point: number, d: number, next: number): number {
    const kind = cornerKind(d, next);
    return FACING_CORNER * (this.turns[point * 4 + (kind ^ 1)] + this.turns[point * 4 + (kind ^ 2)]);
  }

  /** Finds the cheapest path and records it, so later connectors avoid it. */
  route(request: RouteRequest): Route | undefined {
    const { from, to } = request;
    // A loop is short, and has no plain path.
    const loop = 'x' in to && to.x === from.x && to.y === from.y;
    return loop || this.work < this.budget ? this.search(request) : this.plain(request);
  }

  /**
   * A path without a search, for diagrams too large to try every way: an elbow where
   * it is free, or else through the channels, which hold no shapes.
   */
  private plain(request: RouteRequest): Route {
    const { from, to } = request;
    const down = ('line' in to ? to.line : to.y) > from.y;
    // The cheapest side, but never the top or bottom that faces away.
    const pick = (sides: Terminal['sides'], away: Side) => {
      const open = DIRECTIONS.filter(side => sides[side] !== undefined);
      const fit = open.filter(side => side !== away);
      return (fit.length ? fit : open).reduce((a, b) => (sides[b]! < sides[a]! ? b : a));
    };
    const beside = (end: GridPoint, side: Side) => ({ x: end.x + DX[DIRECTIONS.indexOf(side)], y: end.y + DY[DIRECTIONS.indexOf(side)] });
    const upright = (side: Side) => side === 'N' || side === 'S';
    const start = { x: from.x, y: from.y };
    const exit = pick(from.sides, down ? 'N' : 'S');
    let entry: Side;
    let ways: GridPoint[][];
    if (request.barred) {
      // Out of the pool in the channel beside the shape, along the gap, past the pools, and in again the same way.
      const around = (end: GridPoint, side: Side, way: 1 | -1) => {
        const next = beside(end, side);
        const x = upright(side) ? end.x + 1 : next.x;
        let y = end.y;
        while (!this.openY(y)) y += way;
        return [next, { x, y: next.y }, { x, y }, { x: this.outer, y }];
      };
      const way = [start, ...around(start, exit, down ? 1 : -1)];
      if ('line' in to) {
        entry = to.side;
        ways = [[...way, { x: this.outer, y: to.line }, { x: to.near, y: to.line }]];
      } else {
        const end = { x: to.x, y: to.y };
        entry = pick(to.sides, down ? 'S' : 'N');
        ways = [[...way, ...around(end, entry, down ? -1 : 1).reverse(), end]];
      }
    } else if ('line' in to) {
      entry = to.side;
      const out = beside(from, exit);
      const past = upright(exit) ? [{ x: from.x + 1, y: out.y }, { x: from.x + 1, y: to.line }] : [{ x: out.x, y: to.line }];
      ways = [...(exit === (down ? 'S' : 'N') ? [[start, { x: from.x, y: to.line }]] : []), [start, out, ...past]];
    } else {
      const end = { x: to.x, y: to.y };
      entry = pick(to.sides, down ? 'S' : 'N');
      const p = beside(from, exit);
      const q = beside(to, entry);
      const turn = upright(exit) ? { x: from.x, y: to.y } : { x: to.x, y: from.y };
      const faces = upright(exit) !== upright(entry) && [[start, turn, exit], [end, turn, entry]].every(([a, b, side]) => {
        const next = beside(a as GridPoint, side as Side);
        return Math.sign((b as GridPoint).x - (a as GridPoint).x) === next.x - (a as GridPoint).x && Math.sign((b as GridPoint).y - (a as GridPoint).y) === next.y - (a as GridPoint).y;
      });
      const row = to.y + (down ? -1 : 1);
      const channels = !upright(exit) && !upright(entry) ? (p.x === q.x ? [] : [{ x: p.x, y: row }, { x: q.x, y: row }])
        : !upright(exit) ? [{ x: p.x, y: q.y }]
          : !upright(entry) ? [{ x: q.x, y: p.y }]
            : p.y === q.y ? [] : [{ x: to.x - 1, y: p.y }, { x: to.x - 1, y: q.y }];
      ways = [...(faces ? [[start, turn, end]] : []), [start, p, ...channels, q, end]];
    }
    const steps = (way: GridPoint[]) => way.flatMap((point, i) => {
      const next = way[i + 1];
      if (!next) return [point];
      const length = Math.abs(next.x - point.x) + Math.abs(next.y - point.y);
      return Array.from({ length }, (_, n) => ({ x: point.x + Math.sign(next.x - point.x) * n, y: point.y + Math.sign(next.y - point.y) * n }));
    });
    const paths = ways.map(steps);
    const free = (path: GridPoint[]) => path.slice(1, 'line' in to ? undefined : -1).every(({ x, y }) => !this.blocked.has(y * this.width + x));
    const points = paths.find(free) ?? paths[paths.length - 1];
    this.record(points, request);
    return { points: corners(points), exit, entry };
  }

  private search(request: RouteRequest): Route | undefined {
    const { width, height, cost, stamp, came } = this;
    const { from, to, minY, maxY, barred } = request;
    const round = ++this.round;
    const heap = new Heap();
    const line = 'line' in to ? to : undefined;
    const cell = 'line' in to ? undefined : to;
    const both = request.fromKey + request.toKey;
    // Never more than the rest of the way really costs: its length, and the turn it cannot do without.
    const { depth } = this;
    const estimate = (x: number, y: number, d: number) => cell
      ? Math.abs(x - cell.x) * (1 - BESIDE) + Math.abs(depth[y] - depth[cell.y]) + ((d < 2 ? y !== cell.y : x !== cell.x) ? BEND : 0)
      : Math.abs(depth[y] - depth[line!.line]) + (d < 2 ? BEND : 0);
    const relax = (state: number, value: number, previous: number, x: number, y: number) => {
      if (stamp[state] === round && cost[state] <= value) return;
      stamp[state] = round;
      cost[state] = value;
      came[state] = previous;
      heap.push(value + estimate(x, y, state & 3), state);
    };
    for (let d = 0; d < 4; d++) {
      const price = from.sides[DIRECTIONS[d]];
      const x = from.x + DX[d];
      const y = from.y + DY[d];
      if (price === undefined || x < 0 || x >= width || y < minY || y > maxY) continue;
      relax((y * width + x) * 4 + d, price, -1, x, y);
    }
    let best = Infinity;
    let final = -1;
    let entry = 0;
    while (heap.size) {
      const state = heap.pop();
      this.work++;
      const d = state & 3;
      const point = state >> 2;
      const x = point % width;
      const y = (point - x) / width;
      const here = cost[state];
      if (here + estimate(x, y, d) >= best) break;
      if (cell) {
        for (let into = 0; into < 4; into++) {
          if (x + DX[into] !== cell.x || y + DY[into] !== cell.y || into === OPPOSITE[d]) continue;
          const price = cell.sides[DIRECTIONS[OPPOSITE[into]]];
          if (price === undefined) continue;
          const total = here + price + (into === d ? 0 : BEND);
          if (total < best) { best = total; final = state; entry = into; }
        }
      } else if (y === line!.line && x !== this.outer) {
        const into = line!.side === 'S' ? 3 : 2;
        if (into !== OPPOSITE[d]) {
          const total = here + (into === d ? 0 : BEND) + Math.abs(x - line!.near) * 0.2;
          if (total < best) { best = total; final = state; entry = into; }
        }
      }
      for (let next = 0; next < 4; next++) {
        if (next === OPPOSITE[d]) continue;
        const nx = x + DX[next];
        const ny = y + DY[next];
        if (nx < 0 || nx >= width || ny < minY || ny > maxY || this.blocked.has(ny * width + nx)) continue;
        const horizontal = next < 2;
        if (nx === this.outer ? !barred || (horizontal && !this.openY(y)) : barred?.(ny) || (x === this.outer && !this.openY(y))) continue;
        const unit = Math.min(y, ny) * width + Math.min(x, nx);
        const center = horizontal ? this.centerY(y) : this.centerX(x);
        let value = here + (horizontal ? 1 : this.stepY(Math.min(y, ny)))
          + this.shareCost((horizontal ? this.across : this.down).get(unit), request, both, center)
          + (center ? 0 : horizontal && this.openY(y) ? 0.1 : 0.15);
        if (next !== d) value += BEND + this.cornerCost(point, d, next);
        else value += CROSSING * (horizontal ? this.passDown : this.passAcross)[point];
        relax((ny * width + nx) * 4 + next, value, state, nx, ny);
      }
    }
    if (final < 0) return undefined;

    const points: GridPoint[] = [];
    let exit = 0;
    for (let state = final; state >= 0; state = came[state]) {
      const x = (state >> 2) % width;
      points.push({ x, y: ((state >> 2) - x) / width });
      exit = state & 3;
    }
    points.push({ x: from.x, y: from.y });
    points.reverse();
    if (cell) points.push({ x: cell.x, y: cell.y });
    this.record(points, request);
    return { points: corners(points), exit: DIRECTIONS[exit], entry: DIRECTIONS[cell ? OPPOSITE[entry] : entry] };
  }

  /** How untidy the drawing is so far: bends, crossings, length, and lines on top of each other. */
  score(): number {
    let total = this.bends * BEND + this.steps * 0.5 + this.shared;
    this.passAcross.forEach((count, point) => { total += CROSSING * 2 * count * this.passDown[point]; });
    return total;
  }

  private bends = 0;
  private steps = 0;
  private shared = 0;

  private record(points: GridPoint[], request: RouteRequest) {
    const { width } = this;
    this.steps += points.length - 1;
    this.bends += corners(points).length - 2;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const horizontal = a.y === b.y;
      const unit = Math.min(a.y, b.y) * width + Math.min(a.x, b.x);
      const lines = horizontal ? this.across : this.down;
      let users = lines.get(unit);
      if (!users) lines.set(unit, users = new Traffic());
      if (horizontal ? this.centerY(a.y) : this.centerX(a.x)) this.shared += this.shareCost(users, request, request.fromKey + request.toKey, true);
      users.add(request);
      const c = points[i + 1];
      if (c && (c.y === b.y) === horizontal) {
        (horizontal ? this.passAcross : this.passDown)[b.y * width + b.x]++;
      } else if (c) {
        this.turns[(b.y * width + b.x) * 4 + cornerKind(directionOf(a, b), directionOf(b, c))]++;
      }
    }
  }
}

/** Drops the points between corners. */
export function corners(points: GridPoint[]): GridPoint[] {
  return points.filter((point, i) => {
    const a = points[i - 1];
    const b = points[i + 1];
    return !a || !b || !((a.x === point.x && b.x === point.x) || (a.y === point.y && b.y === point.y));
  });
}

// ── Tracks ────────────────────────────────────────────────────────────────────

/** A straight run inside a channel, with the way the path turns at each end. */
export interface Run {
  a: number;
  b: number;
  /** Turn at `a` and at `b`: -1 toward lower coordinates, 1 toward higher. */
  turnA: number;
  turnB: number;
  /**
   * Exact position at each end, when it is fixed by a port on a shape. Runs that
   * end on the same line at different positions do not touch.
   */
  exactA?: number;
  exactB?: number;
  track: number;
}

const overlaps = (p: Run, q: Run) => p.a <= q.b && q.a <= p.b;
/** Whether the end of one run lies strictly inside another. On the same line, their ports decide. */
const within = (value: number, exact: number | undefined, run: Run) =>
  (value > run.a || (value === run.a && exact !== undefined && run.exactA !== undefined && exact > run.exactA + 1))
  && (value < run.b || (value === run.b && exact !== undefined && run.exactB !== undefined && exact < run.exactB - 1));

/** Crossings when `p` is on a lower track than `q`. */
const crossings = (p: Run, q: Run) =>
  Number(p.turnA > 0 && within(p.a, p.exactA, q)) + Number(p.turnB > 0 && within(p.b, p.exactB, q))
  + Number(q.turnA < 0 && within(q.a, q.exactA, p)) + Number(q.turnB < 0 && within(q.b, q.exactB, p))
  + 4 * collisions(p, q);

/**
 * Corners at the same spot that turn into each other when `p` is on a lower track
 * than `q`, so the two would lie on top of each other.
 */
export function collisions(p: Run, q: Run): number {
  let count = 0;
  for (const [at, turn, exact] of [[p.a, p.turnA, p.exactA], [p.b, p.turnB, p.exactB]] as const) {
    if (turn <= 0 || exact === undefined) continue;
    if (q.a === at && q.turnA < 0 && q.exactA !== undefined && Math.abs(q.exactA - exact) < 2) count++;
    if (q.b === at && q.turnB < 0 && q.exactB !== undefined && Math.abs(q.exactB - exact) < 2) count++;
  }
  return count;
}

/**
 * Gives overlapping runs separate tracks, in the order that crosses least.
 * Returns the number of tracks used.
 */
export function assignTracks(runs: Run[]): number {
  const order: Run[] = [];
  for (const run of [...runs].sort((p, q) => (q.b - q.a) - (p.b - p.a))) {
    // The cost of each slot against that of the first. One slot on, one more run lies below.
    let best = 0;
    let cost = 0;
    let total = 0;
    order.forEach((other, i) => {
      if (overlaps(run, other)) total += crossings(other, run) - crossings(run, other);
      if (total < cost) { cost = total; best = i + 1; }
    });
    order.splice(best, 0, run);
  }
  let count = 0;
  order.forEach((run, i) => {
    run.track = 0;
    for (let j = 0; j < i; j++) {
      if (overlaps(order[j], run)) run.track = Math.max(run.track, order[j].track + 1);
    }
    count = Math.max(count, run.track + 1);
  });
  return count;
}
