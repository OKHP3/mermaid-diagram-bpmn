/**
 * bpmn-layout.ts
 *
 * Lane-aware layered layout with orthogonal routing for bpmn-beta diagrams.
 *
 * The engine works on a logical grid and only then assigns coordinates:
 *
 *   1. Rank    Every node gets one global column. Sequence flows advance the
 *              column; message flows keep the receiver at or after the sender,
 *              so collaborations read left to right across pools.
 *   2. Band    Each lane (or pool without lanes) is one horizontal band. Nodes
 *              that share a column inside a band are stacked on separate rows.
 *   3. Route   Every flow is routed on grid lines: along a free row, down a
 *              free column, or through the channels between columns and rows.
 *              A flow never passes through a node.
 *   4. Tracks  Flows that share a channel get separate tracks unless they
 *              fork from one source or join into one target.
 *   5. Measure Labels are wrapped, never truncated. Columns, rows and
 *              channels grow to fit the text and the tracks they carry.
 *
 * The same engine serves the SVG renderers (pixel metrics) and the text
 * renderer (character-cell metrics). It is framework-free and deterministic.
 */
import { BpmnDb, BpmnNode, BpmnFlow } from './bpmn-db';

export interface Point {
  x: number;
  y: number;
}

/** A block of wrapped text. `x` is the anchor and `y` the vertical center of the block. */
export interface TextLayout {
  lines: string[];
  x: number;
  y: number;
  lineHeight: number;
  anchor: 'start' | 'middle' | 'end';
}

export interface BpmnLayoutNode {
  id: string;
  /** Center of the shape. */
  x: number;
  y: number;
  width: number;
  height: number;
  label: TextLayout;
}

export interface BpmnLayoutEdge {
  /** Flow id, unique per diagram. */
  id: string;
  from: string;
  to: string;
  kind: BpmnFlow['kind'];
  /** Border-to-border route. Consecutive points share x or y, except for associations. */
  points: Point[];
  label?: TextLayout;
}

export interface PoolLayout {
  id: string;
  label: string;
  lines: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  headerWidth: number;
}

export interface LaneLayout extends PoolLayout {
  poolId: string;
}

export interface BpmnLayout {
  nodes: BpmnLayoutNode[];
  edges: BpmnLayoutEdge[];
  pools: PoolLayout[];
  lanes: LaneLayout[];
  /** The drawing occupies the box from (0, 0) to (width, height). */
  width: number;
  height: number;
  hasPools: boolean;
}

export type MeasureText = (text: string, fontSize: number, bold?: boolean) => number;

export interface LayoutMetrics {
  taskWidth: number;
  taskHeight: number;
  taskPadX: number;
  taskPadY: number;
  eventSize: number;
  gatewaySize: number;
  noteWidth: number;
  noteHeight: number;
  /** Font size of labels inside tasks and headers. */
  fontSize: number;
  /** Font size of labels beside events and gateways, and on flows. */
  smallFontSize: number;
  lineHeight: number;
  /** Widest label beside an event or gateway before it wraps. */
  labelWidth: number;
  /** Distance between a shape and the label beside it. */
  labelGap: number;
  /** Narrowest gap between two columns. */
  columnGap: number;
  /** Narrowest gap between two rows of one band. */
  rowGap: number;
  /** Smallest half height of a row. */
  rowHalf: number;
  /** Distance between two tracks of one channel. */
  track: number;
  /** Distance from a column to the first track of the channel beside it. */
  stub: number;
  /** Space kept in front of a target for its arrowhead. */
  arrow: number;
  /** Clearance of a self loop above its node. */
  loop: number;
  poolHeader: number;
  laneHeader: number;
  /** Extra header width for each further line of a rotated label. */
  headerLine: number;
  bandPadX: number;
  bandPadY: number;
  poolGap: number;
  margin: number;
  /** Pool and lane names read bottom to top when true, left to right when false. */
  rotateHeaders: boolean;
  /** Distance of a flow label above its line. */
  edgeLabelLift: number;
  /** Character cells: every coordinate is a whole number and a label line is one cell high. */
  cells: boolean;
  measure: MeasureText;
}

const NARROW = new Set("iIl.,:;'|!jtfr()[]{} ".split(''));
const WIDE = new Set('mwMW@%'.split(''));

/** Approximates the width of sans-serif text without a browser or font files. */
export const estimateTextWidth: MeasureText = (text, fontSize, bold) => {
  let units = 0;
  for (const ch of text) {
    if (NARROW.has(ch)) units += 0.3;
    else if (WIDE.has(ch)) units += 0.86;
    else if (ch >= 'A' && ch <= 'Z') units += 0.68;
    else if (ch > '\u2e7f') units += 1;
    else units += 0.54;
  }
  return units * fontSize * (bold ? 1.06 : 1);
};

export const PIXEL_METRICS: LayoutMetrics = {
  taskWidth: 132, taskHeight: 64, taskPadX: 10, taskPadY: 9,
  eventSize: 36, gatewaySize: 48, noteWidth: 132, noteHeight: 44,
  fontSize: 12, smallFontSize: 11, lineHeight: 15,
  labelWidth: 116, labelGap: 5,
  columnGap: 52, rowGap: 26, rowHalf: 32,
  track: 12, stub: 16, arrow: 20, loop: 16,
  poolHeader: 30, laneHeader: 28, headerLine: 15,
  bandPadX: 26, bandPadY: 20, poolGap: 30, margin: 16,
  rotateHeaders: true, edgeLabelLift: 5, cells: false,
  measure: estimateTextWidth,
};

/** Character-cell metrics for terminal output. A shape spans x - w/2 to x + w/2 inclusive. */
export const CELL_METRICS: LayoutMetrics = {
  taskWidth: 20, taskHeight: 2, taskPadX: 2, taskPadY: 0.5,
  eventSize: 2, gatewaySize: 2, noteWidth: 20, noteHeight: 2,
  fontSize: 1, smallFontSize: 1, lineHeight: 1,
  labelWidth: 18, labelGap: 1,
  columnGap: 4, rowGap: 2, rowHalf: 1,
  track: 2, stub: 2, arrow: 2, loop: 2,
  poolHeader: 0, laneHeader: 0, headerLine: 0,
  bandPadX: 2, bandPadY: 1, poolGap: 1, margin: 0,
  rotateHeaders: false, edgeLabelLift: 0, cells: true,
  measure: text => [...text].length,
};

/** Greedy word wrap. Long words are split so that no line exceeds `maxWidth`. */
export function wrapText(text: string | undefined, maxWidth: number, measure: (s: string) => number): string[] {
  const words = (text ?? '').trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  const push = () => { if (line) lines.push(line); line = ''; };
  for (let word of words) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= maxWidth) { line = joined; continue; }
    push();
    while (measure(word) > maxWidth && [...word].length > 1) {
      const chars = [...word];
      let cut = chars.length - 1;
      while (cut > 1 && measure(chars.slice(0, cut).join('')) > maxWidth) cut--;
      lines.push(chars.slice(0, cut).join(''));
      word = chars.slice(cut).join('');
    }
    line = word;
  }
  push();
  return lines;
}

type Side = 'l' | 'r' | 't' | 'b';
type Seg =
  | { t: 'row'; at: number }
  | { t: 'col'; at: number }
  | Lane<'v'>
  | Lane<'h'>;

/**
 * A stretch of a route inside a channel. In a column channel, `left` and `right` list the rows it
 * leaves toward that side. In a row channel they list the columns where it turns up and down.
 */
interface Lane<T extends 'v' | 'h'> {
  t: T;
  at: number;
  key: string;
  track: number;
  lo: number;
  hi: number;
  left: number[];
  right: number[];
}

interface Vertex {
  node: BpmnNode;
  index: number;
  rank: number;
  band: number;
  row: number;
  /** Row index across all bands. */
  grow: number;
  depth: number;
  out: Link[];
  inc: Link[];
  state?: 1 | 2;
  ports: Set<Side>;
  loop: boolean;
  size: { w: number; h: number };
  lines: string[];
  outside: boolean;
  labelSide: 'above' | 'below' | 'inside';
}

interface Link {
  flow: BpmnFlow;
  from: Vertex;
  to: Vertex;
  min: number;
  feedback: boolean;
}

interface Band {
  poolId?: string;
  laneId?: string;
  label: string;
  rows: number;
  first: number;
  top: number;
  height: number;
  padTop: number;
  padBottom: number;
}

interface Route {
  flow: BpmnFlow;
  from: Vertex;
  to: Vertex;
  start: Side;
  end: Side;
  segs: Seg[];
  direct?: boolean;
  /** Where the label sits: a column channel beside a row or row channel, or beside the source. */
  label?: { v: number; row?: number; h?: Lane<'h'>; drop?: boolean; source?: boolean };
}

const SEQUENCE = new Set(['sequence', 'conditional', 'default']);
const cellKey = (col: number, grow: number) => `${col}:${grow}`;

export function layoutGraph(db: BpmnDb, options: Partial<LayoutMetrics> = {}): BpmnLayout {
  const m: LayoutMetrics = { ...PIXEL_METRICS, ...options };
  // In cell mode sizes are even, so that centers and borders fall on whole cells.
  const even = (n: number) => m.cells ? Math.ceil(n) + (Math.ceil(n) % 2) : n;
  const snap = (n: number) => m.cells ? Math.round(n) : n;
  /** Height a label block adds beside a shape. In cell mode the first line shares the border row. */
  const beside = (lines: number) => lines ? m.labelGap + lines * m.lineHeight - (m.cells ? 1 : 0) : 0;
  const pools = db.getPools();
  const lanes = db.getLanes();
  const hasPools = pools.length > 0;

  // ---- Bands ----------------------------------------------------------------
  const bands: Band[] = [];
  const bandOf = new Map<string, number>();
  const blank = { rows: 0, first: 0, top: 0, height: 0, padTop: 0, padBottom: 0 };
  for (const pool of pools) {
    const own = lanes.filter(lane => lane.poolId === pool.id);
    if (own.length === 0) {
      bandOf.set(`${pool.id}:`, bands.length);
      bands.push({ poolId: pool.id, label: pool.label, ...blank });
    }
    for (const lane of own) {
      if (!bandOf.has(`${pool.id}:`)) bandOf.set(`${pool.id}:`, bands.length);
      bandOf.set(`${pool.id}:${lane.id}`, bands.length);
      bands.push({ poolId: pool.id, laneId: lane.id, label: lane.label, ...blank });
    }
  }
  let freeBand = -1;
  const bandFor = (node: BpmnNode): number => {
    const found = node.poolId === undefined ? undefined
      : bandOf.get(`${node.poolId}:${node.laneId ?? ''}`) ?? bandOf.get(`${node.poolId}:`);
    if (found !== undefined) return found;
    if (freeBand < 0) { freeBand = bands.length; bands.push({ label: '', ...blank }); }
    return freeBand;
  };

  // ---- Graph ----------------------------------------------------------------
  const vertices = new Map<string, Vertex>();
  db.getNodes().forEach((node, index) => {
    if (vertices.has(node.id)) return;
    vertices.set(node.id, {
      node, index, rank: 0, band: -1, row: -1, grow: -1, depth: 0, out: [], inc: [],
      ports: new Set(), loop: false, size: { w: 0, h: 0 }, lines: [], outside: false, labelSide: 'inside',
    });
  });
  const flows = db.getFlows().filter(flow => vertices.has(flow.source) && vertices.has(flow.target));
  for (const flow of flows) {
    const from = vertices.get(flow.source)!, to = vertices.get(flow.target)!;
    if (from === to) { from.loop = true; continue; }
    if (flow.kind === 'association') continue;
    const link: Link = { flow, from, to, min: flow.kind === 'message' ? 0 : 1, feedback: false };
    from.out.push(link);
    to.inc.push(link);
  }
  const all = [...vertices.values()];

  // ---- Rank: break cycles, then longest path ---------------------------------
  const order: Vertex[] = [];
  const roots = [
    ...all.filter(v => v.node.kind === 'event' && v.node.position === 'start'),
    ...all.filter(v => v.inc.length === 0),
    ...all,
  ];
  for (const root of roots) {
    if (root.state) continue;
    root.state = 1;
    const stack: { v: Vertex; next: number }[] = [{ v: root, next: 0 }];
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const link = frame.v.out[frame.next++];
      if (!link) { frame.v.state = 2; order.push(frame.v); stack.pop(); }
      else if (link.to.state === 1) link.feedback = true;
      else if (!link.to.state) { link.to.state = 1; stack.push({ v: link.to, next: 0 }); }
    }
  }
  order.reverse();
  for (const v of order) {
    for (const link of v.out) if (!link.feedback) link.to.rank = Math.max(link.to.rank, v.rank + link.min);
  }
  // A late entry sits just before its first successor instead of in the first column.
  for (let i = order.length - 1; i >= 0; i--) {
    const v = order[i];
    const forward = v.out.filter(link => !link.feedback);
    if (forward.length && v.inc.every(link => link.feedback)) {
      v.rank = Math.max(v.rank, Math.min(...forward.map(link => link.to.rank - link.min)));
    }
    v.depth = Math.max(0, ...forward.map(link => link.to.depth + 1));
  }
  // An annotation sits in the column of the element it describes.
  const partner = new Map<Vertex, Vertex>();
  for (const flow of flows) {
    if (flow.kind !== 'association') continue;
    const a = vertices.get(flow.source)!, b = vertices.get(flow.target)!;
    const note = a.node.kind === 'note' ? a : b.node.kind === 'note' ? b : undefined;
    if (note && note !== (note === a ? b : a) && !partner.has(note)) partner.set(note, note === a ? b : a);
  }
  const isFloating = (v: Vertex) => partner.has(v) && v.out.length === 0 && v.inc.length === 0;
  for (const v of all) {
    v.band = v.node.poolId === undefined && partner.has(v) ? -1 : bandFor(v.node);
  }
  for (const [note, other] of partner) {
    if (note.band < 0) note.band = other.band < 0 ? bandFor(note.node) : other.band;
    if (isFloating(note)) note.rank = other.rank;
  }

  // ---- Rows inside each band -------------------------------------------------
  const taken = new Set<string>();
  const place = (v: Vertex, wanted: number) => {
    for (let d = 0; ; d++) {
      for (const row of d === 0 ? [wanted] : [wanted + d, wanted - d]) {
        if (row < 0 || taken.has(`${v.band}:${v.rank}:${row}`)) continue;
        taken.add(`${v.band}:${v.rank}:${row}`);
        v.row = row;
        bands[v.band].rows = Math.max(bands[v.band].rows, row + 1);
        return;
      }
    }
  };
  // The longest branch continues straight; shorter branches step down one row each.
  const branches = new Map<Vertex, Link[]>();
  const sequenceOut = (v: Vertex) => {
    if (!branches.has(v)) {
      branches.set(v, v.out.filter(link => !link.feedback && link.min === 1 && link.to.band === v.band)
        .sort((a, b) => b.to.depth - a.to.depth));
    }
    return branches.get(v)!;
  };
  const ranked = all.filter(v => !isFloating(v)).sort((a, b) => a.rank - b.rank || a.index - b.index);
  for (const v of ranked) {
    const wanted = v.inc
      .filter(link => !link.feedback && link.min === 1 && link.from.band === v.band && link.from.row >= 0)
      .map(link => link.from.row + sequenceOut(link.from).indexOf(link));
    place(v, wanted.length ? Math.min(...wanted) : 0);
  }
  for (const v of all.filter(isFloating)) {
    const other = partner.get(v)!;
    place(v, other.band === v.band ? other.row + 1 : 0);
  }
  let rowCount = 0;
  for (const band of bands) {
    band.rows = Math.max(1, band.rows);
    band.first = rowCount;
    rowCount += band.rows;
  }
  const occupied = new Map<string, Vertex>();
  let colCount = 1;
  for (const v of all) {
    v.grow = bands[v.band].first + v.row;
    occupied.set(cellKey(v.rank, v.grow), v);
    colCount = Math.max(colCount, v.rank + 1);
  }

  // ---- Node sizes and labels --------------------------------------------------
  const measure = (size: number, bold = false) => (text: string) => m.measure(text, size, bold);
  for (const v of all) {
    const { node } = v;
    if (node.kind === 'event' || node.kind === 'gateway') {
      const size = node.kind === 'event' ? m.eventSize : m.gatewaySize;
      // In character cells an event or gateway is one row high.
      v.size = { w: size, h: m.cells ? 0 : size };
      v.outside = true;
      v.lines = wrapText(node.label, m.labelWidth, measure(m.smallFontSize));
    } else {
      const note = node.kind === 'note';
      const width = note ? m.noteWidth : m.taskWidth;
      v.lines = wrapText(node.label, width - 2 * m.taskPadX, measure(m.fontSize));
      const marked = !m.cells && !note && (node.kind !== 'task' || !!node.subtype) && v.lines.length > 2;
      const text = v.lines.length * m.lineHeight + 2 * m.taskPadY + (marked ? m.lineHeight : 0);
      const height = Math.max(note ? m.noteHeight : m.taskHeight, text);
      v.size = { w: width, h: even(height) };
    }
  }

  // ---- Routes ---------------------------------------------------------------
  type Owner = { s: string; t: string };
  const rowRuns = new Map<string, Owner[]>();
  const colRuns = new Map<string, Owner[]>();
  const shares = (list: Owner[] | undefined, o: Owner) => !list || list.every(x => x.s === o.s || x.t === o.t);
  const span = (a: number, b: number) => {
    const out: number[] = [];
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.push(i);
    return out;
  };
  /** Columns c1..c2 of a row hold no node and no unrelated flow. */
  const rowFree = (grow: number, c1: number, c2: number, o: Owner) => c1 > c2
    || span(c1, c2).every(c => !occupied.has(cellKey(c, grow)) && shares(rowRuns.get(cellKey(c, grow)), o));
  const colFree = (col: number, r1: number, r2: number, o: Owner) => r1 > r2
    || span(r1, r2).every(r => !occupied.has(cellKey(col, r)) && shares(colRuns.get(cellKey(col, r)), o));
  const claim = (runs: Map<string, Owner[]>, keys: string[], o: Owner) => {
    for (const key of keys) runs.set(key, [...(runs.get(key) ?? []), o]);
  };
  const claimRow = (grow: number, c1: number, c2: number, o: Owner) => {
    if (c1 <= c2) claim(rowRuns, span(c1, c2).map(c => cellKey(c, grow)), o);
  };
  const claimCol = (col: number, r1: number, r2: number, o: Owner) => {
    if (r1 <= r2) claim(colRuns, span(r1, r2).map(r => cellKey(col, r)), o);
  };
  const V = (at: number, key: string): Lane<'v'> => ({ t: 'v', at, key, track: 0, lo: 0, hi: 0, left: [], right: [] });
  const H = (at: number, key: string): Lane<'h'> => ({ t: 'h', at, key, track: 0, lo: 0, hi: 0, left: [], right: [] });

  const routes: Route[] = [];
  const sequenceRoute = (flow: BpmnFlow, from: Vertex, to: Vertex): Route => {
    const o: Owner = { s: flow.source, t: flow.target };
    const sKey = `s:${o.s}`, tKey = `t:${o.t}`;
    const sc = from.rank, tc = to.rank, sr = from.grow, tr = to.grow;
    const base = { flow, from, to };
    if (tc > sc) {
      if (sr === tr) {
        if (rowFree(sr, sc + 1, tc - 1, o)) {
          claimRow(sr, sc + 1, tc - 1, o);
          return { ...base, start: 'r', end: 'l', segs: [], label: { v: sc, row: sr } };
        }
        // Blocked by a node on the same row: pass under the row.
        const h = H(sr, sKey);
        return { ...base, start: 'r', end: 'l', segs: [V(sc, sKey), h, V(tc - 1, tKey), { t: 'row', at: tr }], label: { v: sc, h } };
      }
      const down = tr > sr;
      const side: Side = down ? 'b' : 't';
      const between = down ? [sr + 1, tr] as const : [tr, sr - 1] as const;
      if (from.node.kind === 'gateway' && colFree(sc, between[0], between[1], o) && rowFree(tr, sc, tc - 1, o)) {
        claimCol(sc, between[0], between[1], o);
        claimRow(tr, sc, tc - 1, o);
        return { ...base, start: side, end: 'l', segs: [{ t: 'col', at: sc }, { t: 'row', at: tr }], label: { v: sc, row: tr, drop: true } };
      }
      const early = () => {
        if (!rowFree(tr, sc + 1, tc - 1, o)) return undefined;
        claimRow(tr, sc + 1, tc - 1, o);
        return { ...base, start: 'r' as Side, end: 'l' as Side, segs: [V(sc, sKey), { t: 'row', at: tr } as Seg], label: { v: sc, row: tr } };
      };
      const late = () => {
        if (!rowFree(sr, sc + 1, tc - 1, o)) return undefined;
        claimRow(sr, sc + 1, tc - 1, o);
        return { ...base, start: 'r' as Side, end: 'l' as Side, segs: [V(tc - 1, tKey), { t: 'row', at: tr } as Seg], label: { v: sc, row: sr } };
      };
      const joins = to.inc.filter(link => !link.feedback && link.min === 1).length > 1;
      const forks = from.out.filter(link => !link.feedback && link.min === 1).length > 1;
      const direct = joins && !forks ? late() ?? early() : early() ?? late();
      if (direct) return direct;
      const h = H(down ? tr - 1 : tr, sKey);
      return { ...base, start: 'r', end: 'l', segs: [V(sc, sKey), h, V(tc - 1, tKey), { t: 'row', at: tr }], label: { v: sc, h } };
    }
    // Backward flow: loop under the row, or step to the target's row first.
    if (sr === tr) {
      return { ...base, start: 'b', end: 'b', segs: [H(sr, tKey)], label: { v: sc, source: true } };
    }
    const down = tr > sr;
    if (colFree(sc, down ? sr + 1 : tr + 1, down ? tr - 1 : sr - 1, o)) {
      claimCol(sc, down ? sr + 1 : tr + 1, down ? tr - 1 : sr - 1, o);
      return {
        ...base, start: down ? 'b' : 't', end: down ? 't' : 'b',
        segs: [{ t: 'col', at: sc }, H(down ? tr - 1 : tr, tKey)], label: { v: sc, source: true },
      };
    }
    return {
      ...base, start: 'b', end: 'l',
      segs: [H(sr, sKey), V(tc - 1, tKey), { t: 'row', at: tr }], label: { v: sc, source: true },
    };
  };

  const messageRoute = (flow: BpmnFlow, from: Vertex, to: Vertex): Route => {
    const o: Owner = { s: flow.source, t: flow.target };
    const sKey = `s:${o.s}`, tKey = `t:${o.t}`;
    const sc = from.rank, tc = to.rank, sr = from.grow, tr = to.grow;
    const base = { flow, from, to };
    if (sr === tr) return sequenceRoute(flow, from, to);
    const down = tr > sr;
    const start: Side = down ? 'b' : 't', end: Side = down ? 't' : 'b';
    const lo = Math.min(sr, tr) + 1, hi = Math.max(sr, tr) - 1;
    const nearSource = down ? sr : sr - 1, nearTarget = down ? tr - 1 : tr;
    if (sc === tc && colFree(sc, lo, hi, o)) {
      claimCol(sc, lo, hi, o);
      return { ...base, start, end, segs: [] };
    }
    if (sc !== tc && colFree(sc, lo, hi, o)) {
      claimCol(sc, lo, hi, o);
      return { ...base, start, end, segs: [{ t: 'col', at: sc }, H(nearTarget, tKey)] };
    }
    if (sc !== tc && colFree(tc, lo, hi, o)) {
      claimCol(tc, lo, hi, o);
      return { ...base, start, end, segs: [H(nearSource, sKey)] };
    }
    const channel = tc > sc ? tc - 1 : tc;
    if (nearSource === nearTarget) {
      return { ...base, start, end: tc > sc ? 'l' : 'r', segs: [H(nearSource, sKey), V(channel, tKey), { t: 'row', at: tr }] };
    }
    return { ...base, start, end, segs: [H(nearSource, sKey), V(channel, `e:${flow.id}`), H(nearTarget, tKey)] };
  };

  const routable = flows.filter(flow => flow.source !== flow.target && flow.kind !== 'association');
  const reach = (flow: BpmnFlow) => {
    const a = vertices.get(flow.source)!, b = vertices.get(flow.target)!;
    return (a.grow === b.grow && b.rank > a.rank ? 0 : 1000) + Math.abs(b.rank - a.rank) + Math.abs(b.grow - a.grow);
  };
  const planned = new Map<BpmnFlow, Route>();
  for (const flow of [...routable].sort((a, b) => Number(!SEQUENCE.has(a.kind)) - Number(!SEQUENCE.has(b.kind)) || reach(a) - reach(b))) {
    const from = vertices.get(flow.source)!, to = vertices.get(flow.target)!;
    const route = flow.kind === 'message' ? messageRoute(flow, from, to) : sequenceRoute(flow, from, to);
    from.ports.add(route.start);
    to.ports.add(route.end);
    planned.set(flow, route);
  }
  for (const flow of flows) {
    const from = vertices.get(flow.source)!, to = vertices.get(flow.target)!;
    if (planned.has(flow)) routes.push(planned.get(flow)!);
    else if (from === to) routes.push({ flow, from, to, start: 'r', end: 't', segs: [] });
    else routes.push({ flow, from, to, start: 'r', end: 'l', segs: [], direct: true });
  }

  // ---- Ports -----------------------------------------------------------------
  // When flows both enter and leave a shape through the same edge, the two groups
  // get separate points on it, so that an arriving flow never runs along a departing one.
  const sideUse = new Map<string, number>();
  const countSides = () => {
    sideUse.clear();
    for (const v of all) v.ports.clear();
    for (const route of routes) {
      if (route.direct || route.from === route.to) continue;
      const mark = (v: Vertex, side: Side, bit: number) => {
        sideUse.set(`${v.node.id}:${side}`, (sideUse.get(`${v.node.id}:${side}`) ?? 0) | bit);
        v.ports.add(side);
      };
      mark(route.from, route.start, 1);
      mark(route.to, route.end, 2);
    }
  };
  countSides();
  for (const route of routes) {
    // A gateway corner that also receives a flow keeps to receiving: its branch leaves through the side instead.
    const [first, second] = route.segs;
    const drops = route.segs.length === 2 && first.t === 'col' && second.t === 'row' && route.from.node.kind === 'gateway';
    if (!drops || sideUse.get(`${route.from.node.id}:${route.start}`) !== 3) continue;
    route.start = 'r';
    route.segs = [V(route.from.rank, `s:${route.flow.source}`), second];
    if (route.label) route.label = { v: route.from.rank, row: route.to.grow };
  }
  countSides();
  const split = new Set<string>();
  for (const [key, bits] of sideUse) if (bits === 3) split.add(key);
  // Flows that travel down attach right of center and flows that travel up attach left of it,
  // so a pair of opposite flows between two shapes becomes two parallel lines.
  const portShift = (v: Vertex, side: Side, leaving: boolean): number => {
    if ((side !== 't' && side !== 'b') || !split.has(`${v.node.id}:${side}`)) return 0;
    const step = m.cells ? (v.outside ? 1 : 2) : Math.min(v.size.w / 4, 14);
    return (side === 'b') === leaving ? step : -step;
  };
  const vertical = (side: Side) => side === 't' || side === 'b';
  // A flow that still crosses another inside a row channel takes the other side of the center.
  const flipped = new Set<Route>();
  const shiftAt = (route: Route, leaving: boolean): number => {
    const base = portShift(leaving ? route.from : route.to, leaving ? route.start : route.end, leaving);
    return flipped.has(route) ? -base : base;
  };
  /** A straight drop whose two ends do not line up steps over in the channel before its target. */
  const alignDrops = () => {
    for (const route of routes) {
      if (route.direct || route.from === route.to || route.segs.length) continue;
      if (!vertical(route.start) || !vertical(route.end)) continue;
      if (shiftAt(route, true) === shiftAt(route, false)) continue;
      const down = route.to.grow > route.from.grow;
      route.segs.push(H(down ? route.to.grow - 1 : route.to.grow, `t:${route.flow.target}`));
    }
  };
  alignDrops();

  // ---- Tracks ---------------------------------------------------------------
  // Positions along a channel: column c is 2c, the channel after it 2c + 1. Rows likewise.
  type Group = Lane<'v' | 'h'>[];
  const channels = new Map<string, Lane<'v' | 'h'>[]>();
  const routeOf = new Map<Lane<'v' | 'h'>, Route>();
  const collect = () => {
    channels.clear();
    routeOf.clear();
    for (const route of routes) {
      if (route.direct) continue;
      route.segs.forEach((seg, i) => {
        if (seg.t !== 'v' && seg.t !== 'h') return;
        const before = route.segs[i - 1], after = route.segs[i + 1];
        const position = (other: Seg | undefined, end: Vertex, side: Side) => {
          if (other) return other.t === 'row' || other.t === 'col' ? 2 * other.at : 2 * other.at + 1;
          if (seg.t === 'v') return 2 * end.grow;
          // A horizontal channel ends at the node's column, or at its side when it enters there.
          return vertical(side) ? 2 * end.rank : 2 * end.rank + (side === 'r' ? 1 : -1);
        };
        const a = position(before, route.from, route.start), b = position(after, route.to, route.end);
        seg.lo = Math.min(a, b);
        seg.hi = Math.max(a, b);
        seg.left = [];
        seg.right = [];
        if (seg.t === 'v') {
          // The flow reaches this track along a row from the left and leaves it along a row to the right.
          if (!before) seg.left.push(route.from.grow);
          else if (before.t === 'row') seg.left.push(before.at);
          if (after?.t === 'row') seg.right.push(after.at);
        } else {
          // In a row channel the same holds for the stubs that reach it inside a column:
          // one from the row above must stop before one from the row below starts.
          // Stubs on different sides of the column center never meet.
          const attach = (other: Seg | undefined, node: Vertex, side: Side, leaving: boolean) => {
            if (other ? other.t !== 'col' : !vertical(side)) return;
            const lane = node.rank * 3 + Math.sign(shiftAt(route, leaving)) + 1;
            (node.grow <= seg.at ? seg.left : seg.right).push(lane);
          };
          attach(before, route.from, route.start, true);
          attach(after, route.to, route.end, false);
        }
        const id = `${seg.t}${seg.at}`;
        channels.set(id, [...(channels.get(id) ?? []), seg]);
        routeOf.set(seg, route);
      });
    }
  };
  // A flow that departs along a row must turn before a flow that arrives along the same row
  // turns in, or the two would share a stretch of line and read as one connection.
  const arrange = (segs: Lane<'v' | 'h'>[]) => {
    const groups = new Map<string, Group>();
    for (const seg of segs) groups.set(seg.key, [...(groups.get(seg.key) ?? []), seg]);
    const list = [...groups.values()].sort((a, b) => lowest(a) - lowest(b));
    const departing = new Map<number, Set<Group>>();
    for (const group of list) {
      for (const seg of group) for (const row of seg.left) departing.set(row, (departing.get(row) ?? new Set()).add(group));
    }
    const before = new Map(list.map(group => {
      const first = new Set<Group>();
      for (const seg of group) for (const row of seg.right) for (const other of departing.get(row) ?? []) if (other !== group) first.add(other);
      return [group, first] as const;
    }));
    const sorted: Group[] = [];
    const placed = new Set<Group>();
    let waiting = list;
    let stuck: Group[] = [];
    while (waiting.length) {
      const ready = waiting.filter(group => [...before.get(group)!].every(other => placed.has(other)));
      // Two flows that cross each other between the same rows ask for opposite orders.
      if (!ready.length && !stuck.length) stuck = waiting;
      const batch = ready.length ? ready : [waiting[0]];
      for (const group of batch) { placed.add(group); sorted.push(group); }
      waiting = waiting.filter(group => !placed.has(group));
    }
    return { sorted, before, stuck };
  };
  /** One flow of a closed chain of ordering demands that turns once and can step through a row channel instead. */
  const crossing = (stuck: Group[], before: Map<Group, Set<Group>>): Route | undefined => {
    const inside = new Set(stuck);
    const path: Group[] = [];
    let cur = stuck[0];
    while (!path.includes(cur)) {
      path.push(cur);
      cur = [...before.get(cur)!].find(other => inside.has(other)) ?? cur;
    }
    const simple = (seg: Lane<'v' | 'h'>) => {
      const route = routeOf.get(seg)!;
      return route.segs.length === 2 && route.segs[0] === seg && route.segs[1].t === 'row'
        && route.start === 'r' && route.end === 'l' && route.from.grow !== route.to.grow;
    };
    const chain = path.slice(path.indexOf(cur));
    const seg = [...chain, ...stuck].flat().find(simple);
    return seg && routeOf.get(seg);
  };
  for (let pass = 0; pass <= Math.min(routes.length, 200); pass++) {
    collect();
    let changed = false;
    for (const [id, segs] of channels) {
      const { stuck, before } = arrange(segs);
      if (stuck.length && id.startsWith('h')) {
        // Two flows that cross inside a row channel: move their stubs off the column center.
        const size = split.size;
        for (const seg of stuck.flat()) {
          const route = routeOf.get(seg)!;
          if (vertical(route.start)) split.add(`${route.from.node.id}:${route.start}`);
          if (vertical(route.end)) split.add(`${route.to.node.id}:${route.end}`);
        }
        if (split.size === size) {
          // Already off center and still crossing: one of them takes the other side.
          const route = stuck.flat().map(seg => routeOf.get(seg)!).find(candidate => !flipped.has(candidate));
          if (!route) continue;
          flipped.add(route);
        }
        alignDrops();
        changed = true;
        break;
      }
      if (!id.startsWith('v')) continue;
      const route = stuck.length ? crossing(stuck, before) : undefined;
      if (!route) continue;
      // Leave on one track, cross over in the channel beside the target row, arrive on another track.
      const { flow, from, to } = route;
      const h = H(to.grow > from.grow ? to.grow - 1 : to.grow, `e:${flow.id}`);
      route.segs = [V(from.rank, `s:${flow.source}`), h, V(to.rank - 1, `t:${flow.target}`), { t: 'row', at: to.grow }];
      if (route.label) route.label = { v: from.rank, h };
      changed = true;
      break;
    }
    if (!changed) break;
  }
  const trackCount = new Map<string, number>();
  for (const [id, segs] of channels) {
    const { sorted, before } = arrange(segs);
    const tracks: Lane<'v' | 'h'>[][] = [];
    const trackOf = new Map<Group, number>();
    for (const group of sorted) {
      let track = 0;
      for (const other of before.get(group)!) if (trackOf.has(other)) track = Math.max(track, trackOf.get(other)! + 1);
      while (tracks[track]?.some(x => group.some(y => overlap(x, y)))) track++;
      for (let t = tracks.length; t <= track; t++) tracks[t] = [];
      tracks[track].push(...group);
      trackOf.set(group, track);
      for (const seg of group) seg.track = track;
    }
    trackCount.set(id, tracks.length);
  }
  const tracksOf = (kind: 'v' | 'h', at: number) => trackCount.get(`${kind}${at}`) ?? 0;

  // ---- Label sides for events and gateways -----------------------------------
  for (const v of all) {
    if (!v.outside) continue;
    const top = v.ports.has('t') || v.loop, bottom = v.ports.has('b');
    const preferred = v.node.kind === 'gateway' ? 'above' : 'below';
    v.labelSide = preferred === 'above' ? (top && !bottom ? 'below' : 'above') : (bottom && !top ? 'above' : 'below');
  }

  // ---- Flow labels ----------------------------------------------------------
  const edgeLines = new Map<Route, string[]>();
  const loopLabel = new Map<Vertex, number>();
  const labelNeed = new Map<number, number>();
  // Height that flow labels need above a row channel and above a row line.
  const hLabel = new Map<number, number>();
  const rowLabel = new Map<number, number>();
  const tallest = (map: Map<number, number>, key: number, lines: number) =>
    map.set(key, Math.max(map.get(key) ?? 0, lines * m.lineHeight));
  for (const route of routes) {
    if (!route.flow.label) continue;
    const lines = wrapText(route.flow.label, m.labelWidth * 1.3, measure(m.smallFontSize));
    if (!lines.length) continue;
    edgeLines.set(route, lines);
    if (route.from === route.to) { loopLabel.set(route.from, Math.max(loopLabel.get(route.from) ?? 0, lines.length)); continue; }
    if (!route.label) continue;
    const width = Math.max(...lines.map(measure(m.smallFontSize)));
    if (route.label.source) {
      const turn = route.segs.find(seg => seg.t === 'h');
      if (turn) tallest(hLabel, turn.at, lines.length);
      continue;
    }
    if (route.label.h) tallest(hLabel, route.label.h.at, lines.length);
    else if (route.label.row !== undefined) tallest(rowLabel, route.label.row, lines.length);
    // A drop label starts under the gateway, so part of it lies in the column itself.
    const inColumn = route.label.drop ? route.from.size.w / 2 : 0;
    labelNeed.set(route.label.v, Math.max(labelNeed.get(route.label.v) ?? 0, width - inColumn));
  }

  // ---- Horizontal geometry --------------------------------------------------
  const anyLanes = bands.some(band => band.laneId !== undefined);
  const colWidth: number[] = Array.from({ length: colCount }, () => m.eventSize);
  for (const v of all) {
    const outer = v.outside && v.lines.length ? Math.max(...v.lines.map(measure(m.smallFontSize))) : 0;
    colWidth[v.rank] = Math.max(colWidth[v.rank], v.size.w, even(outer));
  }
  const gapWidth = (c: number) => {
    const tracks = tracksOf('v', c), label = labelNeed.get(c) ?? 0;
    const needed = m.stub + Math.max(0, tracks - 1) * m.track + (label ? label + m.track : 0) + m.arrow;
    if (c < 0 || c === colCount - 1) return tracks ? m.stub + tracks * m.track : 0;
    return Math.max(m.columnGap, needed);
  };

  // ---- Vertical geometry ----------------------------------------------------
  const rowAbove: number[] = Array.from({ length: rowCount }, () => m.rowHalf);
  const rowBelow: number[] = Array.from({ length: rowCount }, () => m.rowHalf);
  for (const v of all) {
    const text = v.outside ? beside(v.lines.length) : 0;
    const half = v.size.h / 2;
    const loop = v.loop ? m.loop + m.track / 2 + (loopLabel.get(v) ?? 0) * m.lineHeight + m.edgeLabelLift : 0;
    rowAbove[v.grow] = Math.max(rowAbove[v.grow], half + Math.max(v.labelSide === 'above' ? text : 0, loop));
    rowBelow[v.grow] = Math.max(rowBelow[v.grow], half + (v.labelSide === 'below' ? text : 0));
  }
  // A wrapped flow label sits above its row line and must stay inside the row.
  for (const [row, height] of rowLabel) {
    rowAbove[row] = Math.max(rowAbove[row], m.edgeLabelLift + height + (m.cells ? 0 : 2));
  }
  const rowY: number[] = [];
  const channelY = new Map<number, number>();
  const hNeed = (k: number) => {
    const tracks = tracksOf('h', k);
    return tracks ? (tracks + 1) * m.track + (hLabel.get(k) ?? 0) : 0;
  };
  let y = m.margin;
  bands.forEach((band, b) => {
    const previous = bands[b - 1];
    if (previous && (previous.poolId !== band.poolId || band.poolId === undefined)) {
      // Between pools the channel runs through the gap.
      const gap = Math.max(m.poolGap, hNeed(band.first - 1) + m.track);
      const k = band.first - 1;
      channelY.set(k, snap(y + (gap - (tracksOf('h', k) - 1) * m.track + (hLabel.get(k) ?? 0)) / 2));
      y += gap;
    }
    const boxed = band.poolId !== undefined;
    band.top = y;
    band.padTop = (boxed ? m.bandPadY : 0) + (b === 0 ? hNeed(-1) : 0);
    if (b === 0) channelY.set(-1, y + band.padTop - m.track);
    y += band.padTop;
    for (let r = band.first; r < band.first + band.rows; r++) {
      rowY[r] = y + rowAbove[r];
      y = rowY[r] + rowBelow[r];
      if (r + 1 < band.first + band.rows) {
        const gap = Math.max(m.rowGap, hNeed(r) + m.track);
        channelY.set(r, snap(y + (gap - (tracksOf('h', r) - 1) * m.track + (hLabel.get(r) ?? 0)) / 2));
        y += gap;
      }
    }
    const last = band.first + band.rows - 1;
    const next = bands[b + 1];
    const shared = !next || (next.poolId === band.poolId && band.poolId !== undefined);
    band.padBottom = (boxed ? m.bandPadY : 0) + (shared ? hNeed(last) : 0);
    if (shared) channelY.set(last, y + m.track + (hLabel.get(last) ?? 0));
    y += band.padBottom;
    band.height = y - band.top;
  });
  const bottom = y + m.margin;

  // ---- Headers --------------------------------------------------------------
  const headerLines = (label: string, extent: number, bold: boolean) => m.rotateHeaders
    ? wrapText(label, Math.max(extent - 2 * m.taskPadY, m.taskWidth / 2), measure(m.fontSize, bold))
    : wrapText(label, m.labelWidth, measure(m.fontSize, bold));
  const headerWidth = (lines: string[], base: number, bold: boolean) => m.rotateHeaders
    ? base + Math.max(0, lines.length - 1) * m.headerLine
    : Math.max(0, ...lines.map(measure(m.fontSize, bold))) + 2 * m.taskPadX;
  const poolBox = pools.map(pool => {
    const own = bands.filter(band => band.poolId === pool.id);
    const top = own[0].top, height = own[own.length - 1].top + own[own.length - 1].height - top;
    return { pool, top, height, lines: headerLines(pool.label, height, true) };
  });
  const laneBox = bands.filter(band => band.laneId !== undefined)
    .map(band => ({ band, lines: headerLines(band.label, band.height, false) }));
  const poolHeader = hasPools ? Math.max(...poolBox.map(box => headerWidth(box.lines, m.poolHeader, true))) : 0;
  const laneHeader = anyLanes ? Math.max(...laneBox.map(box => headerWidth(box.lines, m.laneHeader, false))) : 0;

  const colX: number[] = [];
  const gapLeft = new Map<number, number>();
  let x = m.margin + poolHeader + laneHeader + (hasPools ? m.bandPadX : 0);
  gapLeft.set(-1, x);
  x += gapWidth(-1);
  for (let c = 0; c < colCount; c++) {
    colX[c] = x + colWidth[c] / 2;
    x += colWidth[c];
    gapLeft.set(c, x);
    x += gapWidth(c);
  }
  const contentRight = x + (hasPools ? m.bandPadX : 0);
  const trackX = (seg: Lane<'v' | 'h'>) => gapLeft.get(seg.at)! + m.stub + seg.track * m.track;
  const trackY = (seg: Lane<'v' | 'h'>) => (channelY.get(seg.at) ?? 0) + (seg.at === -1 ? -1 : 1) * seg.track * m.track;

  // ---- Nodes ----------------------------------------------------------------
  const center = (v: Vertex): Point => ({ x: colX[v.rank], y: rowY[v.grow] });
  const port = (route: Route, leaving: boolean): Point => {
    const v = leaving ? route.from : route.to, side = leaving ? route.start : route.end;
    const c = center(v), hw = v.size.w / 2, hh = v.size.h / 2;
    const shift = shiftAt(route, leaving);
    // Off center, the edge of a circle or diamond lies closer to the middle.
    const reach = !shift || m.cells || !v.outside ? hh
      : v.node.kind === 'event' ? Math.sqrt(Math.max(0, hh * hh - shift * shift)) : hh - Math.abs(shift);
    return side === 'l' ? { x: c.x - hw, y: c.y } : side === 'r' ? { x: c.x + hw, y: c.y }
      : side === 't' ? { x: c.x + shift, y: c.y - reach } : { x: c.x + shift, y: c.y + reach };
  };
  const nodes: BpmnLayoutNode[] = all.sort((a, b) => a.index - b.index).map(v => {
    const c = center(v);
    const block = v.lines.length * m.lineHeight;
    let ty = c.y;
    if (v.outside) {
      const offset = v.size.h / 2 + m.labelGap + (m.cells ? (block - 1) / 2 : block / 2);
      ty = v.labelSide === 'above' ? c.y - offset : c.y + offset;
    } else if (v.node.kind === 'subprocess' && v.lines.length > 2) {
      ty = c.y - m.lineHeight / 2;
    } else if (v.node.kind === 'task' && v.node.subtype && v.lines.length > 1 && !m.cells) {
      // Keep the text clear of the marker in the top-left corner.
      ty = c.y + (v.lines.length > 2 ? m.lineHeight / 2 : m.lineHeight / 3);
    }
    return {
      id: v.node.id, x: c.x, y: c.y, width: v.size.w, height: v.size.h,
      label: { lines: v.lines, x: c.x, y: ty, lineHeight: m.lineHeight, anchor: 'middle' },
    };
  });

  // ---- Edges ----------------------------------------------------------------
  const edges: BpmnLayoutEdge[] = routes.map(route => {
    const { flow, from, to } = route;
    const base = { id: flow.id, from: flow.source, to: flow.target, kind: flow.kind };
    if (route.direct) return { ...base, points: clipLine(center(from), from, center(to), to) };
    if (from === to) {
      const c = center(from), hw = from.size.w / 2, hh = from.size.h / 2;
      // A small arc over the top edge, clear of the flows on the node's sides.
      const reach = m.cells ? Math.max(2, Math.floor(hw / 2)) : hw / 2, up = c.y - hh - m.loop;
      const span = from.node.kind === 'gateway' || from.node.kind === 'event' ? 0 : reach;
      const lines = edgeLines.get(route);
      const label: TextLayout | undefined = lines && {
        lines, lineHeight: m.lineHeight, anchor: 'middle', x: span ? c.x : c.x + (hw + m.loop) / 2,
        y: up - m.edgeLabelLift - (lines.length * m.lineHeight) / 2 - (m.cells ? 0.5 : 0),
      };
      if (!span) return { ...base, label, points: [{ x: c.x + hw, y: c.y }, { x: c.x + hw + m.loop, y: c.y }, { x: c.x + hw + m.loop, y: up }, { x: c.x, y: up }, { x: c.x, y: c.y - hh }] };
      return { ...base, label, points: [{ x: c.x + span, y: c.y - hh }, { x: c.x + span, y: up }, { x: c.x - span, y: up }, { x: c.x - span, y: c.y - hh }] };
    }
    const points: Point[] = [port(route, true)];
    let cur = points[0];
    const move = (next: Point) => { if (next.x !== cur.x || next.y !== cur.y) points.push(next); cur = next; };
    for (const seg of route.segs) {
      if (seg.t === 'row') move({ x: cur.x, y: rowY[seg.at] });
      else if (seg.t === 'h') move({ x: cur.x, y: trackY(seg) });
      else if (seg.t === 'col') continue; // Straight on from the port, inside the column.
      else move({ x: trackX(seg), y: cur.y });
    }
    const end = port(route, false);
    move(route.end === 't' || route.end === 'b' ? { x: end.x, y: cur.y } : { x: cur.x, y: end.y });
    move(end);
    const lines = edgeLines.get(route);
    let label: TextLayout | undefined;
    if (lines && route.label) {
      const block = lines.length * m.lineHeight;
      const at = route.label;
      const turn = route.segs.find((seg): seg is Lane<'h'> => seg.t === 'h');
      if (at.source && turn) {
        // On the stretch that only this flow travels: the channel it turns into, beside the corner.
        const leftward = colX[to.rank] < points[0].x;
        label = {
          lines, lineHeight: m.lineHeight, anchor: leftward ? 'end' : 'start',
          x: points[0].x + (leftward ? -1 : 1) * m.track / 2,
          y: trackY(turn) - m.edgeLabelLift - block / 2 - (m.cells ? 0.5 : 0),
        };
      } else if (!at.source) {
        const lineY = at.h ? trackY(at.h) : rowY[at.row!];
        const zone = gapLeft.get(at.v)! + m.stub + Math.max(0, tracksOf('v', at.v) - 1) * m.track + m.track / 2;
        label = {
          lines, lineHeight: m.lineHeight, anchor: 'start',
          x: at.drop ? colX[at.v] + m.track / 2 : zone,
          y: lineY - m.edgeLabelLift - block / 2 - (m.cells ? 0.5 : 0),
        };
      }
    }
    return { ...base, points: simplify(points), label };
  });

  // ---- Pools and lanes --------------------------------------------------------
  const poolX = m.margin;
  const poolWidth = contentRight - poolX;
  const poolLayouts: PoolLayout[] = poolBox.map(box => ({
    id: box.pool.id, label: box.pool.label, lines: box.lines,
    x: poolX, y: box.top, width: poolWidth, height: box.height, headerWidth: poolHeader,
  }));
  const laneLayouts: LaneLayout[] = laneBox.map(box => ({
    id: box.band.laneId!, label: box.band.label, poolId: box.band.poolId!, lines: box.lines,
    x: poolX + poolHeader, y: box.band.top, width: poolWidth - poolHeader, height: box.band.height,
    headerWidth: laneHeader,
  }));

  return {
    nodes, edges, pools: poolLayouts, lanes: laneLayouts,
    width: contentRight + m.margin, height: bottom, hasPools,
  };

  /** Shortens a center-to-center line to the borders of both shapes. */
  function clipLine(a: Point, from: Vertex, b: Point, to: Vertex): Point[] {
    if (a.x === b.x) {
      // Stacked shapes: run beside the center line, which flows into the top or bottom use.
      const shift = Math.floor(Math.min(from.size.w, to.size.w) / 4);
      const edge = (c: Point, v: Vertex, toward: Point): Point => {
        const hw = v.size.w / 2, hh = v.size.h / 2;
        const reach = m.cells || (v.node.kind !== 'event' && v.node.kind !== 'gateway') ? hh
          : v.node.kind === 'event' ? Math.sqrt(Math.max(0, hw * hw - shift * shift)) : hw - shift;
        return { x: c.x - shift, y: c.y + Math.sign(toward.y - c.y) * reach };
      };
      return [edge(a, from, b), edge(b, to, a)];
    }
    const exit = (c: Point, v: Vertex, toward: Point): Point => {
      const dx = toward.x - c.x, dy = toward.y - c.y;
      const hw = v.size.w / 2, hh = v.size.h / 2;
      const scale = v.node.kind === 'event' && !m.cells ? hw / Math.hypot(dx, dy)
        : v.node.kind === 'gateway' && !m.cells ? hw / (Math.abs(dx) + Math.abs(dy))
        : Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
      return { x: c.x + dx * Math.min(1, scale), y: c.y + dy * Math.min(1, scale) };
    };
    return [exit(a, from, b), exit(b, to, a)];
  }
}

const lowest = (segs: Lane<'v' | 'h'>[]) => Math.min(...segs.map(seg => seg.lo));
const overlap = (a: Lane<'v' | 'h'>, b: Lane<'v' | 'h'>) => a.key !== b.key && a.lo <= b.hi && b.lo <= a.hi;

/** Drops repeated points and points in the middle of a straight run. */
function simplify(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const a = out[out.length - 2], b = out[out.length - 1];
    if (b && b.x === p.x && b.y === p.y) continue;
    if (a && b && ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))) out.pop();
    out.push(p);
  }
  return out;
}
