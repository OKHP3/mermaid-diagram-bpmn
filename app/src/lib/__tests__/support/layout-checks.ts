/**
 * What must hold for the drawing of any diagram.
 *
 * `defects` are never acceptable: something missing, cut off, hidden, or drawn
 * where it says something else. `flaws` are untidy but readable, and dense random
 * diagrams have a few. The tests allow none in the shipped examples.
 */

import { edgeMarkers } from '../../bpmn-db';
import type { BpmnDb, BpmnNode } from '../../bpmn-db';
import { labelRect } from '../../bpmn-layout';
import type { BpmnLayout, BpmnLayoutEdge, BpmnLayoutNode, Point } from '../../bpmn-layout';
import { BASE_FONT_SIZE, EDGE_MARKER, EDGE_MARKER_GAP } from '../../bpmn-shapes';

interface Rect { x1: number; y1: number; x2: number; y2: number }
const overlap = (a: Rect, b: Rect, slack: number) =>
  a.x1 < b.x2 - slack && b.x1 < a.x2 - slack && a.y1 < b.y2 - slack && b.y1 < a.y2 - slack;
const shrink = (r: Rect, by: number): Rect => ({ x1: r.x1 + by, y1: r.y1 + by, x2: r.x2 - by, y2: r.y2 - by });
const boxOf = (n: BpmnLayoutNode): Rect => ({ x1: n.x - n.width / 2, y1: n.y - n.height / 2, x2: n.x + n.width / 2, y2: n.y + n.height / 2 });
const runOf = (p: Point, q: Point): Rect => ({ x1: Math.min(p.x, q.x), y1: Math.min(p.y, q.y), x2: Math.max(p.x, q.x), y2: Math.max(p.y, q.y) });
/** Without spaces and written line breaks, which wrapping may move or take. */
const words = (text: string) => text.replace(/\\n|<br\s*\/?>|\s+/gi, '');

export function inspect(db: BpmnDb, layout: BpmnLayout, fontSize = BASE_FONT_SIZE): { defects: string[]; flaws: string[] } {
  const defects: string[] = [];
  const flaws: string[] = [];
  const nodes = db.getNodes();
  const byId = new Map(nodes.map(node => [node.id, node]));
  const canvas: Rect = { x1: -9, y1: -9, x2: layout.width + 9, y2: layout.height + 9 };
  const outside = (r: Rect) => r.x1 < canvas.x1 || r.y1 < canvas.y1 || r.x2 > canvas.x2 || r.y2 > canvas.y2;
  /** The element, what it sits on, and every sub-process around it. */
  const lineage = (id: string) => {
    const found = new Set<string>();
    for (let node = byId.get(id); node; node = node.parentId === undefined ? undefined : byId.get(node.parentId)) {
      found.add(node.id);
      if (node.attachedTo !== undefined) found.add(node.attachedTo);
    }
    return found;
  };

  if (/null|NaN|Infinity/.test(JSON.stringify([layout.nodes, layout.edges, layout.pools, layout.lanes, layout.groups, layout.width, layout.height]))) {
    defects.push('a coordinate is not a number');
  }

  // ── Nothing is missing ──
  const drawn = new Set(layout.nodes.map(node => node.id));
  for (const node of nodes) if (!drawn.has(node.id)) defects.push(`element ${node.id} is not drawn`);
  const ends = new Set([...byId.keys(), ...db.getPools().map(pool => pool.id)]);
  const edges = new Map(layout.edges.map(edge => [edge.id, edge]));
  const poolOf = (id: string) => (byId.has(id) ? byId.get(id)!.poolId : id);
  for (const flow of db.getFlows()) {
    if (!ends.has(flow.source) || !ends.has(flow.target)) continue;
    const edge = edges.get(flow.id);
    // A message from a pool to its own element has no border to cross. The validator reports it.
    const own = flow.kind === 'message' && poolOf(flow.source) === poolOf(flow.target);
    if (!edge) { if (!own) defects.push(`flow ${flow.source} to ${flow.target} is not drawn`); continue; }
    if (flow.label && words(edge.label?.lines.join('') ?? '') !== words(flow.label)) defects.push(`label of flow ${flow.source} to ${flow.target} is missing or cut`);
  }
  for (const group of db.getGroups()) {
    if (nodes.some(node => node.groupId === group.id) && !layout.groups.some(entry => entry.id === group.id)) defects.push(`group ${group.id} is not drawn`);
  }

  // ── Elements ──
  for (const box of layout.nodes) {
    if (outside(boxOf(box)) || (box.label && outside(labelRect(box.label)))) defects.push(`${box.id} leaves the canvas`);
    if (words(byId.get(box.id)!.label ?? '') !== words(box.label?.lines.join('') ?? '')) defects.push(`label of ${box.id} is cut`);
  }
  layout.nodes.forEach((a, i) => {
    for (const b of layout.nodes.slice(i + 1)) {
      if (lineage(a.id).has(b.id) || lineage(b.id).has(a.id)) continue;
      const [boxA, boxB] = [boxOf(a), boxOf(b)];
      const [nameA, nameB] = [a.label && labelRect(a.label), b.label && labelRect(b.label)];
      if (overlap(boxA, boxB, 0.6)) defects.push(`${a.id} overlaps ${b.id}`);
      if (nameA && overlap(nameA, boxB, 0.6)) defects.push(`the name of ${a.id} is on ${b.id}`);
      if (nameB && overlap(nameB, boxA, 0.6)) defects.push(`the name of ${b.id} is on ${a.id}`);
      if (nameA && nameB && overlap(nameA, nameB, 0.6)) defects.push(`the names of ${a.id} and ${b.id} overlap`);
    }
  });

  // ── Markers at the lower edge of an activity ──
  const [side, gap] = [EDGE_MARKER, EDGE_MARKER_GAP].map(size => (size * fontSize) / BASE_FONT_SIZE);
  for (const box of layout.nodes) {
    const count = edgeMarkers(byId.get(box.id)!).length;
    if (!count) continue;
    const half = (count * (side + gap) - gap) / 2;
    const bottom = box.y + box.height / 2 - gap;
    const markers: Rect = { x1: box.x - half, x2: box.x + half, y1: bottom - side, y2: bottom };
    if (box.label && overlap(markers, labelRect(box.label), 0)) defects.push(`the name of ${box.id} is on its markers`);
    for (const other of layout.nodes) {
      const { parentId, attachedTo } = byId.get(other.id)!;
      if ((parentId === box.id || attachedTo === box.id) && overlap(markers, boxOf(other), 0)) defects.push(`${other.id} covers the markers of ${box.id}`);
    }
  }

  // ── Connectors ──
  const round = (node: BpmnNode) => node.kind === 'event' || node.kind === 'gateway';
  const boxes = new Map(layout.nodes.map(box => [box.id, box]));
  const poolBoxes = new Map(layout.pools.map(pool => [pool.id, pool]));
  /** How far a point is from the outline of an element or a pool. */
  const offOutline = (id: string, p: Point): number => {
    const pool = poolBoxes.get(id);
    if (pool) {
      const [right, bottom] = [pool.x + pool.width, pool.y + pool.height];
      return Math.max(Math.min(Math.abs(p.y - pool.y), Math.abs(p.y - bottom), Math.abs(p.x - right)), pool.x - p.x, p.x - right, pool.y - p.y, p.y - bottom);
    }
    const box = boxes.get(id)!;
    const [dx, dy, w, h] = [Math.abs(p.x - box.x), Math.abs(p.y - box.y), box.width / 2, box.height / 2];
    const kind = byId.get(id)!.kind;
    if (kind === 'event') return Math.abs(Math.hypot(dx, dy) - w);
    if (kind === 'gateway') return Math.abs(dx + dy - w);
    return Math.max(dx - w, dy - h, Math.min(w - dx, h - dy));
  };
  for (const edge of layout.edges) {
    if (offOutline(edge.from, edge.points[0]) > 1) defects.push(`flow ${edge.from} to ${edge.to} does not start at ${edge.from}`);
    if (offOutline(edge.to, edge.points[edge.points.length - 1]) > 1) defects.push(`flow ${edge.from} to ${edge.to} does not end at ${edge.to}`);
  }
  const kinds = new Map(db.getFlows().map(flow => [flow.id, flow.kind]));
  const runs = layout.edges.flatMap(edge => edge.points.slice(1).map((q, i) => ({ edge, p: edge.points[i], q, rect: runOf(edge.points[i], q) })));
  for (const { edge, p, q, rect } of runs) {
    const name = `${edge.from} to ${edge.to}`;
    if (Math.abs(p.x - q.x) > 0.01 && Math.abs(p.y - q.y) > 0.01) defects.push(`flow ${name} is slanted`);
    if (outside(rect)) defects.push(`flow ${name} leaves the canvas`);
    if (kinds.get(edge.id) === 'message') for (const pool of layout.pools) {
      const inside = shrink({ x1: pool.x, y1: pool.y, x2: pool.x + pool.width, y2: pool.y + pool.height }, 1);
      if (pool.id !== poolOf(edge.from) && pool.id !== poolOf(edge.to) && rect.x1 < inside.x2 && rect.x2 > inside.x1 && rect.y1 < inside.y2 && rect.y2 > inside.y1) defects.push(`message ${name} crosses pool ${pool.id}`);
    }
    const own = new Set([...lineage(edge.from), ...lineage(edge.to)]);
    for (const box of layout.nodes) {
      const node = byId.get(box.id)!;
      const end = box.id === edge.from || box.id === edge.to;
      if (own.has(box.id) && (node.expanded || !end)) continue;
      // A connector may meet a circle or a diamond beside its outermost point.
      const inside = shrink(boxOf(box), end && round(node) ? 13 : 1);
      if (rect.x1 < inside.x2 && rect.x2 > inside.x1 && rect.y1 < inside.y2 && rect.y2 > inside.y1) defects.push(`flow ${name} runs through ${box.id}`);
    }
  }
  runs.forEach((a, i) => {
    for (const b of runs.slice(i + 1)) {
      if (a.edge === b.edge || a.edge.depth !== b.edge.depth) continue;
      const vertical = a.p.x === a.q.x;
      if (vertical !== (b.p.x === b.q.x)) continue;
      const apart = vertical ? Math.abs(a.p.x - b.p.x) : Math.abs(a.p.y - b.p.y);
      const shared = vertical ? Math.min(a.rect.y2, b.rect.y2) - Math.max(a.rect.y1, b.rect.y1) : Math.min(a.rect.x2, b.rect.x2) - Math.max(a.rect.x1, b.rect.x1);
      if (apart > 1.5 || shared < 3) continue;
      // Connectors of one kind meet an event or a gateway in one point. Messages never do, and other shapes have room for each.
      const family = ({ id }: BpmnLayoutEdge) => (/message|association/.exec(kinds.get(id)!)?.[0] ?? 'sequence');
      const joint = (id: string) => family(a.edge) === family(b.edge) && family(a.edge) !== 'message' && byId.has(id) && round(byId.get(id)!);
      const [start, end] = [a.edge.from === b.edge.from && joint(a.edge.from), a.edge.to === b.edge.to && joint(a.edge.to)];
      const loop = a.edge.from === a.edge.to || byId.get(a.edge.from)?.attachedTo !== undefined || byId.get(a.edge.to)?.attachedTo !== undefined;
      if (start && end ? !loop : !start && !end) flaws.push(`flows ${a.edge.from} to ${a.edge.to} and ${b.edge.from} to ${b.edge.to} share a line`);
    }
  });

  // ── Flow labels ──
  const labels = layout.edges.flatMap(edge => (edge.label ? [{ edge, rect: labelRect(edge.label) }] : []));
  const heads = layout.edges.map(edge => {
    const [p, q] = edge.points.slice(-2);
    const [dx, dy] = [Math.sign(q.x - p.x), Math.sign(q.y - p.y)];
    return { edge, rect: { x1: Math.min(q.x, q.x - 10 * dx) - 4 * Math.abs(dy), y1: Math.min(q.y, q.y - 10 * dy) - 4 * Math.abs(dx), x2: Math.max(q.x, q.x - 10 * dx) + 4 * Math.abs(dy), y2: Math.max(q.y, q.y - 10 * dy) + 4 * Math.abs(dx) } };
  });
  labels.forEach(({ edge, rect }, i) => {
    const name = `the label of ${edge.from} to ${edge.to}`;
    for (const box of layout.nodes) {
      if (!byId.get(box.id)!.expanded && overlap(rect, boxOf(box), 2)) flaws.push(`${name} touches ${box.id}`);
      if (box.label && overlap(rect, labelRect(box.label), 2)) flaws.push(`${name} touches the name of ${box.id}`);
    }
    for (const other of labels.slice(i + 1)) if (overlap(rect, other.rect, 1)) flaws.push(`${name} touches that of ${other.edge.from} to ${other.edge.to}`);
    for (const head of heads) if (head.edge.depth === edge.depth && overlap(rect, head.rect, 1)) flaws.push(`${name} covers the arrowhead of ${head.edge.from} to ${head.edge.to}`);
    for (const run of runs) {
      if (run.edge === edge || run.edge.depth !== edge.depth || !overlap(shrink(run.rect, -0.5), rect, 0.2)) continue;
      // Where connectors run in one line, a name on it hides none of them.
      const upright = run.p.x === run.q.x;
      const together = (run.edge.from === edge.from || run.edge.to === edge.to) && runs.some(mine => mine.edge === edge && (mine.p.x === mine.q.x) === upright
        && Math.abs(upright ? mine.p.x - run.p.x : mine.p.y - run.p.y) < 1.5 && overlap(shrink(mine.rect, -0.5), rect, 0.2));
      if (!together) flaws.push(`${name} covers flow ${run.edge.from} to ${run.edge.to}`);
    }
    // A name stands on its connector or right beside it, and not where that is one line with others.
    let skip = edge.sharedStart ?? 0;
    const near = edge.points.slice(1).some((q, j) => {
      const p = edge.points[j];
      const length = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      const t = Math.min(1, skip / (length || 1));
      skip = Math.max(0, skip - length);
      return t < 1 && overlap(shrink(runOf({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, q), -8), rect, 0);
    });
    if (!near) flaws.push(`${name} stands away from its own line`);
  });

  // ── Lanes ──
  for (const lane of layout.lanes) {
    const rect: Rect = { x1: lane.x, y1: lane.y, x2: lane.x + lane.width, y2: lane.y + lane.height };
    if (outside(rect)) defects.push(`lane ${lane.id} leaves the canvas`);
    const frame = lane.parentId === undefined ? undefined : boxes.get(lane.parentId);
    if (frame && (rect.x1 < boxOf(frame).x1 || rect.x2 > boxOf(frame).x2 || rect.y1 < boxOf(frame).y1 || rect.y2 > boxOf(frame).y2)) defects.push(`lane ${lane.id} leaves ${lane.parentId}`);
    for (const box of layout.nodes) {
      const node = byId.get(box.id)!;
      const own = node.laneId === lane.id && node.laneParentId === lane.parentId && (lane.parentId !== undefined || node.poolId === lane.poolId);
      if (own && (box.x < rect.x1 || box.x > rect.x2 || box.y < rect.y1 || box.y > rect.y2)) defects.push(`${box.id} is outside its lane ${lane.id}`);
    }
  }
  layout.lanes.forEach((a, i) => {
    for (const b of layout.lanes.slice(i + 1)) {
      if (a.depth === b.depth && a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1) defects.push(`lanes ${a.id} and ${b.id} overlap`);
    }
  });

  // ── Groups ──
  for (const frame of layout.groups) {
    const rect: Rect = { x1: frame.x, y1: frame.y, x2: frame.x + frame.width, y2: frame.y + frame.height };
    if (outside(rect)) defects.push(`group ${frame.id} leaves the canvas`);
    const members = nodes.filter(node => node.groupId === frame.id);
    if (new Set(members.map(node => `${node.poolId}/${node.laneId}`)).size > 1) continue;
    for (const box of layout.nodes) {
      const node = byId.get(box.id)!;
      const host = node.attachedTo === undefined ? node : byId.get(node.attachedTo)!;
      if (host.groupId === frame.id || node.groupId === frame.id || node.parentId !== undefined || box.depth !== frame.depth) continue;
      if (overlap(rect, boxOf(box), 1)) defects.push(`${box.id} is inside group ${frame.id} but not in it`);
    }
  }
  return { defects: [...new Set(defects)], flaws: [...new Set(flaws)] };
}
