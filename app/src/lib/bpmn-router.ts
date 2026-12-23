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

/** The arms of a corner entered in direction `d` and left in direction `next`: 0 to 3. */
function cornerKind(d: number, next: number): number {
  const arms = [OPPOSITE[d], next];
  const horizontal = arms.find(arm => arm < 2)!;
  const vertical = arms.find(arm => arm > 1)!;
  return horizontal * 2 + (vertical - 2);
}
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

export class Router {
  private readonly cost: Float64Array;
  private readonly stamp: Int32Array;
  private readonly came: Int32Array;
  private round = 0;
  /** Connectors on each unit of line, by the unit's first point. */
  private readonly across = new Map<number, RouteRequest[]>();
  private readonly down = new Map<number, RouteRequest[]>();
  /** Corners at each point, by the two sides they join: `horizontal * 2 + vertical`. */
  private readonly turns = new Map<number, number[]>();
  /** Connectors that pass straight through a point. */
  private readonly passAcross = new Map<number, number>();
  private readonly passDown = new Map<number, number>();

  constructor(
    private readonly width: number,
    private readonly height: number,
    /** Cells that hold a shape, as `y * width + x`. */
    private readonly blocked: ReadonlySet<number>,
    /** Whether a line runs through cells rather than between them. */
    private readonly centerX: (x: number) => boolean,
    private readonly centerY: (y: number) => boolean,
    /** Relative length of the step from row line `y` to `y + 1`. */
    private readonly stepY: (y: number) => number,
  ) {
    const states = width * height * 4;
    this.cost = new Float64Array(states);
    this.stamp = new Int32Array(states);
    this.came = new Int32Array(states);
  }

  private shareCost(users: RouteRequest[] | undefined, request: RouteRequest, center: boolean): number {
    if (!users) return 0;
    let cost = 0;
    for (const user of users) {
      const start = user.fromKey === request.fromKey;
      const end = user.toKey === request.toKey;
      // Two connectors between the same shapes must not hide each other.
      if (start && end) cost += SHARED_LINE;
      else cost += center ? (start || end ? SHARED_END : SHARED_LINE) : SHARED_CHANNEL;
    }
    return cost;
  }

  /**
   * A corner and an earlier one that share one arm and point the other way with the
   * second would overlap unless their tracks happen to be in the right order.
   */
  private cornerCost(point: number, d: number, next: number): number {
    const earlier = this.turns.get(point);
    if (!earlier) return 0;
    const kind = cornerKind(d, next);
    let cost = 0;
    for (const other of earlier) if ((kind ^ other) === 1 || (kind ^ other) === 2) cost += FACING_CORNER;
    return cost;
  }

  /** Finds the cheapest path and records it, so later connectors avoid it. */
  route(request: RouteRequest): Route | undefined {
    const { width, height, cost, stamp, came } = this;
    const { from, to, minY, maxY } = request;
    const round = ++this.round;
    const heap = new Heap();
    const line = 'line' in to ? to : undefined;
    const cell = 'line' in to ? undefined : to;
    const estimate = (x: number, y: number) => cell
      ? Math.abs(x - cell.x) * 0.9 + Math.abs(y - cell.y) * 0.3
      : Math.abs(y - line!.line) * 0.3;
    const relax = (state: number, value: number, previous: number, x: number, y: number) => {
      if (stamp[state] === round && cost[state] <= value) return;
      stamp[state] = round;
      cost[state] = value;
      came[state] = previous;
      heap.push(value + estimate(x, y), state);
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
      const d = state & 3;
      const point = state >> 2;
      const x = point % width;
      const y = (point - x) / width;
      const here = cost[state];
      if (here + estimate(x, y) >= best) break;
      if (cell) {
        for (let into = 0; into < 4; into++) {
          if (x + DX[into] !== cell.x || y + DY[into] !== cell.y || into === OPPOSITE[d]) continue;
          const price = cell.sides[DIRECTIONS[OPPOSITE[into]]];
          if (price === undefined) continue;
          const total = here + price + (into === d ? 0 : BEND);
          if (total < best) { best = total; final = state; entry = into; }
        }
      } else if (y === line!.line) {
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
        const unit = Math.min(y, ny) * width + Math.min(x, nx);
        const center = horizontal ? this.centerY(y) : this.centerX(x);
        let value = here + (horizontal ? 1 : this.stepY(Math.min(y, ny)))
          + this.shareCost((horizontal ? this.across : this.down).get(unit), request, center)
          + (center ? 0 : 0.15);
        if (next !== d) value += BEND + this.cornerCost(point, d, next);
        else value += CROSSING * ((horizontal ? this.passDown : this.passAcross).get(point) ?? 0);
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
    let total = this.bends * BEND + this.steps * 0.5;
    for (const [point, count] of this.passAcross) total += CROSSING * 2 * count * (this.passDown.get(point) ?? 0);
    for (const [lines, center] of [[this.across, (unit: number) => this.centerY(Math.floor(unit / this.width))], [this.down, (unit: number) => this.centerX(unit % this.width)]] as const) {
      for (const [unit, users] of lines) {
        if (users.length > 1 && center(unit)) {
          users.forEach((user, i) => { total += this.shareCost(users.slice(0, i), user, true); });
        }
      }
    }
    return total;
  }

  private bends = 0;
  private steps = 0;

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
      const users = lines.get(unit);
      if (users) users.push(request);
      else lines.set(unit, [request]);
      const c = points[i + 1];
      if (c && (c.y === b.y) === horizontal) {
        const pass = horizontal ? this.passAcross : this.passDown;
        const key = b.y * width + b.x;
        pass.set(key, (pass.get(key) ?? 0) + 1);
      } else if (c) {
        const key = b.y * width + b.x;
        const kind = cornerKind(directionOf(a, b), directionOf(b, c));
        const kinds = this.turns.get(key);
        if (kinds) kinds.push(kind);
        else this.turns.set(key, [kind]);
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
const within = (value: number, run: Run) => value > run.a && value < run.b;

/** Crossings when `p` is on a lower track than `q`. */
const crossings = (p: Run, q: Run) =>
  Number(p.turnA > 0 && within(p.a, q)) + Number(p.turnB > 0 && within(p.b, q))
  + Number(q.turnA < 0 && within(q.a, p)) + Number(q.turnB < 0 && within(q.b, p))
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
    let best = 0;
    let cost = Infinity;
    for (let slot = 0; slot <= order.length; slot++) {
      let total = 0;
      order.forEach((other, i) => {
        if (overlaps(run, other)) total += i < slot ? crossings(other, run) : crossings(run, other);
      });
      if (total < cost) { cost = total; best = slot; }
    }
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
