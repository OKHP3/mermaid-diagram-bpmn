/**
 * What must hold for the drawing of any BPMN diagram, as checks on plain geometry.
 *
 * This file imports nothing, so it can be copied into another repository. MIT, see LICENSE.
 *
 * The rules from `overlap` to `message-through-pool` are the invariants that mermaid-js/mermaid#9252
 * adds to `validateLayout`. The others are ones this project found worth having beside them.
 * Lines may run in any direction, and a curve can be given as the points along it.
 */

export type Side = 'top' | 'right' | 'bottom' | 'left';
export interface Point { x: number; y: number }

export interface DrawnNode {
  id: string;
  /** Center. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** `box` when left out. */
  shape?: 'box' | 'circle' | 'diamond';
  /** The innermost pool or lane around it. */
  parent?: string;
  /** Pinned to another node: on its border with a gap of 0, and beside it otherwise. */
  attach?: { host: string; side: Side; gap?: number };
}

export interface DrawnGroup {
  id: string;
  role: 'pool' | 'lane';
  /** The pool around a lane. */
  parent?: string;
  /** Upper left corner. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DrawnEdge {
  id: string;
  /** A node or a pool. */
  from: string;
  to: string;
  kind: 'flow' | 'message' | 'association';
  points: Point[];
}

export interface Drawing { nodes: DrawnNode[]; groups: DrawnGroup[]; edges: DrawnEdge[] }

export const RULES = [
  'finite', 'missing',
  'overlap', 'attach', 'attach-lane', 'lane-in-pool', 'pools-overlap', 'edge-through-node', 'message-through-pool',
  'lanes-overlap', 'node-in-group', 'edge-end', 'shared-line',
] as const;
export type Rule = (typeof RULES)[number];
export interface Finding { rule: Rule; message: string }

export interface CheckOptions {
  /** Ids that the drawing has to have. */
  expected?: { nodes?: Iterable<string>; groups?: Iterable<string>; edges?: Iterable<string> };
  /** Rules that this layout does not promise. */
  skip?: readonly Rule[];
  /** How far something may be off, in pixels. */
  slack?: number;
}

interface Rect { x1: number; y1: number; x2: number; y2: number }
const nodeRect = (n: DrawnNode): Rect => ({ x1: n.x - n.width / 2, y1: n.y - n.height / 2, x2: n.x + n.width / 2, y2: n.y + n.height / 2 });
const groupRect = (g: DrawnGroup): Rect => ({ x1: g.x, y1: g.y, x2: g.x + g.width, y2: g.y + g.height });
const overlaps = (a: Rect, b: Rect, slack: number) => a.x1 < b.x2 - slack && b.x1 < a.x2 - slack && a.y1 < b.y2 - slack && b.y1 < a.y2 - slack;
const contains = (a: Rect, b: Rect, slack: number) => b.x1 >= a.x1 - slack && b.y1 >= a.y1 - slack && b.x2 <= a.x2 + slack && b.y2 <= a.y2 + slack;
const corners = (r: Rect): Point[] => [{ x: r.x1, y: r.y1 }, { x: r.x2, y: r.y1 }, { x: r.x2, y: r.y2 }, { x: r.x1, y: r.y2 }];
const shrink = (r: Rect, by: number): Rect => ({ x1: r.x1 + by, y1: r.y1 + by, x2: r.x2 - by, y2: r.y2 - by });

/** The distance from a point to a line between two others. */
function distance(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Whether a line enters a convex shape, given by its corners in clockwise order on the screen. */
function enters(a: Point, b: Point, shape: Point[]): boolean {
  let [from, to] = [0, 1];
  for (let i = 0; i < shape.length; i++) {
    const [p, q] = [shape[i], shape[(i + 1) % shape.length]];
    const inside = (r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const [start, end] = [inside(a), inside(b)];
    if (start <= 0 && end <= 0) return false;
    if (start < 0) from = Math.max(from, start / (start - end));
    else if (end < 0) to = Math.min(to, start / (start - end));
  }
  return from < to;
}

const diamond = (n: DrawnNode, by = 0): Point[] => {
  const [w, h] = [n.width / 2 - by, n.height / 2 - by];
  return [{ x: n.x, y: n.y - h }, { x: n.x + w, y: n.y }, { x: n.x, y: n.y + h }, { x: n.x - w, y: n.y }];
};

function runsThrough(a: Point, b: Point, n: DrawnNode, slack: number): boolean {
  if (n.shape === 'circle') return distance(n, a, b) < n.width / 2 - slack;
  return enters(a, b, n.shape === 'diamond' ? diamond(n, slack * Math.SQRT2) : corners(shrink(nodeRect(n), slack)));
}

/** How far a point is from an outline. */
function offOutline(p: Point, outline: Point[]): number {
  return Math.min(...outline.map((q, i) => distance(p, q, outline[(i + 1) % outline.length])));
}

/** Everything that is wrong with a drawing, or nothing. */
export function checkDrawing({ nodes, groups, edges }: Drawing, { expected = {}, skip = [], slack = 1 }: CheckOptions = {}): Finding[] {
  const findings: Finding[] = [];
  const add = (rule: Rule, message: string) => { if (!skip.includes(rule)) findings.push({ rule, message }); };

  const bad = [...nodes, ...groups].filter(item => ![item.x, item.y, item.width, item.height].every(Number.isFinite)).map(item => item.id);
  bad.push(...edges.filter(edge => edge.points.length < 2 || !edge.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))).map(edge => edge.id));
  for (const id of bad) add('finite', `${id} has a coordinate that is not a number, or no line`);
  // Nothing below means anything without coordinates.
  if (bad.length) return findings;

  for (const [ids, drawn] of [[expected.nodes, nodes], [expected.groups, groups], [expected.edges, edges]] as const) {
    const found = new Set(drawn.map(item => item.id));
    for (const id of ids ?? []) if (!found.has(id)) add('missing', `${id} is not drawn`);
  }

  const node = new Map(nodes.map(n => [n.id, n]));
  const group = new Map(groups.map(g => [g.id, g]));
  const poolOf = (id: string): string | undefined => {
    let at = group.get(id) ?? group.get(node.get(id)?.parent ?? '');
    while (at && at.role !== 'pool') at = group.get(at.parent ?? '');
    return at?.id;
  };

  // ── Nodes ──
  const onBorder = (a: DrawnNode, b: DrawnNode) => a.attach?.host === b.id && !a.attach.gap;
  nodes.forEach((a, i) => {
    for (const b of nodes.slice(i + 1)) {
      if (!onBorder(a, b) && !onBorder(b, a) && overlaps(nodeRect(a), nodeRect(b), slack)) add('overlap', `${a.id} overlaps ${b.id}`);
    }
  });
  for (const n of nodes) {
    if (n.attach) {
      const { side, gap = 0 } = n.attach;
      const host = node.get(n.attach.host);
      if (!host) { add('attach', `${n.id} is attached to ${n.attach.host}, which is not drawn`); continue; }
      const r = nodeRect(host);
      const upright = side === 'left' || side === 'right';
      const line = { top: r.y1, right: r.x2, bottom: r.y2, left: r.x1 }[side];
      const out = side === 'top' || side === 'left' ? -1 : 1;
      const half = (upright ? n.width : n.height) / 2;
      // Centered on the border, or clear of it by the gap.
      const off = Math.abs((upright ? n.x : n.y) - line - (gap ? out * (gap + half) : 0));
      const beside = upright ? n.y < r.y1 - slack || n.y > r.y2 + slack : n.x < r.x1 - slack || n.x > r.x2 + slack;
      if (off > slack || (!gap && beside)) add('attach', `${n.id} is not at the ${side} of ${host.id}`);
      if (n.parent !== host.parent) add('attach-lane', `${n.id} is in another lane than ${host.id}`);
    } else {
      const around = group.get(n.parent ?? '');
      if (around && !contains(groupRect(around), nodeRect(n), slack)) add('node-in-group', `${n.id} leaves ${around.id}`);
    }
  }

  // ── Pools and lanes ──
  groups.forEach((a, i) => {
    const pool = group.get(a.parent ?? '');
    if (a.role === 'lane' && pool && !contains(groupRect(pool), groupRect(a), slack)) add('lane-in-pool', `lane ${a.id} leaves pool ${pool.id}`);
    for (const b of groups.slice(i + 1)) {
      if (a.role === b.role && overlaps(groupRect(a), groupRect(b), slack)) add(a.role === 'pool' ? 'pools-overlap' : 'lanes-overlap', `${a.id} overlaps ${b.id}`);
    }
  });

  // ── Edges ──
  const lines = edges.flatMap(edge => edge.points.slice(1).map((b, i) => ({ edge, a: edge.points[i], b })));
  for (const edge of edges) {
    for (const [id, p] of [[edge.from, edge.points[0]], [edge.to, edge.points[edge.points.length - 1]]] as const) {
      const [n, g] = [node.get(id), group.get(id)];
      const off = n ? (n.shape === 'circle' ? Math.abs(Math.hypot(p.x - n.x, p.y - n.y) - n.width / 2) : offOutline(p, n.shape === 'diamond' ? diamond(n) : corners(nodeRect(n))))
        : g ? offOutline(p, corners(groupRect(g))) : Infinity;
      if (off > slack) add('edge-end', `${edge.id} does not meet the outline of ${id}`);
    }
  }
  const through = new Set<string>();
  for (const { edge, a, b } of lines) {
    if (edge.kind !== 'association') for (const n of nodes) {
      if (n.id !== edge.from && n.id !== edge.to && runsThrough(a, b, n, slack)) through.add(`${edge.id} runs through ${n.id}`);
    }
  }
  for (const message of through) add('edge-through-node', message);
  const across = new Set<string>();
  for (const { edge, a, b } of lines) {
    if (edge.kind === 'message') for (const g of groups) {
      if (g.role === 'pool' && g.id !== poolOf(edge.from) && g.id !== poolOf(edge.to) && enters(a, b, corners(shrink(groupRect(g), slack)))) across.add(`${edge.id} crosses pool ${g.id}`);
    }
  }
  for (const message of across) add('message-through-pool', message);

  // Edges of one kind may run together where they leave or reach the same end. Others may not.
  const shared = new Set<string>();
  lines.forEach((one, i) => {
    const [dx, dy] = [one.b.x - one.a.x, one.b.y - one.a.y];
    const length = Math.hypot(dx, dy);
    if (length < 3) return;
    const along = (p: Point) => ((p.x - one.a.x) * dx + (p.y - one.a.y) * dy) / length;
    const beside = (p: Point) => Math.abs((p.x - one.a.x) * dy - (p.y - one.a.y) * dx) / length;
    for (const two of lines.slice(i + 1)) {
      if (one.edge === two.edge || beside(two.a) > 1.5 || beside(two.b) > 1.5) continue;
      if (one.edge.kind === two.edge.kind && (one.edge.from === two.edge.from || one.edge.to === two.edge.to)) continue;
      const [s, t] = [along(two.a), along(two.b)];
      if (Math.min(length, Math.max(s, t)) - Math.max(0, Math.min(s, t)) >= 3) shared.add(`${one.edge.id} and ${two.edge.id} share a line`);
    }
  });
  for (const message of shared) add('shared-line', message);
  return findings;
}
