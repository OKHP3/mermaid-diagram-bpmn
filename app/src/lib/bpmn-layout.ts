/**
 * bpmn-layout.ts
 *
 * Places a `BpmnDb` on a grid and routes its connectors.
 *
 * 1. Columns. Every element gets a column from the flow, across all lanes and
 *    pools at once, so time reads left to right in the whole diagram and a
 *    message arrives no earlier than it was sent. Rework loops do not count.
 * 2. Rows. Inside its lane, an element stays on the row of the step before it.
 *    Branches take the rows below. Artifacts sit beside what they belong to.
 * 3. Routes. `bpmn-router.ts` finds orthogonal paths that never enter a cell
 *    with a shape in it.
 * 4. Pixels. Column widths, row heights and channels grow to fit their labels
 *    and connectors. No label is ever cut off.
 *
 * Every element and every connector with two known ends is in the result. The
 * layout is a pure function of its input: the same source gives the same bytes.
 */

import { cornerMarker, edgeMarkers, isActivity } from './bpmn-db';
import type { BpmnDb, BpmnFlow, BpmnLane, BpmnNode, BpmnPool } from './bpmn-db';
import { Router, assignTracks, collisions } from './bpmn-router';
import type { GridPoint, Route, RouteRequest, Run, Side, Terminal } from './bpmn-router';
import {
  BASE_FONT_SIZE, DATA_HEIGHT, DATA_WIDTH, EDGE_MARKER, EDGE_MARKER_GAP, EVENT_RADIUS, GATEWAY_HALF, LINE_HEIGHT,
  STORE_HEIGHT, STORE_WIDTH, TASK_HEIGHT, TASK_WIDTHS,
} from './bpmn-shapes';
import { approximateWidth, longestWord, wrapText } from './bpmn-text';
import type { Measure } from './bpmn-text';

export interface Point { x: number; y: number }

/** Wrapped text. `x` is the anchor, `y` the middle of the block. */
export interface LabelBox {
  lines: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  anchor: 'start' | 'middle' | 'end';
  /** Reads bottom to top, turned around (x, y). */
  vertical?: boolean;
}

export interface BpmnLayoutNode {
  id: string;
  /** Center of the shape. */
  x: number;
  y: number;
  width: number;
  height: number;
  label?: LabelBox;
  /** Nesting level: 0 on the canvas, 1 inside an expanded sub-process, and so on. */
  depth: number;
}

export interface BpmnLayoutEdge {
  /** Id of the flow. */
  id: string;
  from: string;
  to: string;
  /** Border to border, corners included. */
  points: Point[];
  /** Length of the start that lies on another connector's, as on the trunk below a gateway. */
  sharedStart?: number;
  /** The same for the end, as before a gateway where branches meet. */
  sharedEnd?: number;
  label?: LabelBox;
  depth: number;
}

export interface FrameLayout {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: LabelBox;
}
export interface PoolLayout extends FrameLayout { headerWidth: number }
export interface LaneLayout extends FrameLayout {
  poolId: string;
  /** The sub-process or call that the lane divides, when it is not a lane of the pool itself. */
  parentId?: string;
  headerWidth: number;
  depth: number;
}
export interface GroupLayout extends FrameLayout { depth: number }

export interface BpmnLayout {
  nodes: BpmnLayoutNode[];
  edges: BpmnLayoutEdge[];
  pools: PoolLayout[];
  lanes: LaneLayout[];
  groups: GroupLayout[];
  /** Everything lies between (0, 0) and (width, height). */
  width: number;
  height: number;
  hasPools: boolean;
}

export interface LayoutOptions {
  /** Text width in pixels. Defaults to a table of Arial widths. */
  measure?: Measure;
  /** The same for labels on connectors, when they are set in another font. */
  measureFlowLabel?: Measure;
  /** Font size of element labels, in pixels. */
  fontSize?: number;
  /** Clear space between columns, in pixels at the base font size. */
  rankSpacing?: number;
  /** Clear space between rows, in pixels at the base font size. */
  nodeSpacing?: number;
  /** Steps the search for connector paths may take. A step is one point of the grid visited. */
  maxWork?: number;
}

// ── Working model ─────────────────────────────────────────────────────────────

type Shape = 'task' | 'frame' | 'event' | 'gateway' | 'data' | 'note';

interface Box {
  node: BpmnNode;
  shape: Shape;
  order: number;
  w: number;
  h: number;
  lines: string[];
  textWidth: number;
  /** Shift of an inside label, to clear a marker. */
  nudge: number;
  band: number;
  col: number;
  row: number;
  placed: boolean;
  artifact: boolean;
  /** Height kept free at the lower edge for markers, and half the width they take. */
  foot: number;
  marks: number;
  /** Contents of an expanded sub-process or call. */
  inner?: Contents;
  /** The connectors that run through its border to an element inside, by flow. */
  doors: Map<number, Door>;
  /** Left end of the name of a frame, from its center. Without it, the name stands in the corner. */
  titleAt?: number;
  /** Events on the border, left to right. */
  riders: Box[];
  host?: Box;
  /** Offset of a rider from its host's center. */
  shift: number;
  /** Space around the center, label included. */
  up: number;
  down: number;
  left: number;
  right: number;
  /** Connectors on each side so far. */
  used: Map<Side, { family: Link['family']; role: 'out' | 'in'; pair?: string }[]>;
  labelAt: 'below' | 'above' | 'aside' | 'inside';
}

interface Link {
  flow: BpmnFlow;
  index: number;
  from: Box;
  to: Box;
  /** The boundary event the flow leaves from. */
  rider?: Box;
  /** The boundary event it goes to, as a message can. */
  into?: Box;
  family: 'sequence' | 'message' | 'association';
  /** Its target follows its source in the process. */
  step: boolean;
  /** Closes a loop, or points back in time. */
  back: boolean;
  min: 0 | 1;
  /** Shared by all messages between the same two ends, which run side by side. */
  pair?: string;
}

type Level = 'N' | 'S';
/** The upper or lower border of the expanded sub-process that is being laid out. */
interface Border { border: Level }
/** A connector with a whole pool at one end or both, or one that leaves the sub-process. */
interface PoolLink { flow: BpmnFlow; index: number; from: Box | BpmnPool; to: Box | BpmnPool | Border; pair?: string }

/** A sub-process that is laid out, with the paths of the connectors that leave it, from the element to the border. */
interface Contents extends BpmnLayout { exits: Map<number, { side: Level; path: Point[] }> }
/** Where such a path meets the border: its distance from the middle. */
interface Door { side: Level; offset: number; path: Point[] }

interface Band { pool?: BpmnPool; lane?: BpmnLane; members: Box[]; first: number; rows: number }

interface Segment extends Run {
  link: number;
  /** A vertical run lies on column line `line`; a horizontal one on row line `line`. */
  vertical: boolean;
  line: number;
  offset: number;
  /** Attached to a port at its start or end, so its offset is the port's. */
  port: boolean;
}

interface Path { segments: Segment[]; route: Route; reversed: boolean }

/**
 * A wrapped label of a connector. `lead` is the length its start mark takes. `side`
 * says where it goes when connectors run side by side: outside to the left or right
 * of them, or on its own line.
 */
interface FlowLabel { lines: string[]; width: number; height: number; lead: number; side?: -1 | 0 | 1 }

interface Style {
  measure: Measure;
  measureFlowLabel: Measure;
  size: number;
  small: number;
  /** Scale of the shapes against `BASE_FONT_SIZE`. */
  k: number;
  columnGap: number;
  rowGap: number;
  /** Steps left to search for paths, shared by all nested diagrams. */
  work: { left: number };
}

const isBox = (end: Box | BpmnPool | Border): end is Box => 'shape' in end;
/** Shapes that connectors meet in one point on each side. */
const isRound = (box: Box) => box.shape === 'event' || box.shape === 'gateway';
const isArtifact = (node: BpmnNode) => node.kind === 'note' || node.kind === 'data' || node.kind === 'store';
const TRACK = 10;
/** What it costs a message that goes around a pool to start or end on the side that faces away. */
const DETOUR = 8;
/** Distance between connectors that end side by side on one shape. */
const PORT = 14;
/** The most room that a setting can put between columns or rows. */
const MAX_GAP = 1000;
/** Sides a self loop leaves and enters by: the first loop on a shape, the second, and so on. */
const LOOPS: readonly (readonly [Side, Side])[] = [['E', 'N'], ['W', 'S'], ['E', 'S'], ['W', 'N']];
const cellKey = (col: number, row: number) => col * 8192 + row + 4096;

// ── Public API ────────────────────────────────────────────────────────────────

export function layoutGraph(db: BpmnDb, options: LayoutOptions = {}): BpmnLayout {
  const size = options.fontSize ?? BASE_FONT_SIZE;
  const k = size / BASE_FONT_SIZE;
  const gap = (value: number) => Math.min(MAX_GAP, value) * k;
  const style: Style = {
    measure: options.measure ?? approximateWidth,
    measureFlowLabel: options.measureFlowLabel ?? options.measure ?? approximateWidth,
    size,
    small: size * 0.92,
    k,
    columnGap: gap(options.rankSpacing ?? 36),
    rowGap: gap(options.nodeSpacing ?? 22),
    work: { left: options.maxWork ?? 1_500_000 },
  };
  return arrange(db, scopesOf(db), undefined, style, 0);
}

// ── Scopes ────────────────────────────────────────────────────────────────────

interface Scope {
  nodes: BpmnNode[];
  flows: { flow: BpmnFlow; index: number; from: string; to: string }[];
  /** Messages with a whole pool at one end or both. */
  toPools: { flow: BpmnFlow; index: number; from: string; to: string }[];
  /** Connectors that go on from `id` through the border of this sub-process. */
  exits: { flow: BpmnFlow; index: number; id: string; side: Level }[];
}

/**
 * Splits the diagram by sub-process. A flow belongs to the innermost scope that
 * holds both ends; an end nested deeper is stood in for by its sub-process.
 */
function scopesOf(db: BpmnDb): Map<string | undefined, Scope> {
  const byId = new Map(db.getNodes().map(node => [node.id, node]));
  const pools = new Map(db.getPools().map((pool, place) => [pool.id, place]));
  const scopes = new Map<string | undefined, Scope>();
  const scope = (id: string | undefined) => {
    let found = scopes.get(id);
    if (!found) scopes.set(id, found = { nodes: [], flows: [], toPools: [], exits: [] });
    return found;
  };
  const scopeId = (node: BpmnNode) => (node.parentId !== undefined && byId.has(node.parentId) ? node.parentId : undefined);
  scope(undefined);
  for (const node of db.getNodes()) scope(scopeId(node)).nodes.push(node);
  // A lane is drawn also when nothing stands in it.
  for (const { parentId } of db.getLanes()) if (parentId !== undefined && byId.has(parentId)) scope(parentId);
  const chain = (id: string) => {
    const nodes: BpmnNode[] = [];
    for (let node = byId.get(id); node; node = scopeId(node) === undefined ? undefined : byId.get(scopeId(node)!)) nodes.push(node);
    return nodes;
  };
  /** Where an end stands from top to bottom: its pool, or below all of them. */
  const placeOf = (id: string) => pools.get(byId.has(id) ? byId.get(id)!.poolId ?? '' : id) ?? pools.size;
  db.getFlows().forEach((flow, index) => {
    const [sources, targets] = [chain(flow.source), chain(flow.target)];
    const from = sources.find(source => targets.some(target => scopeId(target) === scopeId(source))) ?? sources.at(-1);
    const to = targets.find(target => from && scopeId(target) === scopeId(from)) ?? targets.at(-1);
    const entry = { flow, index, from: from?.id ?? flow.source, to: to?.id ?? flow.target };
    if (from && to) scope(scopeId(from)).flows.push(entry);
    else if (flow.kind === 'message') scope(undefined).toPools.push(entry);
    const exit = (inside: BpmnNode[], outer: BpmnNode | undefined, side: Level) => {
      for (const node of inside.slice(0, inside.indexOf(outer!))) scope(scopeId(node)).exits.push({ flow, index, id: node.id, side });
    };
    // Messages and associations go on to the element inside. A sequence flow may not (7.6.1), so it ends at the border.
    if (flow.kind === 'message') {
      const way = placeOf(flow.target) - placeOf(flow.source);
      if (way) { exit(sources, from, way > 0 ? 'S' : 'N'); exit(targets, to, way > 0 ? 'N' : 'S'); }
    } else if (flow.kind === 'association') {
      // Notes stand above what they explain, and data below what it belongs to.
      exit(sources, from, to?.kind === 'note' ? 'N' : 'S');
      exit(targets, to, from?.kind === 'note' ? 'N' : 'S');
    }
  });
  return scopes;
}

// ── Boxes ─────────────────────────────────────────────────────────────────────

function makeBox(node: BpmnNode, order: number, style: Style, inner?: Contents): Box {
  const { k, size, small, measure } = style;
  const box: Box = {
    node, order, shape: 'task', w: 0, h: 0, lines: [], textWidth: 0, nudge: 0, band: 0, col: 0, row: 0,
    placed: false, artifact: isArtifact(node), riders: [], shift: 0, up: 0, down: 0, left: 0, right: 0,
    used: new Map(), labelAt: 'below', inner, foot: 0, marks: 0, doors: new Map(),
  };
  for (const [index, { side, path }] of inner?.exits ?? []) box.doors.set(index, { side, path, offset: path[path.length - 1].x - inner!.width / 2 });
  const markers = edgeMarkers(node).length;
  if (markers) {
    box.foot = (EDGE_MARKER + 2 * EDGE_MARKER_GAP) * k;
    box.marks = (markers * (EDGE_MARKER + EDGE_MARKER_GAP) - EDGE_MARKER_GAP) * k / 2;
  }
  const text = node.label ?? '';
  const wrap = (limit: number, fontSize: number) => {
    const wrapped = wrapText(text, limit, fontSize, measure);
    box.lines = wrapped.lines;
    box.textWidth = wrapped.width;
  };
  if (inner) {
    box.shape = 'frame';
    const limit = Math.max(inner.width, 120 * k);
    wrap(limit, size);
    // The name stands on the first stretch of the upper edge that is wide enough and that no connector crosses.
    const cuts = [...box.doors.values()].filter(({ side }) => side === 'N').map(({ offset }) => offset).sort((a, b) => a - b);
    const corner = -Math.max(inner.width, box.textWidth) / 2;
    const stretches = [corner, ...cuts.map(cut => cut + 6 * k)].map((from, i) => ({ from, room: (cuts[i] - 6 * k || limit / 2) - from }));
    const stretch = stretches.find(({ room }) => room >= box.textWidth) ?? stretches.reduce((a, b) => (b.room > a.room ? b : a));
    if (cuts.length && stretch.room < box.textWidth) wrap(Math.max(60 * k, stretch.room), size);
    if (stretch !== stretches[0]) box.titleAt = stretch.from;
    const title = box.lines.length * size * LINE_HEIGHT;
    box.w = Math.max(inner.width, box.textWidth) + 24 * k;
    box.h = inner.height + title + 26 * k + box.foot;
    box.labelAt = 'inside';
  } else if (node.kind === 'event') {
    box.shape = 'event';
    box.w = box.h = 2 * EVENT_RADIUS * k;
    wrap(108 * k, small);
  } else if (node.kind === 'gateway') {
    box.shape = 'gateway';
    box.w = box.h = 2 * GATEWAY_HALF * k;
    wrap(116 * k, small);
  } else if (node.kind === 'data' || node.kind === 'store') {
    box.shape = 'data';
    box.w = (node.kind === 'data' ? DATA_WIDTH : STORE_WIDTH) * k;
    box.h = (node.kind === 'data' ? DATA_HEIGHT : STORE_HEIGHT) * k;
    wrap(108 * k, small);
  } else if (node.kind === 'note') {
    box.shape = 'note';
    wrap(150 * k, small);
    box.w = Math.max(40 * k, box.textWidth + 18 * k);
    box.h = Math.max(30 * k, box.lines.length * small * LINE_HEIGHT + 12 * k);
    box.labelAt = 'inside';
  } else {
    box.labelAt = 'inside';
    for (const width of TASK_WIDTHS) {
      box.w = width * k;
      wrap(box.w - 20 * k, size);
      if (box.lines.length <= 3) break;
    }
    const textHeight = box.lines.length * size * LINE_HEIGHT;
    // Text wide enough to reach the type marker starts below it.
    const corner = cornerMarker(node) && box.w / 2 - box.textWidth / 2 < 28 * k ? 25 * k : 0;
    box.h = Math.max(TASK_HEIGHT * k, textHeight + (corner || 11 * k) + (box.foot || 10 * k));
    const room = box.h - box.foot;
    box.nudge = Math.max((room - textHeight) / 2, corner) + textHeight / 2 - box.h / 2;
  }
  return box;
}

/** Sets events on the bottom border, from the right corner inward, with room for their names and clear of what is there. */
function placeRiders(box: Box, style: Style) {
  const { k, small, size, measure } = style;
  if (!box.riders.length) return;
  for (const rider of box.riders) {
    const name = wrapText(rider.node.label ?? '', 84 * k, small, measure);
    rider.lines = name.lines;
    rider.textWidth = name.width;
  }
  const room = (rider: Box) => rider.w + (rider.textWidth ? rider.textWidth + 12 * k : 14 * k);
  const inner = box.riders.slice(0, -1).reduce((sum, rider) => sum + room(rider), 0);
  box.w = Math.max(box.w, inner + 54 * k);
  /** What stands on the lower border already: the markers, and connectors from inside. From right to left. */
  const taken = [...(box.marks ? [[-box.marks, box.marks]] : []), ...[...box.doors.values()].filter(({ side }) => side === 'S').map(({ offset }) => [offset, offset])].sort(([a], [b]) => b - a);
  /** Returns how far the first one stands too close to the left corner. */
  const place = () => {
    let x = box.w / 2 - 12 * k - box.riders[box.riders.length - 1].w / 2;
    for (let i = box.riders.length - 1; i >= 0; i--) {
      const rider = box.riders[i];
      const reach = 3 * k + rider.w / 2;
      for (const [from, to] of taken) if (x > from - reach && x < to + reach) x = from - reach;
      rider.shift = x;
      if (i) x -= room(box.riders[i - 1]);
    }
    return box.riders[0].w / 2 + 6 * k - (box.riders[0].shift + box.w / 2);
  };
  const short = place();
  if (short > 0) { box.w += 2 * short; place(); }
  if (box.shape === 'task') {
    // Lift the text clear of the rings.
    const below = box.h / 2 - box.nudge - (box.lines.length * size * LINE_HEIGHT) / 2;
    const grow = Math.max(0, EVENT_RADIUS * k + 4 * k - below);
    box.h += grow;
    box.nudge -= grow / 2;
  }
}

/** Fixes where each label goes, once the used sides are known, and the space it needs. */
function measureExtents(box: Box, style: Style) {
  const { k, small } = style;
  const height = box.lines.length * small * LINE_HEIGHT;
  box.up = box.down = box.h / 2;
  box.left = box.right = box.w / 2;
  if (box.labelAt !== 'inside' && box.lines.length) {
    const top = box.used.has('N');
    const bottom = box.used.has('S');
    box.labelAt = box.shape === 'gateway' ? (!top ? 'above' : !bottom ? 'below' : 'aside')
      : !bottom ? 'below' : !top ? 'above' : 'aside';
    const gap = (box.shape === 'gateway' ? 3 : 5) * k;
    if (box.labelAt === 'above') box.up += gap + height;
    if (box.labelAt === 'below') box.down += gap + height;
    if (box.labelAt === 'aside') {
      box.up += gap + height;
      box.right = Math.max(box.right, box.textWidth + 8 * k);
    } else {
      box.left = Math.max(box.left, box.textWidth / 2);
      box.right = Math.max(box.right, box.textWidth / 2);
    }
  }
  for (const rider of box.riders) {
    const text = rider.lines.length * small * LINE_HEIGHT;
    box.down = Math.max(box.down, box.h / 2 + rider.h / 2 + (rider.lines.length ? 3 * k + text : 0));
    box.right = Math.max(box.right, rider.shift + rider.w / 2 + 3 * k + rider.textWidth);
  }
}

// ── Columns ───────────────────────────────────────────────────────────────────

/**
 * The flows that BPMN draws with a small diamond: labeled, and out of an activity that
 * has another way out (8.4.13). A label on the only way out is just its name.
 */
export function conditionsOf(db: BpmnDb): Set<string> {
  const activities = new Set(db.getNodes().filter(isActivity).map(({ id }) => id));
  const sequence = db.getFlows().filter(({ kind, source }) => kind !== 'message' && kind !== 'association' && activities.has(source));
  return new Set([...groupBy(sequence, flow => flow.source).values()]
    .flatMap(flows => (flows.length > 1 ? flows.filter(flow => flow.kind === 'conditional') : [])).map(flow => flow.id));
}

function groupBy<T, K>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

function assignColumns(boxes: Box[], links: Link[]) {
  const flows = links.filter(link => link.step && link.from !== link.to && !link.from.artifact && !link.to.artifact);
  for (const link of links) if (link.from === link.to) link.back = true;
  const leaving = groupBy(flows, link => link.from);
  const entered = new Set(flows.map(link => link.to));

  // Depth first from the entries, so loops are cut where they point back.
  const state = new Map<Box, 'open' | 'done'>();
  for (const root of [...boxes.filter(box => !entered.has(box)), ...boxes]) {
    if (state.has(root)) continue;
    const stack = [{ box: root, next: 0 }];
    state.set(root, 'open');
    while (stack.length) {
      const top = stack[stack.length - 1];
      const link = leaving.get(top.box)?.[top.next++];
      if (!link) {
        state.set(top.box, 'done');
        stack.pop();
      } else if (state.get(link.to) === 'open') {
        link.back = true;
      } else if (!state.has(link.to)) {
        state.set(link.to, 'open');
        stack.push({ box: link.to, next: 0 });
      }
    }
  }

  const next = groupBy(flows.filter(link => !link.back), link => link.from);
  const reaches = (from: Box, target: Box) => {
    const seen = new Set([from]);
    const queue = [from];
    for (let box = queue.pop(); box; box = queue.pop()) {
      if (box === target) return true;
      for (const { to } of next.get(box) ?? []) if (!seen.has(to)) { seen.add(to); queue.push(to); }
    }
    return false;
  };
  // A message may arrive in the column it was sent from, never in an earlier one,
  // unless the two processes contradict each other.
  for (const link of links) {
    if (link.family !== 'message' || link.from === link.to || link.from.artifact || link.to.artifact) continue;
    if (reaches(link.to, link.from)) { link.back = true; continue; }
    link.min = 0;
    const group = next.get(link.from);
    if (group) group.push(link);
    else next.set(link.from, [link]);
  }

  const waiting = new Map<Box, number>();
  for (const group of next.values()) for (const { to } of group) waiting.set(to, (waiting.get(to) ?? 0) + 1);
  const queue = boxes.filter(box => !waiting.has(box));
  for (const box of queue) {
    for (const { to, min } of next.get(box) ?? []) {
      to.col = Math.max(to.col, box.col + min);
      const left = waiting.get(to)! - 1;
      waiting.set(to, left);
      if (!left) queue.push(to);
    }
  }
  // An entry that feeds a later step sits right before it, not at the far left.
  const incoming = new Set([...next.values()].flat().map(link => link.to));
  for (const box of boxes) {
    const group = next.get(box);
    if (group && !incoming.has(box)) box.col = Math.max(box.col, Math.min(...group.map(({ to, min }) => to.col - min)));
  }
}

// ── Rows ──────────────────────────────────────────────────────────────────────

function assignRows(bands: Band[], links: Link[]) {
  const cells = bands.map(() => new Map<number, Box>());
  const held = bands.map(() => new Map<number, number>());
  const entering = groupBy(links.filter(link => !link.back && link.step), link => link.to);
  const leaving = groupBy(links.filter(link => !link.back && link.step), link => link.from);
  const connected = new Set(links.filter(link => link.step || link.family === 'message').flatMap(link => [link.from, link.to]));
  /** The lowest row in use in each band. */
  const last = bands.map(() => -1);
  const put = (box: Box, row: number) => {
    box.row = row;
    box.placed = true;
    cells[box.band].set(cellKey(box.col, row), box);
    last[box.band] = Math.max(last[box.band], row);
  };

  const flowing = bands.flatMap(band => band.members).filter(box => !box.artifact && connected.has(box));
  const columns = [...groupBy(flowing, box => box.col).entries()].sort(([a], [b]) => a - b);
  for (const [col, column] of columns) {
    const ranked = column.map(box => {
      const near = (entering.get(box) ?? []).filter(link => link.from.placed && link.from.band === box.band);
      near.sort((a, b) => a.from.row - b.from.row || a.index - b.index);
      return { box, near, lead: near[0] };
    });
    ranked.sort((a, b) => a.box.band - b.box.band
      || (a.lead?.from.row ?? 1e6) - (b.lead?.from.row ?? 1e6)
      || (a.lead?.index ?? 1e6) - (b.lead?.index ?? 1e6)
      || a.box.order - b.box.order);
    for (const { box, near, lead } of ranked) {
      const want = lead?.from.row ?? 0;
      let best = 0;
      let least = Infinity;
      for (let row = 0; row <= last[box.band] + 1 && 10 * (row - want) < least; row++) {
        if (cells[box.band].has(cellKey(col, row))) continue;
        let cost = 10 * Math.abs(row - want) + (row < want ? 1 : 0) + 15 * (held[box.band].get(cellKey(col, row)) ?? 0);
        for (const link of near) {
          if (link.from.row !== row) continue;
          for (let c = link.from.col + 1; c < col; c++) if (cells[box.band].has(cellKey(c, row))) cost += 25;
        }
        if (cost < least) { least = cost; best = row; }
      }
      put(box, best);
      // Keep the row clear for the first connector that skips columns.
      const far = (leaving.get(box) ?? []).find(link => link.to.band === box.band);
      if (far) {
        for (let c = col + 1; c < far.to.col; c++) {
          const key = cellKey(c, box.row);
          held[box.band].set(key, (held[box.band].get(key) ?? 0) + 1);
        }
      }
    }
  }

  // Elements with no flow stand in a row of their own.
  bands.forEach((band, index) => {
    const loose = band.members.filter(box => !box.artifact && !connected.has(box));
    const row = last[index] + 1;
    loose.forEach((box, i) => {
      box.col = i % 8;
      put(box, row + Math.floor(i / 8));
    });
  });

  // An artifact goes next to the first thing it is associated with.
  const partners = groupBy(
    links.filter(link => link.family === 'association').flatMap(link => [{ box: link.from, other: link.to }, { box: link.to, other: link.from }]),
    pair => pair.box,
  );
  const lastColumn = Math.max(0, ...bands.flatMap(band => band.members).filter(box => box.placed).map(box => box.col));
  bands.forEach((band, index) => {
    for (const box of band.members.filter(member => member.artifact)) {
      const other = (partners.get(box) ?? []).map(pair => pair.other).find(candidate => candidate.placed);
      const above = box.node.kind === 'note' ? -1 : 1;
      const row = !other ? last[index] + 1
        : other.band === index ? other.row
          : other.band < index ? 0 : Math.max(0, last[index]);
      const col = other?.col ?? 0;
      const near: [number, number][] = [[0, above], [0, -above], [1, above], [-1, above], [1, -above], [-1, -above], [0, 2 * above], [0, -2 * above], [2, above], [-2, above]];
      if (!other || other.band !== index) near.unshift([0, 0]);
      const low = Math.min(0, ...band.members.filter(member => member.placed).map(member => member.row));
      const high = Math.max(0, last[index]);
      let spot: [number, number] = [0, high + 1 - row];
      let least = Infinity;
      near.forEach(([dx, dy], i) => {
        const [c, r] = [col + dx, row + dy];
        if (c < 0 || c > lastColumn || cells[index].has(cellKey(c, r))) return;
        // Gateways branch up and down, so the cells above and below them are better left free.
        const branch = [r - 1, r + 1].some(beside => cells[index].get(cellKey(c, beside))?.shape === 'gateway');
        const cost = i + (r < low || r > high ? 3 : 0) + (branch ? 5 : 0) + 3 * (held[index].get(cellKey(c, r)) ?? 0);
        if (cost < least) { least = cost; spot = [dx, dy]; }
      });
      box.col = col + spot[0];
      put(box, row + spot[1]);
    }
    // Whatever is not in a group moves out of its frame, to a row below it.
    for (const [id, members] of groupBy(band.members.filter(box => box.node.groupId !== undefined), box => box.node.groupId)) {
      if (bands.some(other => other !== band && other.members.some(box => box.node.groupId === id))) continue;
      const cols = members.map(box => box.col);
      const rows = members.map(box => box.row);
      const bottom = Math.max(...rows);
      const strangers = band.members.filter(box => box.node.groupId !== id
        && box.col >= Math.min(...cols) && box.col <= Math.max(...cols) && box.row >= Math.min(...rows) && box.row <= bottom);
      if (!strangers.length) continue;
      const moved = [...new Set(strangers.map(box => box.row))].sort((a, b) => a - b);
      for (const box of band.members) if (box.row > bottom) box.row += moved.length;
      for (const box of strangers) box.row = bottom + 1 + moved.indexOf(box.row);
    }
    const rows = [...new Set(band.members.map(box => box.row))].sort((a, b) => a - b);
    for (const box of band.members) box.row = rows.indexOf(box.row);
    band.rows = Math.max(1, rows.length);
  });
}

// ── Sides ─────────────────────────────────────────────────────────────────────

/** The part of a side that connectors can end on: its longest stretch without boundary events. */
function freeSide(box: Box, side: Side, k: number): [number, number] {
  const half = (side === 'E' || side === 'W' ? box.h : box.w) / 2 - 10 * k;
  let [low, high] = [-half, half];
  let from = -half;
  for (const rider of side === 'S' ? [...box.riders].sort((a, b) => a.shift - b.shift) : []) {
    const until = rider.shift - rider.w / 2 - 5 * k;
    if (from === -half || until - from > high - low) [low, high] = [from, Math.max(from, until)];
    from = rider.shift + rider.w / 2 + 5 * k;
  }
  return from > -half && half - from > high - low ? [from, half] : [low, high];
}

/** The end of a connector on one side of a shape. `turn` says to which hand the connector bends first: 0 when it is straight. */
interface Port { segment: Segment; turn: number; box: Box; side: Side; kind: string; /** The connector goes on inside, from this place. */ door?: Door }

/** Groups the sides that straight connectors join. Such a connector has one place for both of its ends. */
function joinedSides(ports: Map<string, Port[]>): Port[][][] {
  const on = groupBy([...ports.values()].flatMap(list => list.map(entry => ({ list, entry }))), ({ entry }) => entry.segment);
  const seen = new Set<Port[]>();
  return [...ports.values()].flatMap(start => {
    if (seen.has(start)) return [];
    seen.add(start);
    const group = [start];
    for (const list of group) for (const entry of list) for (const { list: other } of on.get(entry.segment)!) {
      if (!seen.has(other)) { seen.add(other); group.push(other); }
    }
    return [group];
  });
}

/** Places the ends of all connectors on sides that belong together. Their offsets count from the middle of the shape. */
function placePorts(lists: Port[][], flowLabels: Map<number, FlowLabel>, k: number) {
  const placed = new Set<Segment>();
  const place = ({ segment }: Port, offset: number) => { segment.offset = offset; placed.add(segment); };
  for (const list of lists) for (const entry of list) if (entry.door) place(entry, entry.door.offset);
  // A connector that bends soon stands outside of one that bends later, so they do not cross.
  const reach = ({ segment }: Port) => segment.b - segment.a;
  const order = (p: Port, q: Port) => p.turn - q.turn || p.turn * (reach(q) - reach(p)) || p.segment.link - q.segment.link;
  for (const list of lists) list.sort(order);

  // Round shapes: one point for each kind of connector, so an arrival never lies on a departure.
  for (const list of lists) {
    const { box } = list[0];
    if (!isRound(box)) continue;
    const base = box.host ? box.shift : 0;
    const kinds = [...groupBy(list, entry => entry.kind).values()];
    const step = Math.min(10 * k, (box.w - 6 * k) / kinds.length);
    // A straight run may have its place from the shape at its other end. The rest go around it.
    const spots: (number | undefined)[] = kinds.map(entries => entries.find(entry => placed.has(entry.segment))?.segment.offset);
    const fresh = spots.every(spot => spot === undefined);
    // From the middle outward, first one side, then the other.
    const free = kinds.flatMap((_, i) => (i ? [base + i * step, base - i * step] : [base])).filter(offset => !spots.some(spot => spot !== undefined && Math.abs(spot - offset) < step / 2));
    kinds.forEach((entries, i) => {
      const spot = fresh ? base + (i - (kinds.length - 1) / 2) * step : spots[i] ?? free.shift() ?? base;
      for (const entry of entries) place(entry, spot);
    });
  }

  // On straight sides, straight runs keep the middle, side by side.
  const sides = lists.filter(([{ box }]) => !isRound(box)).map(list => {
    const [from, to] = freeSide(list[0].box, list[0].side, k);
    return { list, from, to, before: list.filter(entry => entry.turn < 0).reverse(), after: list.filter(entry => entry.turn > 0), own: list.filter(entry => !entry.turn) };
  });
  if (!sides.length) return;
  const level = lists[0][0].side === 'E' || lists[0][0].side === 'W';
  const low = Math.max(...sides.map(({ from, before }) => from + (before.length ? PORT * k : 0)));
  const high = Math.min(...sides.map(({ to, after }) => to - (after.length ? PORT * k : 0)));
  const straight = [...new Map(sides.flatMap(({ own }) => own).map(entry => [entry.segment, entry])).values()].sort(order);
  const open = straight.filter(entry => !placed.has(entry.segment));
  const held = [...new Set(straight.filter(entry => placed.has(entry.segment)).map(entry => entry.segment.offset))].filter(offset => offset > low && offset < high).sort((a, b) => a - b);
  const wide = Math.max(0, ...straight.map(entry => flowLabels.get(entry.segment.link)?.width ?? 0));
  const apart = straight.length > 2 && wide && !level ? wide / 2 + 10 * k : PORT * k;
  if (open.length && !held.length) {
    const step = Math.min(apart, Math.max(0, high - low) / Math.max(1, open.length - 1));
    const half = (open.length - 1) / 2 * step;
    const middle = Math.min(Math.max(0, low + half), high - half);
    open.forEach((entry, i) => place(entry, middle - half + i * step));
  } else if (open.length) {
    // Some have their place from a round shape or from inside a sub-process. The others stand beside them, where there is most room.
    const { at, from, to } = [...held, high].map((to, at) => ({ at, from: at ? held[at - 1] : low, to })).reduceRight((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    const step = Math.min(apart, (to - from) / (open.length + (at && at < held.length ? 1 : 0)));
    open.forEach((entry, i) => place(entry, at ? from + (i + 1) * step : to - (open.length - i) * step));
  }

  // The others stand around them. Names of several rows on level lines need the lines further apart.
  for (const { list, from, to, before, after, own } of sides) {
    const tallest = level ? Math.max(0, ...list.map(entry => flowLabels.get(entry.segment.link)?.height ?? 0)) : 0;
    const port = Math.max(PORT * k, tallest / 2 + 6 * k);
    if (!own.length) {
      const step = Math.min(port, (to - from) / Math.max(1, list.length - 1));
      const half = (list.length - 1) / 2 * step;
      const middle = Math.min(Math.max(0, from + half), to - half);
      list.forEach((entry, i) => place(entry, middle - half + i * step));
      continue;
    }
    const offsets = own.map(entry => entry.segment.offset);
    // A connector from inside can stand past a boundary event. The others stay on the free part.
    const [first, last] = [Math.min(...offsets, to + port), Math.max(...offsets, from - port)];
    before.forEach((entry, i) => place(entry, first - (i + 1) * Math.min(port, Math.max(0, first - from) / before.length)));
    after.forEach((entry, i) => place(entry, last + (i + 1) * Math.min(port, Math.max(0, to - last) / after.length)));
  }
}

/**
 * Moves the connectors of a shape along its side where they would lie on those of a shape that
 * faces it. `open` has the runs that end at a pool, with the line of that end: such a run crosses
 * the whole gap in front of the pool.
 */
function partPorts(groups: Port[][][], open: ReadonlyMap<Segment, number>, k: number) {
  const from = (run: Segment) => run.a - (open.get(run) === run.a ? 0.3 : 0);
  const to = (run: Segment) => run.b + (open.get(run) === run.b ? 0.3 : 0);
  const pass = (p: Segment, q: Segment) => from(p) < to(q) && from(q) < to(p);
  const lines = new Map<string, Segment[]>();
  for (const group of groups) {
    const segments = [...new Set(group.flat().map(entry => entry.segment))];
    const met = segments.flatMap(segment => (lines.get(`${segment.vertical} ${segment.line}`) ?? []).filter(other => pass(segment, other))
      .map(other => ({ segment, offset: other.offset })));
    const clear = (shift: number) => met.every(({ segment, offset }) => Math.abs(segment.offset + shift - offset) >= 9 * k);
    if (!clear(0)) {
      const rooms = group.map(list => {
        const { box, side } = list[0];
        if (list.some(entry => entry.door)) return [0, 0];
        const base = box.host ? box.shift : 0;
        const [from, to] = isRound(box) ? [base + 3 * k - box.w / 2, base + box.w / 2 - 3 * k] : freeSide(box, side, k);
        const offsets = list.map(entry => entry.segment.offset);
        return [from - Math.min(...offsets), to - Math.max(...offsets)];
      });
      const [least, most] = [Math.max(...rooms.map(([from]) => from)), Math.min(...rooms.map(([, to]) => to))];
      for (let shift = k; shift <= Math.max(-least, most); shift += k) {
        const way = shift <= most && clear(shift) ? 1 : -shift >= least && clear(-shift) ? -1 : 0;
        if (!way) continue;
        for (const segment of segments) segment.offset += way * shift;
        break;
      }
    }
    for (const segment of segments) {
      const key = `${segment.vertical} ${segment.line}`;
      const line = lines.get(key);
      if (line) line.push(segment);
      else lines.set(key, [segment]);
    }
  }
}

/** What leaving (or entering) each side of a shape costs a connector. */
function sidesFor(box: Box, link: Pick<Link, 'family' | 'back' | 'rider' | 'into' | 'pair'>, role: 'out' | 'in', branches: number, k: number): Terminal['sides'] {
  // A boundary event stands on the lower edge, so its connectors come and go below.
  if (role === 'out' ? link.rider : link.into) return { S: 0 };
  const gateway = box.shape === 'gateway';
  const cost: Record<Side, number> = link.family === 'message' ? { N: 0, S: 0, E: 7, W: 7 }
    : link.family === 'association' ? { N: 0, S: 0, E: 1, W: 1 }
      : link.back ? { N: 0.5, S: 0.8, E: role === 'out' ? 3 : 5, W: role === 'out' ? 6 : 2 }
        : role === 'out' ? (gateway && branches > 1 ? { E: 0, N: 1, S: 1, W: 14 } : { E: 0, N: 5, S: 5, W: 14 })
          : (gateway && branches > 1 ? { W: 0, N: 1, S: 1, E: 14 } : { W: 0, N: 4, S: 4, E: 14 });
  const round = isRound(box);
  for (const side of ['E', 'W', 'N', 'S'] as const) {
    let trunk = false;
    for (const use of box.used.get(side) ?? []) {
      if (link.pair !== undefined && use.pair === link.pair) continue;
      // Branches of a gateway share a trunk above or below it, and leave the main line alone.
      if (use.role === role && use.family === link.family) {
        if (gateway && (side === 'N' || side === 'S')) trunk = true;
        else cost[side] += gateway ? 9 : 1.2;
      }
      // A round shape has one point on each side, so two kinds of connector would lie on top of each other.
      else cost[side] += round ? 12 : use.family === 'message' && link.family === 'message' ? 1.2 : 5;
    }
    if (trunk) cost[side] += 1.5;
  }
  // A label has to move when its side is used, and riders occupy the bottom edge.
  if (box.shape === 'event' || box.shape === 'data') cost.S += 2.5;
  if (box.riders.length) {
    const [low, high] = freeSide(box, 'S', k);
    cost.S += high - low >= 2 * PORT * k ? 2 : 8;
  }
  return cost;
}

// ── One scope ─────────────────────────────────────────────────────────────────

function arrange(db: BpmnDb, scopes: Map<string | undefined, Scope>, id: string | undefined, style: Style, depth: number): Contents {
  const { k, size, small, measure } = style;
  const { nodes, flows, toPools, exits } = scopes.get(id)!;
  const pools = id === undefined ? db.getPools() : [];
  // A sub-process can have lanes of its own. They fill its frame, as if it were a pool that is not drawn.
  const ownLanes = id === undefined ? [] : db.getLanes().filter(lane => lane.parentId === id);
  const parts: BpmnPool[] = ownLanes.length ? [{ id: id!, label: '', laneIds: ownLanes.map(lane => lane.id), implicit: true }] : pools;
  const partOf = (node: BpmnNode) => (id === undefined ? node.poolId : ownLanes.length ? id : undefined);
  const laneOf = (node: BpmnNode) => (node.laneParentId === id ? node.laneId : undefined);
  const result: Contents = { nodes: [], edges: [], pools: [], lanes: [], groups: [], width: 0, height: 0, hasPools: pools.length > 0, exits: new Map() };
  if (!nodes.length && !parts.length) return result;

  // Elements, with nested diagrams laid out first.
  const boxes = new Map<string, Box>();
  nodes.forEach((node, order) => {
    const inner = scopes.has(node.id) ? arrange(db, scopes, node.id, style, depth + 1) : undefined;
    boxes.set(node.id, makeBox(node, order, style, inner));
  });
  const cells: Box[] = [];
  for (const box of boxes.values()) {
    const host = box.node.attachedTo === undefined ? undefined : boxes.get(box.node.attachedTo);
    if (host && host !== box) { box.host = host; host.riders.push(box); } else cells.push(box);
  }
  for (const box of cells) placeRiders(box, style);

  // Bands: one for each lane, one for each pool without lanes, and one for
  // whatever was written outside them, so that nothing disappears.
  const bands: Band[] = [];
  const band = (pool: BpmnPool | undefined, lane: BpmnLane | undefined, members: Box[]) =>
    bands.push({ pool, lane, members, first: 0, rows: 1 });
  const known = new Set(parts.map(pool => pool.id));
  // Notes and data have no lane of their own (10.8), and a note no pool either. One that is
  // written outside them, and in no group, stands with the element it is connected to.
  const homes = new Map<Box, BpmnNode>();
  for (const { from, to } of parts.length ? flows : []) {
    const [source, target] = [boxes.get(from)!, boxes.get(to)!];
    for (const [box, { artifact, node }] of [[source, target], [target, source]] as const) {
      if (!box.artifact || artifact || homes.has(box) || laneOf(box.node) !== undefined || box.node.groupId !== undefined) continue;
      if (partOf(box.node) === partOf(node) || (box.node.kind === 'note' && box.node.poolId === undefined)) homes.set(box, node);
    }
  }
  const home = (box: Box) => homes.get(box) ?? box.node;
  for (const pool of parts) {
    const members = cells.filter(box => partOf(home(box)) === pool.id);
    const lanes = id === undefined ? db.getLanes().filter(lane => lane.parentId === undefined && lane.poolId === pool.id) : ownLanes;
    for (const lane of lanes) band(pool, lane, members.filter(box => laneOf(home(box)) === lane.id));
    const rest = members.filter(box => !lanes.some(lane => lane.id === laneOf(home(box))));
    if (rest.length || !lanes.length) band(pool, undefined, rest);
  }
  const outside = cells.filter(box => !known.has(partOf(home(box)) ?? ''));
  if (outside.length || !bands.length) band(undefined, undefined, outside);
  bands.forEach((entry, index) => entry.members.forEach(box => { box.band = index; }));

  const links: Link[] = [];
  for (const { flow, index, from, to } of flows) {
    const source = boxes.get(from)!;
    const target = boxes.get(to)!;
    links.push({
      flow, index, from: source.host ?? source, to: target.host ?? target, rider: source.host ? source : undefined, into: target.host ? target : undefined,
      family: flow.kind === 'message' ? 'message' : flow.kind === 'association' ? 'association' : 'sequence',
      // A compensation event leads to its handler by an association (10.7.1), and the handler stands where a next step would.
      step: flow.kind === 'association' ? !!source.host && isActivity(target.node) : flow.kind !== 'message',
      back: false, min: 1,
      pair: flow.kind === 'message' && !source.host && !target.host ? [from, to].sort().join('\0') : undefined,
    });
  }
  assignColumns(cells, links);
  assignRows(bands, links);

  let rowCount = 0;
  for (const entry of bands) {
    entry.first = rowCount;
    rowCount += entry.rows;
    for (const box of entry.members) box.row += entry.first;
  }
  const columnCount = Math.max(0, ...cells.map(box => box.col)) + 1;

  // Row lines: a gap around each pool, a channel above each row, and one below
  // the last row of each band.
  type RowLine = { type: 'gap' | 'channel' | 'row'; band: number };
  const rowLines: RowLine[] = [];
  const rowLine: number[] = [];
  const bandLines: { from: number; to: number }[] = [];
  bands.forEach((entry, b) => {
    if (result.hasPools && (b === 0 || bands[b - 1].pool !== entry.pool)) rowLines.push({ type: 'gap', band: b });
    const from = rowLines.length;
    for (let r = 0; r < entry.rows; r++) {
      rowLines.push({ type: 'channel', band: b });
      rowLine.push(rowLines.length);
      rowLines.push({ type: 'row', band: b });
    }
    rowLines.push({ type: 'channel', band: b });
    bandLines.push({ from, to: rowLines.length - 1 });
  });
  if (result.hasPools) rowLines.push({ type: 'gap', band: bands.length - 1 });
  const poolSpan = (pool: BpmnPool | undefined) => {
    const own = bands.flatMap((entry, b) => (entry.pool === pool ? [bandLines[b]] : []));
    return { from: own[0].from, to: own[own.length - 1].to };
  };

  const gridWidth = 2 * columnCount + 1;
  const columnLine = (col: number) => 2 * col + 1;
  /** One more line than the columns need, beside all pools. */
  const lineCount = gridWidth + (result.hasPools ? 1 : 0);
  const blocked = new Set(cells.map(box => rowLine[box.row] * lineCount + columnLine(box.col)));
  // A message between two pools goes around every pool that stands between them, on a line to the right of them all.
  const between = (one: BpmnPool | undefined, two: BpmnPool | undefined): Set<number> => {
    const [a, b] = [one, two].map(pool => bands.findIndex(entry => entry.pool === pool)).sort((p, q) => p - q);
    return new Set(bands.flatMap((entry, at) => (at > a && at < b && entry.pool && entry.pool !== one && entry.pool !== two ? [at] : [])));
  };
  const barredBy = (one: BpmnPool | undefined, two: BpmnPool | undefined): RouteRequest['barred'] => {
    if (!result.hasPools || !between(one, two).size) return undefined;
    return y => rowLines[y].type !== 'gap' && bands[rowLines[y].band].pool !== one && bands[rowLines[y].band].pool !== two;
  };
  const outer = gridWidth;
  const freshRouter = () => new Router(
    lineCount, rowLines.length, blocked,
    x => x % 2 === 1 && x !== outer,
    y => rowLines[y].type === 'row',
    y => rowLines[y].type === 'gap',
    y => (rowLines[y].type === 'row' || rowLines[y + 1]?.type === 'row' ? 0.8 : 0.35),
    style.work.left,
    result.hasPools ? outer : -1,
  );

  const outCount = groupBy(links.filter(link => link.family === 'sequence' && link.from !== link.to), link => link.rider ?? link.from);
  const inCount = groupBy(links.filter(link => link.family === 'sequence' && link.from !== link.to), link => link.to);
  const terminal = (box: Box, link: Pick<Link, 'index' | 'family' | 'back' | 'rider' | 'into' | 'pair'>, role: 'out' | 'in'): Terminal => {
    const door = box.doors.get(link.index);
    return {
      x: columnLine(box.col), y: rowLine[box.row],
      sides: door ? { [door.side]: 0 } : sidesFor(box, link, role, (role === 'out' ? outCount : inCount).get(box)?.length ?? 0, k),
    };
  };
  const use = (box: Box, side: Side, role: 'out' | 'in', family: Link['family'], pair?: string) => {
    const uses = box.used.get(side);
    if (uses) uses.push({ family, role, pair });
    else box.used.set(side, [{ family, role, pair }]);
  };

  // Message flows that end at a pool instead of an element inside it, and connectors that leave this sub-process.
  const poolLinks: PoolLink[] = [];
  const poolById = new Map(pools.map(pool => [pool.id, pool]));
  for (const entry of toPools) {
    const from = boxes.get(entry.from) ?? poolById.get(entry.from);
    const to = boxes.get(entry.to) ?? poolById.get(entry.to);
    if (from && to) poolLinks.push({ flow: entry.flow, index: entry.index, from, to, pair: [entry.flow.source, entry.flow.target].sort().join('\0') });
  }
  for (const { flow, index, id: inside, side } of exits) poolLinks.push({ flow, index, from: boxes.get(inside)!, to: { border: side } });

  /** Routes everything in one order. Earlier connectors get the better paths. */
  function routeAll(order: Link[]): { paths: Map<number, Path>; score: number; used: Box['used'][] } {
    const router = freshRouter();
    const paths = new Map<number, Path>();
    const loops = new Map<Box, number>();
    const pairs = new Map<string, Route[]>();
    for (const box of cells) box.used = new Map();
    for (const link of order) {
      const { from, to } = link;
      const samePool = bands[from.band].pool === bands[to.band].pool;
      const limits = link.family === 'message' || !samePool ? { from: 0, to: rowLines.length - 1 } : poolSpan(bands[from.band].pool);
      const loop = from === to;
      const turn = LOOPS[(loops.get(from) ?? 0) % LOOPS.length];
      if (loop && !link.rider) loops.set(from, (loops.get(from) ?? 0) + 1);
      const request: RouteRequest = {
        // A retry from a boundary event leaves below its host and comes back in on the left.
        from: loop && !link.rider ? { x: columnLine(from.col), y: rowLine[from.row], sides: { [turn[0]]: 0 } } : terminal(from, link, 'out'),
        to: loop ? { x: columnLine(to.col), y: rowLine[to.row], sides: link.into ? { S: 0 } : link.rider ? { W: 0, N: 2 } : { [turn[1]]: 0 } } : terminal(to, link, 'in'),
        minY: limits.from, maxY: limits.to,
        fromKey: `${(link.rider ?? from).node.id}>`, toKey: `>${(link.into ?? to).node.id}`, pair: link.pair,
        barred: link.family === 'message' ? barredBy(bands[from.band].pool, bands[to.band].pool) : undefined,
      };
      if (request.barred) {
        // The way around is long enough without going over the far side of its own pools too.
        for (const [end, other] of [[request.from, request.to], [request.to, request.from]] as [Terminal, Terminal][]) {
          const away = other.y > end.y ? 'N' : 'S';
          if (end.sides[away] !== undefined) end.sides[away] += DETOUR;
        }
      }
      // A second connector between the same two shapes takes other sides, or it would hide the first.
      const pair = request.fromKey + request.toKey;
      const twins = pairs.get(pair) ?? [];
      if (!loop && link.pair === undefined) for (const twin of twins) {
        for (const [sides, side] of [[request.from.sides, twin.exit], [(request.to as Terminal).sides, twin.entry]] as const) {
          if (sides[side] !== undefined) sides[side] += 14;
        }
      }
      const route = router.route(request);
      if (!route) continue;
      pairs.set(pair, [...twins, route]);
      use(from, route.exit, 'out', link.family, link.pair);
      use(to, route.entry, 'in', link.family, link.pair);
      paths.set(link.index, { route, segments: segmentsOf(route.points, link.index, false), reversed: false });
    }
    for (const { flow, index, from, to, pair } of poolLinks) {
      if (isBox(from) === isBox(to)) continue;
      const box = isBox(from) ? from : to as Box;
      const pool = isBox(from) ? to as BpmnPool | Border : from;
      const cell = box.host ?? box;
      if (bands[cell.band].pool === pool) continue;
      const span = 'border' in pool ? undefined : poolSpan(pool);
      const below = 'border' in pool ? pool.border === 'S' : span!.from > rowLine[cell.row];
      const line = span ? (below ? span.from - 1 : span.to + 1) : below ? rowLines.length - 1 : 0;
      const family = flow.kind === 'association' ? 'association' : 'message';
      const barred = 'border' in pool ? undefined : barredBy(bands[cell.band].pool, pool);
      const start = terminal(cell, { index, family, back: false, rider: box.host ? box : undefined, pair }, 'out');
      const away = below ? 'N' : 'S';
      if (barred && start.sides[away] !== undefined) start.sides[away] += DETOUR;
      const route = router.route({
        from: start,
        to: { line, side: below ? 'S' : 'N', near: columnLine(cell.col) },
        minY: 0, maxY: rowLines.length - 1, fromKey: `${box.node.id}>`, toKey: `>${'id' in pool ? pool.id : pool.border}:${index}`, pair, barred,
      });
      if (!route) continue;
      use(cell, route.exit, isBox(from) ? 'out' : 'in', family, pair);
      paths.set(index, { route, segments: segmentsOf(route.points, index, true), reversed: !isBox(from) });
    }
    style.work.left -= router.work;
    return { paths, score: router.score() + 1000 * (links.length + poolLinks.length - paths.size), used: cells.map(box => box.used) };
  }

  // Straight runs come first in every order. After them, neither "nearest first"
  // nor "farthest first" is always better, so both are tried and the tidier kept.
  const rows = (link: Link) => Math.abs(link.from.row - link.to.row);
  const tier = (link: Link) => (link.family === 'sequence' ? (link.back ? 2 : rows(link) ? 1 : 0) : link.family === 'association' ? 3 : 4);
  const span = (link: Link) => Math.abs(link.from.col - link.to.col) + rows(link) * 1.5;
  const attempt = (way: 1 | -1) => routeAll([...links].sort((a, b) =>
    tier(a) - tier(b) || way * (rows(a) - rows(b)) || way * (span(a) - span(b)) || a.index - b.index));
  const before = style.work.left;
  let chosen = attempt(1);
  // The second order costs about as much as the first, so a large diagram makes do with one.
  if (before - style.work.left < style.work.left / 2) {
    const other = attempt(-1);
    if (other.score < chosen.score) chosen = other;
  }
  const { paths } = chosen;
  cells.forEach((box, i) => { box.used = chosen.used[i]; });

  // A boundary event, or the part of an edge that boundary events leave free, can stand to the side of a narrow
  // shape right below it. A straight run would miss that shape.
  for (const link of links) {
    const path = paths.get(link.index);
    if (path?.segments.length !== 1 || !path.segments[0].vertical) continue;
    const down = path.route.points[0].y < path.route.points[1].y;
    const [above, below] = down ? [link.from, link.to] : [link.to, link.from];
    const rider = down ? link.rider : link.into;
    const room = (box: Box, side: Side) => {
      const door = box.doors.get(link.index);
      return door ? [door.offset, door.offset] : isRound(box) ? [-6 * k, 6 * k] : freeSide(box, side, k);
    };
    const [left, right] = rider ? [rider.shift, rider.shift] : room(above, 'S');
    const [low, high] = room(below, 'N');
    // Several connectors on a round shape stand up to 10 beside its middle, so they need all of that.
    const several = !rider && isRound(below) && (below.used.get('N')?.length ?? 0) > 1;
    if (several ? left <= -10 * k && right >= 10 * k : left <= high && right >= low) continue;
    const { line, a, b } = path.segments[0];
    const [bend, way] = [b - 1, left > high ? 1 : -1];
    const piece = { link: link.index, track: 0, offset: 0, port: false };
    const upper: Segment = { ...piece, vertical: true, line, a, b: bend, turnA: 0, turnB: -way };
    const level: Segment = { ...piece, vertical: false, line: bend, a: line, b: line, turnA: way, turnB: -way };
    const lower: Segment = { ...piece, vertical: true, line, a: bend, b, turnA: way, turnB: 0 };
    path.segments = down ? [upper, level, lower] : [lower, level, upper];
    const [first, last] = path.route.points;
    path.route = { ...path.route, points: [first, { x: line, y: bend }, { x: line, y: bend }, last] };
  }

  const flowLabels = new Map<number, FlowLabel>();
  const conditions = conditionsOf(db);
  for (const link of [...links, ...poolLinks]) {
    if (!link.flow.label || 'border' in link.to) continue;
    const wrapped = wrapText(link.flow.label, 104 * k, small, style.measureFlowLabel);
    // The marks at the start of a connector: a diamond, a circle, or a slash.
    const lead = (conditions.has(link.flow.id) ? 18 : link.flow.kind === 'default' ? 16 : link.flow.kind === 'message' ? 10 : 0) * k;
    flowLabels.set(link.index, { ...wrapped, height: wrapped.lines.length * small * LINE_HEIGHT, lead });
  }

  // ── Ends on the shapes ──
  const linkByIndex = new Map(links.map(link => [link.index, link]));
  const ports = new Map<string, Port[]>();
  const attach = (box: Box, side: Side, segment: Segment, turn: number, kind: string) => {
    segment.port = true;
    const key = `${box.node.id}\0${side}`;
    const door = box.doors.get(segment.link);
    // The other connectors on that side stand around a door as they do around a straight one.
    const port = { segment, turn: door ? 0 : turn, box, side, kind, door };
    const list = ports.get(key);
    if (list) list.push(port);
    else ports.set(key, [port]);
  };
  for (const [index, { route, segments }] of paths) {
    const first = segments[0];
    const last = segments[segments.length - 1];
    const link = linkByIndex.get(index);
    const turnOf = (segment: Segment, start: boolean) => {
      if (segments.length === 1) return 0;
      const forward = start ? route.points[1] : route.points[route.points.length - 2];
      const atB = segment.vertical ? forward.y === segment.b : forward.x === segment.b;
      return atB ? segment.turnB : segment.turnA;
    };
    const family = link?.family ?? 'message';
    // On a round shape, connectors of one kind meet in one point. Messages each have their own.
    const kind = family === 'message' ? `message ${index}` : family;
    attach(link?.rider ?? link?.from ?? boxAt(index), route.exit, first, turnOf(first, true), `out ${kind}`);
    if (link) attach(link.into ?? link.to, route.entry, last, turnOf(last, false), `in ${kind}`);
  }
  function boxAt(index: number): Box {
    const link = poolLinks.find(candidate => candidate.index === index)!;
    return (isBox(link.from) ? link.from : link.to) as Box;
  }

  // Two messages side by side have their names on the outside. With more of them, the names in between
  // stand on their own lines, so the lines need distance, and the shapes the width for it.
  const facing = joinedSides(ports);
  const staggered = new Map<number, Side>();
  for (const lists of facing) {
    if (lists[0][0].side === 'E' || lists[0][0].side === 'W') continue;
    const straight = [...new Set(lists.flat().filter(entry => entry.turn === 0).map(entry => entry.segment.link))];
    const wide = Math.max(0, ...straight.map(index => flowLabels.get(index)?.width ?? 0));
    if (straight.length < 3 || !wide) continue;
    const need = Math.min(480 * k, (straight.length - 1) * (wide / 2 + 10 * k) + 20 * k);
    for (const [{ box }] of lists) if (!isRound(box)) box.w = Math.max(box.w, need);
    // From four names on, neighbors take turns, one high and one low, right beside the shape that has the most.
    const [{ side }] = lists.reduce((most, list) => (list.length > most.length ? list : most));
    if (straight.length > 3) for (const index of straight) staggered.set(index, side);
  }

  for (const box of cells) measureExtents(box, style);

  // ── Offsets: ports, then tracks ──
  for (const lists of facing) placePorts(lists, flowLabels, k);
  partPorts(facing, new Map(poolLinks.flatMap(({ index }) => {
    const path = paths.get(index);
    const last = path?.segments[path.segments.length - 1];
    return last?.vertical ? [[last, path!.route.points[path!.route.points.length - 1].y] as const] : [];
  })), k);
  for (const { segments } of paths.values()) {
    segments.forEach((segment, i) => {
      for (const next of [segments[i - 1], segments[i + 1]]) {
        // Runs in a channel get tracks of their own later. Those through cells mostly stay on the center line.
        const center = next && (next.vertical ? next.line % 2 === 1 : rowLines[next.line].type === 'row');
        if (!next?.port && !center) continue;
        if (next.line === segment.a) segment.exactA = next.offset;
        else segment.exactB = next.offset;
      }
    });
  }
  const inner = [...paths.values()].flatMap(path => path.segments).filter(segment => !segment.port);
  const portRuns = [...paths.values()].flatMap(path => path.segments).filter(segment => segment.port);
  const portsOf = groupBy([...ports.values()].flatMap(list => list.map(entry => ({ list, entry }))), ({ entry }) => entry.segment);
  /** Where the end of a connector can stand on the shapes it touches. */
  const rangeOf = (segment: Segment) => portsOf.get(segment)!.reduce(([least, most], { entry: { box, side } }) => {
    const base = box.host ? box.shift : 0;
    const [from, to] = isRound(box) ? [base + 3 * k - box.w / 2, base + box.w / 2 - 3 * k] : freeSide(box, side, k);
    return [Math.max(least, from), Math.min(most, to)];
  }, [-Infinity, Infinity]);
  /** Moves the end of a connector along its shape, by at least 8 to one side, to a place where nothing else runs. */
  const nudge = (segment: Segment, way: number): boolean => {
    // Several connectors of one kind leave a round shape as one line.
    if (portsOf.get(segment)!.some(({ list, entry: { box, kind, door } }) => door || (isRound(box) && list.filter(entry => entry.kind === kind).length > 1))) return false;
    const [least, most] = rangeOf(segment);
    const rivals = portRuns.filter(run => run !== segment && run.vertical === segment.vertical && run.line === segment.line && run.a <= segment.b && segment.a <= run.b);
    for (let step = 8 * k; step <= 24 * k; step += 2 * k) {
      const offset = segment.offset + way * step;
      if (offset < least || offset > most || rivals.some(run => Math.abs(run.offset - offset) < 6 * k)) continue;
      segment.offset = offset;
      return true;
    }
    return false;
  };
  const tracksOn = (vertical: boolean) => {
    const widths = new Map<number, number>();
    for (const [line, runs] of groupBy(inner.filter(segment => segment.vertical === vertical), segment => segment.line)) {
      const count = assignTracks(runs);
      // Lines that carry a label need more room between them.
      const tall = new Array<number>(count).fill(0);
      if (!vertical) for (const run of runs) tall[run.track] = Math.max(tall[run.track], (flowLabels.get(run.link)?.height ?? 0) / k);
      const at = [0];
      for (let track = 1; track < count; track++) {
        const [p, q] = [tall[track], tall[track - 1]];
        at[track] = at[track - 1] + (p || q ? Math.max(2 * TRACK, (p + q) / 2 + (p && q ? 5 : 8)) : TRACK);
      }
      // Two connectors that trade rows inside one channel meet at one end whatever the
      // order of their tracks. Moving one end a little along its shape parts them.
      const beside = (run: Segment, end: number) => {
        const path = paths.get(run.link)!.segments;
        const i = path.indexOf(run);
        return [path[i - 1], path[i + 1]].find(next => next?.port && next.line === end);
      };
      for (const p of runs) for (const q of runs) {
        if (p.track >= q.track || !collisions(p, q)) continue;
        for (const [end, turn, exact] of [[p.a, p.turnA, p.exactA], [p.b, p.turnB, p.exactB]] as const) {
          const meets = (other: number, bend: number, place?: number) => other === end && turn > 0 && bend < 0 && Math.abs(place! - exact!) < 2;
          if (!meets(q.a, q.turnA, q.exactA) && !meets(q.b, q.turnB, q.exactB)) continue;
          const [mine, other] = [beside(p, end), beside(q, end)];
          const moved = [mine, other].find(next => next && (nudge(next, 1) || nudge(next, -1))) ?? mine ?? other;
          if (!moved) continue;
          if (moved.offset === exact) moved.offset += (moved.offset + 8 * k > rangeOf(moved)[1] ? -8 : 8) * k;
          const run = moved === mine ? p : q;
          if (run.a === end) run.exactA = moved.offset;
          else run.exactB = moved.offset;
        }
      }
      const width = at[count - 1];
      // Two runs that only meet at a corner overlap when each turns on the far side of the other.
      const ahead = (p: Segment, q: Segment) => p.a < q.b || (p.a === q.b && (p.exactA ?? 0) < (q.exactB ?? 0));
      const met = portRuns.filter(port => port.vertical === vertical && port.line === line && runs.some(run => ahead(run, port) && ahead(port, run))).map(port => port.offset / k);
      const [under, over] = [Math.max(...met) + 10 + width / 2, Math.min(...met) - 10 - width / 2];
      const shift = !met.length || (under - width / 2 >= 22 && over + width / 2 <= -22) ? 0 : under <= -over ? Math.max(12, under) : Math.min(-12, over);
      for (const run of runs) run.offset = (at[run.track] - width / 2 + shift) * k;
      // The channel is centered on its line, so tracks that stand far to one side need a wider one.
      widths.set(line, width + 2 * Math.max(0, Math.abs(shift) - 12));
    }
    return widths;
  };
  const columnTracks = tracksOn(true);
  const rowTracks = tracksOn(false);
  // Two connectors that turn at the same place, one from each side, can lie on each other there. One moves to the
  // side it turns to.
  const corners = [...paths.values()].flatMap(({ segments }) => segments.length < 2 ? [] : segments.flatMap((run, i) => {
    if (!run.port) return [];
    const { line, offset } = segments[i ? i - 1 : 1];
    return [{ run, line, offset, first: line === run.b, turn: portsOf.get(run)![0].entry.turn }];
  }));
  for (const meeting of groupBy(corners, ({ run, line }) => `${run.vertical} ${run.line} ${line}`).values()) {
    for (const p of meeting) for (const q of meeting) {
      if (p.first && !q.first && Math.abs(p.run.offset - q.run.offset) < 4 * k && p.offset > q.offset + 0.5) void (nudge(q.run, q.turn) || nudge(p.run, p.turn));
    }
  }
  const selfLoops = new Set(links.filter(link => link.from === link.to).flatMap(link => [2 * link.from.col, 2 * (link.from.col + 1)]));

  // ── Pixels: columns ──
  const extent = (count: number, pick: (box: Box) => number, slot: (box: Box) => number) => {
    const sizes = new Array<number>(count).fill(0);
    for (const box of cells) sizes[slot(box)] = Math.max(sizes[slot(box)], pick(box));
    return sizes;
  };
  const colLeft = extent(columnCount, box => box.left, box => box.col);
  const colRight = extent(columnCount, box => box.right, box => box.col);
  const rowUp = extent(rowCount, box => box.up, box => box.row);
  const rowDown = extent(rowCount, box => box.down, box => box.row);
  // Connectors that pass through empty cells need their room in the row or column too.
  for (const { vertical, line, offset } of inner) {
    const [before, after, at] = vertical ? [colLeft, colRight, (line - 1) / 2] : [rowUp, rowDown, rowLine.indexOf(line)];
    if (before[at] === undefined) continue;
    before[at] = Math.max(before[at], 10 * k - offset);
    after[at] = Math.max(after[at], 10 * k + offset);
  }
  const channel = Array.from({ length: columnCount + 1 }, (_, c) => {
    const tracks = columnTracks.get(2 * c);
    const edge = c === 0 || c === columnCount;
    return Math.max(edge ? 14 * k : style.columnGap, tracks === undefined ? 0 : (tracks + (selfLoops.has(2 * c) ? 52 : 34)) * k);
  });

  // Group frames need room of their own around the members.
  const groups = db.getGroups().filter(group => group.parentId === id).map(group => ({
    group, members: cells.filter(box => box.node.groupId === group.id),
  })).filter(({ members }) => members.length);
  const rowPad = new Map<number, number>();
  for (const { group, members } of groups) {
    const cols = members.map(box => box.col);
    const rows = members.map(box => rowLine[box.row]);
    for (const c of [Math.min(...cols), Math.max(...cols) + 1]) channel[c] += 14 * k;
    rowPad.set(Math.min(...rows) - 1, (group.label ? 32 : 18) * k);
    rowPad.set(Math.max(...rows) + 1, Math.max(rowPad.get(Math.max(...rows) + 1) ?? 0, 16 * k));
  }

  // Room for the name of each flow, on a level stretch that is only its own and clear of other connectors.
  const ways = new Map([...paths].map(([index, path]) => {
    const link = linkByIndex.get(index);
    return [index, legsOf(path, (link?.from ?? boxAt(index)).w / 2, (link?.to.w ?? 0) / 2)];
  }));
  const [uprights, levels] = [true, false].map(vertical => groupBy([...ways].flatMap(([index, legs]) =>
    legs.filter(leg => leg.vertical === vertical).map(leg => ({ index, ...leg }))), leg => leg.at.line));
  const ownParts = findOwnParts(links, paths, ways);
  /** From one column line to the next: half a channel, and one side of a column. */
  const gridStep = (line: number) => (line === gridWidth - 1 ? channel[columnCount] / 2 : line % 2 ? Math.max(14 * k, colRight[(line - 1) / 2]) + channel[(line + 1) / 2] / 2
    : channel[line / 2] / 2 + Math.max(14 * k, colLeft[line / 2]));
  const distance = (u: Spot, v: Spot) => {
    let sum = v.off - u.off;
    for (let line = u.line; line < v.line; line++) sum += gridStep(line);
    return sum;
  };
  for (const { index } of [...links, ...poolLinks]) {
    const label = flowLabels.get(index);
    const legs = ways.get(index);
    if (!label || !legs) continue;
    const half = label.height / 2 + 3 * k;
    let least = Infinity;
    let widen = -1;
    // Best on its own part, clear of everything. Then beside a parallel line, and only then where several run as one.
    for (const strict of [2, 1, 0]) {
      const { start, end } = strict ? ownParts.get(index)! : wholePath(legs);
      legs.forEach((leg, i) => {
        if (leg.vertical || i < start.leg || i > end.leg) return;
        const first = i === start.leg ? start.at : leg.from;
        const last = i === end.leg ? end.at : leg.to;
        const [low, high] = isBefore(first, last) ? [first, last] : [last, first];
        const [above, below] = [{ ...leg.at, off: leg.at.off - half }, { ...leg.at, off: leg.at.off + half }];
        // Whatever a name on this line would cover, from where to where.
        const blocks: [Spot, Spot][] = [];
        if (strict > 1) for (const other of levels.get(leg.at.line) ?? []) {
          const [from, to] = isBefore(other.from, other.to) ? [other.from, other.to] : [other.to, other.from];
          if (other.index !== index && Math.abs(other.at.off - leg.at.off) < half && isBefore(low, to) && isBefore(from, high)) blocks.push([from, to]);
        }
        if (strict) for (let line = low.line; line <= high.line; line++) {
          for (const { index: other, at, from, to } of uprights.get(line) ?? []) {
            if (other === index || !isBefore(low, at) || !isBefore(at, high)) continue;
            const [top, bottom] = isBefore(from, to) ? [from, to] : [to, from];
            if (isBefore(top, below) && isBefore(above, bottom)) blocks.push([at, at]);
          }
        }
        blocks.sort(([p], [q]) => p.line - q.line || p.off - q.off);
        const alone = !blocks.length && first === leg.from && last === leg.to;
        const tip = i === legs.length - 1 && end.at === leg.to ? leg.to : undefined;
        const consider = (u: Spot, v: Spot) => {
          if (least <= 0 || u.line === v.line) return;
          // The arrowhead takes 12, and next to a corner or a crossing a name needs a little more air.
          const need = label.width + ((alone || u === tip || v === tip ? 26 : 14) + (alone && !i ? 0 : 4)) * k + (i === start.leg && (u === first || v === first) ? label.lead : 0);
          const missing = need - distance(u, v);
          // A channel at the end of the stretch is only half in it.
          const whole = Math.ceil(v.line / 2) - 1;
          const [at, growth] = 2 * whole > u.line ? [whole, missing] : [v.line % 2 ? u.line / 2 : v.line / 2, 2 * missing];
          if (growth < least) { least = growth; widen = at; }
        };
        let free = low;
        for (const [from, to] of blocks) {
          if (isBefore(free, from)) consider(free, from);
          if (isBefore(free, to)) free = to;
        }
        if (isBefore(free, high)) consider(free, high);
      });
      if (widen >= 0) break;
    }
    if (widen >= 0 && least > 0) channel[widen] += least;
  }

  // ── Pixels: rows, then the headers that depend on their heights ──
  const named = new Array<number>(rowLines.length).fill(0);
  for (const [index, { segments: [run, ...more] }] of paths) {
    const label = flowLabels.get(index);
    if (!label || more.length || !run.vertical) continue;
    const gaps: number[] = [];
    for (let i = run.a; i <= run.b; i++) if (rowLines[i].type === 'gap') gaps.push(i);
    const busy = staggered.get(index);
    const both = busy === undefined ? undefined : busy === 'S' ? gaps[0] : gaps[gaps.length - 1];
    for (const i of gaps) named[i] = Math.max(named[i], (i === both ? 2 * label.height + 16 * k : label.height) + 24 * k);
  }
  const allPairs = poolLinks.filter(link => !isBox(link.from) && !isBox(link.to) && link.from !== link.to);
  const isFar = ({ from, to }: PoolLink) => between(from as BpmnPool, to as BpmnPool).size > 0;
  const poolPairs = allPairs.filter(link => !isFar(link));
  // From the inside out: the ones that go around the fewest pools run closest to them.
  const rank = (pool: PoolLink['from'] | PoolLink['to']) => bands.findIndex(entry => entry.pool === pool);
  const reach = ({ from, to }: PoolLink) => Math.abs(rank(from) - rank(to));
  const farPairs = allPairs.filter(isFar).sort((a, b) => reach(a) - reach(b));
  /** Their ends on one pool, from top to bottom, so that lines between the same two pools never cross. */
  const farEnds = new Map(parts.map(pool => {
    const ends = farPairs.filter(link => link.from === pool || link.to === pool);
    const isUp = (link: PoolLink) => rank(link.from === pool ? link.to : link.from) < rank(pool);
    return [pool, [...ends.filter(isUp), ...ends.filter(link => !isUp(link)).reverse()]];
  }));
  for (const link of poolPairs) {
    const label = flowLabels.get(link.index);
    const [upper, lower] = [link.from, link.to].map(pool => poolSpan(pool as BpmnPool)).sort((a, b) => a.from - b.from);
    if (label && rowLines[upper.to + 1] === rowLines[lower.from - 1]) named[upper.to + 1] = Math.max(named[upper.to + 1], label.height + 36 * k);
  }
  const lineY = new Array<number>(rowLines.length).fill(0);
  let y = 0;
  const bandBox = bands.map(() => ({ y: 0, height: 0 }));
  rowLines.forEach((line, i) => {
    const tracks = rowTracks.get(i);
    const tallest = Math.max(0, ...inner.filter(segment => !segment.vertical && segment.line === i).map(segment => flowLabels.get(segment.link)?.height ?? 0));
    const { from, to } = bandLines[line.band];
    if (line.type === 'gap') {
      const ends = i === 0 || i === rowLines.length - 1;
      // Where messages go around a pool through this gap, the names on upright lines need room above or below them.
      const passed = named[i] && tracks !== undefined && columnTracks.has(outer) ? tracks * k + 2 * named[i] : 0;
      const height = Math.max(ends ? 0 : 40 * k, named[i], passed, tracks === undefined ? 0 : tracks * k + Math.max(36 * k, tallest + 14 * k));
      lineY[i] = y + height / 2;
      y += height;
    } else if (line.type === 'channel') {
      if (i === from) bandBox[line.band].y = y;
      const border = i === from || i === to;
      const base = result.hasPools || id !== undefined ? 14 * k : 6 * k;
      const height = Math.max(border ? base : style.rowGap, tracks === undefined ? 0 : tracks * k + Math.max(32 * k, tallest && tallest + 14 * k)) + (rowPad.get(i) ?? 0);
      lineY[i] = y + height / 2;
      y += height;
      if (i === to) {
        // Tall enough that no word of a rotated name has to break, up to a limit.
        const { pool, lane } = bands[line.band];
        const name = Math.max(pool && !pool.implicit ? longestWord(pool.label, size, measure, true) : 0, lane ? longestWord(lane.label, small, measure) : 0);
        // And for the messages that end at its side.
        const beside = ((farEnds.get(pool!)?.length ?? 0) + 1) * PORT * k / bands.filter(entry => entry.pool === pool).length;
        const least = parts.length ? Math.max(76 * k, Math.min(220 * k, name + 14 * k), beside) : 0;
        const short = least - (y - bandBox[line.band].y);
        if (short > 0) {
          // Center a thin band's content.
          for (let j = from; j <= to; j++) lineY[j] += short / 2;
          y += short;
        }
        bandBox[line.band].height = y - bandBox[line.band].y;
      }
    } else {
      const row = rowLine.indexOf(i);
      const least = 18 * k;
      lineY[i] = y + Math.max(least, rowUp[row]);
      y += Math.max(least, rowUp[row]) + Math.max(least, rowDown[row]);
    }
  });
  const height = y;

  const headerFont = size;
  const vertical = (text: string, room: number, bold: boolean) => {
    const wrapped = wrapText(text, Math.max(40 * k, room - 12 * k), bold ? headerFont : small, measure, bold);
    return { ...wrapped, thickness: wrapped.lines.length * (bold ? headerFont : small) * LINE_HEIGHT };
  };
  const poolRows = parts.map(pool => {
    const own = bands.flatMap((entry, b) => (entry.pool === pool ? [b] : []));
    const top = bandBox[own[0]].y;
    const bottom = bandBox[own[own.length - 1]];
    const box = { y: top, height: bottom.y + bottom.height - top };
    const empty = own.every(b => !bands[b].members.length && !bands[b].lane);
    return { pool, own, ...box, empty, title: vertical(pool.label, box.height, true) };
  });
  const laneTitles = bands.map((entry, b) => (entry.lane ? vertical(entry.lane.label, bandBox[b].height, false) : undefined));
  const poolHeader = Math.max(0, ...poolRows.filter(row => !row.pool.implicit && !row.empty).map(row => row.title.thickness + 14 * k));
  const laneHeader = Math.max(0, ...laneTitles.map(title => (title ? title.thickness + 14 * k : 0)));

  // The room that names on upright lines need: around the line, or outside it when two run side by side.
  const upright = groupBy([...paths].flatMap(([index, { segments: [run, ...more] }]) => (run.vertical && !more.length ? [{ index, run }] : [])), ({ run }) => run.line);
  const signs = [...upright].flatMap(([line, all]) => all.flatMap(({ index, run }) => {
    const label = flowLabels.get(index);
    if (!label) return [];
    const beside = all.filter(other => other.index !== index && other.run.a < run.b && run.a < other.run.b).map(other => other.run.offset);
    const [half, full] = [label.width / 2 + 6 * k, label.width + 12 * k];
    if (beside.length) label.side = beside.every(offset => offset > run.offset) ? -1 : beside.every(offset => offset < run.offset) ? 1 : 0;
    const [left, right] = label.side ? (label.side < 0 ? [full, 0] : [0, full]) : [half, half];
    return [{ line, a: run.a, b: run.b, left: left - run.offset, right: right + run.offset }];
  }));

  let x = poolHeader + laneHeader;
  let far = 0;
  const lineX = new Array<number>(lineCount).fill(0);
  for (let c = 0; c <= columnCount; c++) {
    lineX[2 * c] = x + channel[c] / 2;
    x += channel[c];
    if (c < columnCount) {
      const least = 14 * k;
      const line = columnLine(c);
      const at = x + Math.max(least, colLeft[c]);
      lineX[line] = at;
      for (const sign of signs) {
        if (sign.line !== line) continue;
        lineX[line] = Math.max(lineX[line], sign.left);
        for (const other of signs) {
          if (other.line < line && other.a < sign.b && sign.a < other.b) lineX[line] = Math.max(lineX[line], lineX[other.line] + other.right + sign.left);
        }
      }
      x += lineX[line] - at + Math.max(least, colLeft[c]) + Math.max(least, colRight[c]);
      far = Math.max(far, ...signs.map(sign => (sign.line === line ? lineX[line] + sign.right : 0)));
    }
  }
  x = Math.max(x, far);
  // An empty pool still needs room for its name, and for messages beside it.
  const pairRoom = poolPairs.map(link => Math.max(44 * k, (flowLabels.get(link.index)?.width ?? 0) + 24 * k));
  const beside = pairRoom.reduce((sum, room) => sum + room, 0);
  // Beside elements, they get a margin of their own.
  let width = Math.max(cells.length ? x + beside : x, ...poolRows.map(row => (row.empty ? measure(row.pool.label, size, true) + 48 * k + 2 * beside : 0)));

  // Messages that come around other pools end next to each other, also where they go to two pools at one gap.
  // They stay clear of whatever else goes up or down there, and the pools are wide enough for all of them.
  const comers = groupBy(poolLinks.flatMap(({ index }) => {
    const segments = paths.get(index)?.segments ?? [];
    const last = segments[segments.length - 1];
    return last && !last.vertical && segments.some(segment => segment.vertical && segment.line === outer) ? [{ index, line: last.line }] : [];
  }), ({ line }) => line);
  const arrivals = new Map<number, number>();
  for (const [line, all] of comers) {
    const others = [...paths.values()].flatMap(({ segments }) => segments)
      .filter(segment => segment.vertical && segment.line !== outer && segment.a <= line && segment.b >= line)
      .map(segment => lineX[segment.line] + segment.offset);
    // Counted from the right end of the room for them, which moves when the pools get wider.
    for (let least = -Infinity; least < 14 * k;) {
      let px = width - beside - 14 * k;
      for (const { index } of all) {
        while (others.some(other => Math.abs(other - px) < 8 * k)) px -= PORT * k;
        arrivals.set(index, width - px);
        least = px;
        px -= PORT * k;
      }
      if (least < 14 * k) width += 14 * k - least;
    }
  }

  // Beside the pools: the messages that go around one, then those between two whole pools.
  const outerTracks = columnTracks.get(outer);
  const besidePools = width + (outerTracks === undefined ? 0 : (outerTracks + 28) * k);
  if (outerTracks !== undefined) lineX[outer] = (width + besidePools) / 2;
  const farRoom = farPairs.map(link => Math.max(28 * k, (flowLabels.get(link.index)?.width ?? 0) + 24 * k));

  // ── Frames ──
  for (const { pool, own, y: top, height: tall, empty, title } of poolRows) {
    const headerWidth = pool.implicit || empty ? 0 : poolHeader;
    const text: LabelBox | undefined = !title.lines.length || pool.implicit ? undefined : empty
      ? { lines: [pool.label], x: width / 2, y: top + tall / 2, width: measure(pool.label, size, true), height: size * LINE_HEIGHT, size, anchor: 'middle' }
      : { lines: title.lines, x: poolHeader / 2, y: top + tall / 2, width: title.width, height: title.thickness, size: headerFont, anchor: 'middle', vertical: true };
    if (id === undefined) result.pools.push({ id: pool.id, label: pool.label, x: 0, y: top, width, height: tall, headerWidth, text });
    for (const b of own) {
      const lane = bands[b].lane;
      if (!lane) continue;
      const lines = laneTitles[b]!;
      result.lanes.push({
        id: lane.id, label: lane.label, poolId: lane.poolId, parentId: lane.parentId, depth, x: headerWidth, y: bandBox[b].y, width: width - headerWidth, height: bandBox[b].height, headerWidth: laneHeader,
        text: lines.lines.length ? { lines: lines.lines, x: poolHeader + laneHeader / 2, y: bandBox[b].y + bandBox[b].height / 2, width: lines.width, height: lines.thickness, size: small, anchor: 'middle', vertical: true } : undefined,
      });
    }
  }

  // ── Elements ──
  const centers = new Map<Box, Point>();
  for (const box of cells) centers.set(box, { x: lineX[columnLine(box.col)], y: lineY[rowLine[box.row]] });
  const emit = (box: Box, center: Point) => {
    const textHeight = box.lines.length * (box.labelAt === 'inside' && box.shape !== 'note' ? size : small) * LINE_HEIGHT;
    let label: LabelBox | undefined;
    const base = { lines: box.lines, width: box.textWidth, height: textHeight, size: small };
    if (box.lines.length) {
      if (box.shape === 'frame') label = { ...base, size, x: box.titleAt === undefined ? center.x - box.w / 2 + 12 * k : center.x + box.titleAt, y: center.y - box.h / 2 + 9 * k + textHeight / 2, anchor: 'start' };
      else if (box.shape === 'note') label = { ...base, x: center.x - box.w / 2 + 10 * k, y: center.y, anchor: 'start' };
      else if (box.labelAt === 'inside') label = { ...base, size, x: center.x, y: center.y + box.nudge, anchor: 'middle' };
      else if (box.host) label = { ...base, x: center.x + box.w / 2 + 3 * k, y: center.y + 7 * k + textHeight / 2, anchor: 'start' };
      else {
        const gap = (box.shape === 'gateway' ? 3 : 5) * k;
        const above = box.labelAt !== 'below';
        label = {
          ...base, y: center.y + (above ? -1 : 1) * (box.h / 2 + gap + textHeight / 2),
          x: box.labelAt === 'aside' ? center.x + 8 * k : center.x, anchor: box.labelAt === 'aside' ? 'start' : 'middle',
        };
      }
    }
    result.nodes.push({ id: box.node.id, x: center.x, y: center.y, width: box.w, height: box.h, label, depth });
    if (box.inner) {
      const dx = center.x - box.inner.width / 2;
      const dy = center.y + box.h / 2 - 10 * k - box.foot - box.inner.height;
      merge(result, box.inner, dx, dy);
      for (const door of box.doors.values()) {
        door.path = [...door.path.map(point => ({ x: point.x + dx, y: point.y + dy })), { x: center.x + door.offset, y: center.y + (door.side === 'S' ? 1 : -1) * box.h / 2 }];
      }
    }
    for (const rider of box.riders) emit(rider, { x: center.x + rider.shift, y: center.y + box.h / 2 });
  };
  for (const box of cells) emit(box, centers.get(box)!);

  // ── Connectors ──
  const border = (box: Box, side: Side, offset: number, rider?: Box): Point => {
    const center = centers.get(box)!;
    // Distance from the center to the outline, at `along` from the middle of a side.
    const reach = (shape: Box, along: number, half: number) =>
      shape.shape === 'event' ? Math.sqrt(Math.max(0, half * half - along * along)) : shape.shape === 'gateway' ? half - Math.abs(along) : half;
    if (rider) return { x: center.x + offset, y: center.y + box.h / 2 + reach(rider, offset - rider.shift, rider.h / 2) };
    if (side === 'E' || side === 'W') return { x: center.x + (side === 'E' ? 1 : -1) * reach(box, offset, box.w / 2), y: center.y + offset };
    return { x: center.x + offset, y: center.y + (side === 'S' ? 1 : -1) * reach(box, offset, box.h / 2) };
  };
  const poolBorder = (pool: BpmnPool | Border, side: 'top' | 'bottom') => {
    if ('border' in pool) return pool.border === 'S' ? height : 0;
    const row = poolRows.find(candidate => candidate.pool === pool)!;
    return side === 'top' ? row.y : row.y + row.height;
  };
  const lengthOf = (points: Point[]) => points.reduce((sum, q, i) => (i ? sum + Math.abs(q.x - points[i - 1].x) + Math.abs(q.y - points[i - 1].y) : 0), 0);
  const connect = (link: Link | PoolLink) => {
    const path = paths.get(link.index);
    if (!path) return;
    const { segments, route, reversed } = path;
    const at = (segment: Segment) => (segment.vertical ? lineX : lineY)[segment.line] + segment.offset;
    const points: Point[] = [];
    const full = linkByIndex.get(link.index);
    const start = full?.from ?? boxAt(link.index);
    points.push(border(start.host ?? start, route.exit, segments[0].offset, full?.rider ?? (start.host ? start : undefined)));
    for (let i = 1; i < segments.length; i++) {
      const [p, q] = [segments[i - 1], segments[i]];
      points.push(p.vertical ? { x: at(p), y: at(q) } : { x: at(q), y: at(p) });
    }
    if (full) points.push(border(full.to, route.entry, segments[segments.length - 1].offset, full.into));
    else {
      const pool = ('shape' in link.from ? link.to : link.from) as BpmnPool | Border;
      const last = segments[segments.length - 1];
      const arrival = arrivals.get(link.index);
      const px = last.vertical ? at(last) : arrival === undefined ? lineX[route.points[route.points.length - 1].x] : width - arrival;
      if (!last.vertical) points.push({ x: px, y: at(last) });
      points.push({ x: px, y: poolBorder(pool, route.entry === 'S' ? 'top' : 'bottom') });
    }
    // From the element inside a sub-process to its border, and on.
    const inside = (box: Box | undefined) => box?.doors.get(link.index)?.path ?? [];
    const whole = [...inside(start), ...points, ...[...inside(full?.to)].reverse()];
    if ('border' in link.to) {
      result.exits.set(link.index, { side: link.to.border, path: tidy(whole) });
      return;
    }
    if (reversed) whole.reverse();
    const edge: BpmnLayoutEdge = { id: link.flow.id, from: link.flow.source, to: link.flow.target, points: tidy(whole), depth };
    const part = full && ownParts.get(link.index);
    if (part) {
      const legs = ways.get(link.index)!;
      const upTo = ({ leg, at }: Mark) => lengthOf([...points.slice(0, leg + 1), legs[leg].vertical ? { x: points[leg].x, y: lineY[at.line] + at.off } : { x: lineX[at.line] + at.off, y: points[leg].y }]);
      if (part.start.at !== legs[0].from) edge.sharedStart = upTo(part.start);
      if (part.end.at !== legs[legs.length - 1].to) edge.sharedEnd = lengthOf(points) - upTo(part.end);
    }
    result.edges.push(edge);
  };
  for (const link of links) connect(link);
  for (const link of poolLinks) if (isBox(link.from) !== isBox(link.to)) connect(link);
  // Messages between whole pools run down the right side, clear of the names.
  let pairX = width;
  poolPairs.forEach((link, i) => {
    const [from, to] = [link.from as BpmnPool, link.to as BpmnPool];
    const down = poolBorder(from, 'top') < poolBorder(to, 'top');
    const px = pairX - pairRoom[i] / 2;
    pairX -= pairRoom[i];
    result.edges.push({
      id: link.flow.id, from: link.flow.source, to: link.flow.target, depth,
      points: [{ x: px, y: poolBorder(from, down ? 'bottom' : 'top') }, { x: px, y: poolBorder(to, down ? 'top' : 'bottom') }],
    });
  });

  // With another pool between them, they leave and enter at the right side.
  let farX = besidePools;
  farPairs.forEach((link, i) => {
    const px = farX + farRoom[i] / 2;
    farX += farRoom[i];
    const at = (pool: BpmnPool) => {
      const [top, ends] = [poolBorder(pool, 'top'), farEnds.get(pool)!];
      return top + ((poolBorder(pool, 'bottom') - top) * (ends.indexOf(link) + 1)) / (ends.length + 1);
    };
    const [start, end] = [at(link.from as BpmnPool), at(link.to as BpmnPool)];
    result.edges.push({
      id: link.flow.id, from: link.flow.source, to: link.flow.target, depth,
      points: [{ x: width, y: start }, { x: px, y: start }, { x: px, y: end }, { x: width, y: end }],
    });
  });

  for (const { group, members } of groups) {
    const pad = 12 * k;
    const lefts = members.map(box => centers.get(box)!.x - box.left);
    const rights = members.map(box => centers.get(box)!.x + box.right);
    const tops = members.map(box => centers.get(box)!.y - box.up);
    const bottoms = members.map(box => centers.get(box)!.y + box.down);
    const title = wrapText(group.label, 220 * k, small, measure);
    const titleHeight = title.lines.length * small * LINE_HEIGHT;
    const gx = Math.min(...lefts) - pad;
    const gy = Math.min(...tops) - pad - (titleHeight ? titleHeight : 0);
    result.groups.push({
      id: group.id, label: group.label, x: gx, y: gy, depth,
      width: Math.max(...rights) + pad - gx, height: Math.max(...bottoms) + pad - gy,
      text: titleHeight ? { lines: title.lines, x: gx + 10 * k, y: gy + 5 * k + titleHeight / 2, width: title.width, height: titleHeight, size: small, anchor: 'start' } : undefined,
    });
  }

  result.width = farX;
  result.height = height;
  placeFlowLabels(result, depth, flowLabels, [...links, ...poolLinks], style);
  // Keep the order of declaration, whatever order things were placed in.
  const order = new Map(db.getNodes().map((node, i) => [node.id, i]));
  result.nodes.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  const flowOrder = new Map(db.getFlows().map((flow, i) => [flow.id, i]));
  result.edges.sort((a, b) => flowOrder.get(a.id)! - flowOrder.get(b.id)!);
  return result;
}

/** A place on one axis of the grid: a line, and a distance from it. */
interface Spot { line: number; off: number }
const isBefore = (a: Spot, b: Spot) => a.line < b.line || (a.line === b.line && a.off < b.off - 0.5);

/** One straight piece of a path, in the direction of the path. `at` is its own line, `from` and `to` lie along it. */
interface Leg { vertical: boolean; at: Spot; from: Spot; to: Spot }
/** A place on a path. */
interface Mark { leg: number; at: Spot }

function legsOf({ segments, route }: Path, exitHalf: number, entryHalf: number): Leg[] {
  const end = (segment: Segment, point: GridPoint, side: Side, half: number): Spot =>
    ({ line: segment.vertical ? point.y : point.x, off: side === 'E' ? half : side === 'W' ? -half : 0 });
  return segments.map((segment, i) => {
    const [before, after] = [segments[i - 1], segments[i + 1]];
    return {
      vertical: segment.vertical,
      at: { line: segment.line, off: segment.offset },
      from: before ? { line: before.line, off: before.offset } : end(segment, route.points[0], route.exit, exitHalf),
      to: after ? { line: after.line, off: after.offset } : end(segment, route.points[route.points.length - 1], route.entry, entryHalf),
    };
  });
}

/** Puts paths from one point in an order in which each stands next to the one it shares the most with. */
function comparePaths(a: readonly Leg[], b: readonly Leg[]): number {
  for (let i = 0; i < a.length && i < b.length; i++) {
    const [p, q] = [a[i], b[i]];
    const forward = isBefore(p.from, p.to);
    const order = Number(p.vertical) - Number(q.vertical) || p.at.line - q.at.line || p.at.off - q.at.off
      || Number(forward) - Number(isBefore(q.from, q.to)) || (forward ? 1 : -1) * (p.to.line - q.to.line || p.to.off - q.to.off);
    if (order) return order;
  }
  return a.length - b.length;
}

/** Where path `a` stops being one line with `b`, which starts at the same point. */
function parting(a: readonly Leg[], b: readonly Leg[]): Mark {
  const last = a.length - 1;
  for (let i = 0; i <= last; i++) {
    const [p, q] = [a[i], b[i]];
    const forward = isBefore(p.from, p.to);
    if (!q || p.vertical !== q.vertical || isBefore(p.at, q.at) || isBefore(q.at, p.at) || forward !== isBefore(q.from, q.to)) return { leg: i, at: p.from };
    if (forward ? isBefore(q.to, p.to) : isBefore(p.to, q.to)) return { leg: i, at: q.to };
    if (isBefore(p.to, q.to) || isBefore(q.to, p.to)) return i < last ? { leg: i + 1, at: a[i + 1].from } : { leg: i, at: p.to };
  }
  return { leg: last, at: a[last].to };
}

const wholePath = (legs: Leg[]) => ({ start: { leg: 0, at: legs[0].from }, end: { leg: legs.length - 1, at: legs[legs.length - 1].to } });

/**
 * The part of each connector that is only its own: after it leaves the others that start
 * at the same point, as below a gateway, and before it joins others that end at the same point.
 */
function findOwnParts(links: Link[], paths: Map<number, Path>, ways: Map<number, Leg[]>): Map<number, { start: Mark; end: Mark }> {
  const parts = new Map([...ways].map(([index, legs]) => [index, wholePath(legs)]));
  const drawn = links.filter(link => paths.has(link.index));
  const beyond = (legs: Leg[], a: Mark, b: Mark) => a.leg > b.leg
    || (a.leg === b.leg && (isBefore(legs[a.leg].from, legs[a.leg].to) ? isBefore(b.at, a.at) : isBefore(a.at, b.at)));
  for (const back of [false, true]) {
    const point = ({ index, from, rider, to, into }: Link) => {
      const { segments, route } = paths.get(index)!;
      return back ? `${(into ?? to).node.id} ${route.entry} ${segments[segments.length - 1].offset.toFixed(1)}` : `${(rider ?? from).node.id} ${route.exit} ${segments[0].offset.toFixed(1)}`;
    };
    for (const group of groupBy(drawn, point).values()) {
      if (group.length < 2) continue;
      const all = group.map(({ index }) => {
        const legs = ways.get(index)!;
        return { index, legs: back ? legs.map(leg => ({ ...leg, from: leg.to, to: leg.from })).reverse() : legs };
      }).sort((a, b) => comparePaths(a.legs, b.legs));
      all.forEach(({ index, legs }, i) => {
        const marks = [all[i - 1], all[i + 1]].flatMap(other => (other ? [parting(legs, other.legs)] : []));
        const mark = marks.length > 1 && beyond(legs, marks[1], marks[0]) ? marks[1] : marks[0];
        if (back) parts.get(index)!.end = { leg: legs.length - 1 - mark.leg, at: mark.at };
        else parts.get(index)!.start = mark;
      });
    }
  }
  // Without a part of its own, a connector has to share all of it.
  for (const [index, { start, end }] of parts) if (!beyond(ways.get(index)!, end, start)) parts.set(index, wholePath(ways.get(index)!));
  return parts;
}

function segmentsOf(points: GridPoint[], link: number, open: boolean): Segment[] {
  const segments: Segment[] = [];
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1];
    const q = points[i];
    const vertical = p.x === q.x;
    const [from, to] = vertical ? [p.y, q.y] : [p.x, q.x];
    const turn = (corner: GridPoint, far: GridPoint | undefined) => (far ? Math.sign(vertical ? far.x - corner.x : far.y - corner.y) : 0);
    const atFrom = turn(p, points[i - 2]);
    const atTo = turn(q, points[i + 1]);
    segments.push({
      link, vertical, line: vertical ? p.x : p.y, a: Math.min(from, to), b: Math.max(from, to),
      turnA: from < to ? atFrom : atTo, turnB: from < to ? atTo : atFrom, track: 0, offset: 0, port: false,
    });
  }
  // A path to a pool can be a single step into its border.
  if (!segments.length && open) segments.push({ link, vertical: true, line: points[0].x, a: points[0].y, b: points[0].y, turnA: 0, turnB: 0, track: 0, offset: 0, port: true });
  return segments;
}

/** Removes repeated and in-line points, and snaps jogs too small to see. */
function tidy(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - point.x) < 0.01 && Math.abs(last.y - point.y) < 0.01) continue;
    out.push(point);
  }
  return out.filter((point, i) => {
    const a = out[i - 1];
    const b = out[i + 1];
    if (!a || !b) return true;
    return !((Math.abs(a.x - point.x) < 0.01 && Math.abs(b.x - point.x) < 0.01) || (Math.abs(a.y - point.y) < 0.01 && Math.abs(b.y - point.y) < 0.01));
  });
}

function shiftLabel(label: LabelBox | undefined, dx: number, dy: number): LabelBox | undefined {
  return label && { ...label, x: label.x + dx, y: label.y + dy };
}

function merge(into: BpmnLayout, inner: BpmnLayout, dx: number, dy: number) {
  for (const node of inner.nodes) into.nodes.push({ ...node, x: node.x + dx, y: node.y + dy, label: shiftLabel(node.label, dx, dy) });
  for (const edge of inner.edges) into.edges.push({ ...edge, points: edge.points.map(p => ({ x: p.x + dx, y: p.y + dy })), label: shiftLabel(edge.label, dx, dy) });
  for (const lane of inner.lanes) into.lanes.push({ ...lane, x: lane.x + dx, y: lane.y + dy, text: shiftLabel(lane.text, dx, dy) });
  for (const group of inner.groups) into.groups.push({ ...group, x: group.x + dx, y: group.y + dy, text: shiftLabel(group.text, dx, dy) });
}

// ── Flow labels ───────────────────────────────────────────────────────────────

interface Rect { x1: number; y1: number; x2: number; y2: number }
const meets = (a: Rect, b: Rect) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
const area = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
export function labelRect(label: LabelBox): Rect {
  const [w, h] = label.vertical ? [label.height, label.width] : [label.width, label.height];
  const x1 = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - w : label.x - w / 2;
  return { x1, y1: label.y - h / 2, x2: x1 + w, y2: label.y + h / 2 };
}

/** Finds what lies around a place without looking at everything. */
class Field<T extends Rect> {
  private readonly cells = new Map<number, T[]>();
  constructor(private readonly size: number) {}

  private each(rect: Rect, visit: (key: number, x: number, y: number) => void) {
    const at = (value: number) => Math.floor(value / this.size);
    for (let x = at(rect.x1); x <= at(rect.x2); x++) for (let y = at(rect.y1); y <= at(rect.y2); y++) visit(x * 0x100000 + y, x, y);
  }

  add(item: T) {
    this.each(item, key => {
      const cell = this.cells.get(key);
      if (cell) cell.push(item);
      else this.cells.set(key, [item]);
    });
  }

  near(rect: Rect): T[] {
    const found: T[] = [];
    const first = (value: number, from: number) => Math.floor(Math.max(value, from) / this.size);
    // An item that lies in several cells counts in the first one that both share.
    this.each(rect, (key, x, y) => {
      for (const item of this.cells.get(key) ?? []) if (meets(rect, item) && x === first(item.x1, rect.x1) && y === first(item.y1, rect.y1)) found.push(item);
    });
    return found;
  }
}

/** Puts each flow label on its connector where it covers the least. */
function placeFlowLabels(layout: BpmnLayout, depth: number, labels: Map<number, FlowLabel>, links: { flow: BpmnFlow; index: number }[], style: Style) {
  const { k, small } = style;
  const taken = new Field<Rect>(256 * k);
  for (const node of layout.nodes) {
    const pad = 3 * k;
    taken.add({ x1: node.x - node.width / 2 - pad, y1: node.y - node.height / 2 - pad, x2: node.x + node.width / 2 + pad, y2: node.y + node.height / 2 + pad });
    if (node.label) taken.add(labelRect(node.label));
  }
  for (const frame of [...layout.pools, ...layout.lanes]) if (frame.text) taken.add(labelRect(frame.text));
  for (const { points, depth: level } of layout.edges) {
    if (level !== depth) continue;
    const [p, q] = points.slice(-2);
    const [dx, dy] = [Math.sign(q.x - p.x), Math.sign(q.y - p.y)];
    taken.add({ x1: q.x - 11 * k * Math.max(dx, 0) - 5 * k * Math.abs(dy), x2: q.x + 11 * k * Math.max(-dx, 0) + 5 * k * Math.abs(dy), y1: q.y - 11 * k * Math.max(dy, 0) - 5 * k * Math.abs(dx), y2: q.y + 11 * k * Math.max(-dy, 0) + 5 * k * Math.abs(dx) });
  }
  const edgeOf = new Map(layout.edges.map(edge => [edge.id, edge]));
  const runs = new Field<Rect & { edge: BpmnLayoutEdge }>(256 * k);
  for (const edge of layout.edges) for (let i = 1; i < edge.points.length; i++) {
    const [p, q] = [edge.points[i - 1], edge.points[i]];
    runs.add({ edge, x1: Math.min(p.x, q.x) - 1, y1: Math.min(p.y, q.y) - 1, x2: Math.max(p.x, q.x) + 1, y2: Math.max(p.y, q.y) + 1 });
  }
  const borders: Rect[] = [...layout.pools, ...layout.lanes].flatMap(frame =>
    [frame.y, frame.y + frame.height].map(at => ({ x1: frame.x, y1: at - 1, x2: frame.x + frame.width, y2: at + 1 })));
  for (const { flow, index } of links) {
    const label = labels.get(index);
    const edge = edgeOf.get(flow.id);
    if (!label || !edge || edge.depth !== depth) continue;
    const w = label.width + 8 * k;
    const h = label.height + 4 * k;
    let best: { x: number; y: number } | undefined;
    let least = Infinity;
    let walked = 0;
    const total = edge.points.reduce((sum, q, i, all) => (i ? sum + Math.abs(q.x - all[i - 1].x) + Math.abs(q.y - all[i - 1].y) : 0), 0);
    for (let i = 1; i < edge.points.length; i++) {
      const p = edge.points[i - 1];
      const q = edge.points[i];
      const length = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      const horizontal = p.y === q.y;
      const along = horizontal ? w : h;
      // The arrowhead needs the last few pixels and the start mark the first. On a trunk, the mark and the name belong after it.
      const last = i === edge.points.length - 1;
      const start = (edge.sharedStart ?? 0) + label.lead - walked;
      const end = Math.min(length - (last ? 12 * k : 0), total - (edge.sharedEnd ?? 0) - walked);
      const around = { x1: Math.min(p.x, q.x) - w - 3 * k, y1: Math.min(p.y, q.y) - h, x2: Math.max(p.x, q.x) + w + 3 * k, y2: Math.max(p.y, q.y) + h };
      const near = taken.near(around);
      const others = runs.near(around).filter(run => run.edge !== edge);
      const lead = i === 1 && !edge.sharedStart ? label.lead : 0;
      const usable = length - lead - (last ? 12 * k : 0);
      const spots = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82].map(t => lead + usable * t);
      // The middle of each stretch that is only its own and clear of other connectors.
      if (horizontal) {
        const blocks = others.filter(run => run.y1 < p.y + h / 2 && run.y2 > p.y - h / 2)
          .map(run => (q.x > p.x ? [run.x1 - p.x, run.x2 - p.x] : [p.x - run.x2, p.x - run.x1])).sort(([a], [b]) => a - b);
        const own = Math.max(0, start);
        if (end - own > along) spots.push((own + end) / 2);
        const clear: number[] = [];
        let free = own;
        for (const [from, to] of [...blocks, [end, end]]) {
          if (Math.min(from, end) - free > along) clear.push((Math.min(from, end) + free) / 2);
          free = Math.max(free, to);
        }
        // Enough to choose from. A long line can have hundreds.
        const middle = (own + end) / 2;
        spots.push(...clear.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle)).slice(0, 12));
      }
      // An upright line also has room beside it.
      for (const aside of horizontal ? [0] : [0, -1, 1]) for (const d of spots) {
        const x = horizontal ? p.x + Math.sign(q.x - p.x) * d : p.x + aside * (w / 2 + 3 * k);
        const y = horizontal ? p.y : p.y + Math.sign(q.y - p.y) * d;
        const rect = { x1: x - w / 2, y1: y - h / 2, x2: x + w / 2, y2: y + h / 2 };
        let cost = (walked + d) * 0.02 + Math.abs((d - lead) / (usable || 1) - 0.5) * 4 + (horizontal ? 0 : 6) + (label.side === undefined ? (aside ? 5 : 0) : aside === label.side ? 0 : 30);
        if (aside ? h > length : along + 5 * k > usable) cost += 40;
        else if (!aside && (d - lead < along / 2 + 2 * k || lead + usable - d < along / 2 + 2 * k)) cost += 20;
        for (const other of near) cost += area(rect, other) * 0.6;
        // Hiding a piece of another connector is worse than sitting off center.
        for (const run of others) if (meets(rect, run)) cost += 25;
        for (const line of borders) if (meets(rect, line)) cost += 8;
        // Between two pools, a name can only belong to the message.
        if (!horizontal && layout.pools.some(pool => y > pool.y && y < pool.y + pool.height)) cost += 4;
        // Where connectors run in one line, nobody can tell whose name it is.
        if ((edge.sharedStart && d - along / 2 < start) || (edge.sharedEnd && d + along / 2 > end + 1)) cost += 34;
        if (rect.x1 < 0 || rect.y1 < 0 || rect.x2 > layout.width || rect.y2 > layout.height) cost += 200;
        if (cost < least) { least = cost; best = { x, y }; }
      }
      walked += length;
    }
    if (!best) continue;
    edge.label = { lines: label.lines, x: best.x, y: best.y, width: label.width, height: label.height, size: small, anchor: 'middle' };
    taken.add({ x1: best.x - w / 2, y1: best.y - h / 2, x2: best.x + w / 2, y2: best.y + h / 2 });
  }
}
