/**
 * bpmn-scene.ts
 *
 * The one place that decides what each element looks like.
 *
 * `buildScene` turns a model and its layout into plain drawing primitives. The
 * Mermaid adapter writes them through the host's SVG writer and the workbench
 * renders them as JSX, so both show the same notation. Colors are named inks:
 * `PAINT` maps each class to its inks, and each output maps inks to its theme.
 *
 * Shapes follow BPMN 2.0.2. Section numbers are given where a rule is easy to
 * get wrong.
 */

import { activityName, cornerMarker, edgeMarkers, isActivity } from './bpmn-db';
import type { BpmnDb, BpmnFlow, BpmnNode, BpmnView, EdgeMarker } from './bpmn-db';
import { linkText } from './bpmn-links';
import type { BpmnLink } from './bpmn-links';
import { conditionsOf } from './bpmn-layout';
import type { BpmnLayout, BpmnLayoutEdge, BpmnLayoutNode, LabelBox, Point } from './bpmn-layout';
import { BASE_FONT_SIZE, EDGE_MARKER, EDGE_MARKER_GAP, EVENT_INNER_RADIUS, LINE_HEIGHT, TASK_MARKER_OFFSET, TASK_RX, linkControl } from './bpmn-shapes';
import { approximateWidth } from './bpmn-text';

// ── Paint ─────────────────────────────────────────────────────────────────────

/** A color by role. Each output maps these to its own theme. */
export type Ink = 'none' | 'node' | 'border' | 'accent' | 'ink' | 'line' | 'text' | 'frame' | 'header' | 'chip';

export interface Paint {
  fill?: Ink;
  stroke?: Ink;
  width?: number;
  dash?: string;
  round?: boolean;
  opacity?: number;
  /** Not seen, but a pointer hits it. */
  hit?: boolean;
}

const flow = (dash?: string): Paint => ({ fill: 'none', stroke: 'line', width: 1.6, dash, round: true });

export const PAINT: Readonly<Record<string, Paint>> = {
  'bpmn-pool': { fill: 'none', stroke: 'frame', width: 1.6 },
  'bpmn-pool-header': { fill: 'header', stroke: 'frame', width: 1.6 },
  'bpmn-lane': { fill: 'none', stroke: 'frame', width: 1.2 },
  'bpmn-group': { fill: 'none', stroke: 'line', width: 1.4, dash: '9 4 2 4', round: true },
  'bpmn-task': { fill: 'node', stroke: 'border', width: 1.6 },
  'bpmn-call': { fill: 'node', stroke: 'border', width: 4 },
  'bpmn-frame': { fill: 'none', stroke: 'border', width: 1.6 },
  'bpmn-call-frame': { fill: 'none', stroke: 'border', width: 4 },
  'bpmn-event': { fill: 'node', stroke: 'border', width: 1.6 },
  'bpmn-event-inner': { fill: 'none', stroke: 'border', width: 1.4 },
  'bpmn-event-waiting': { fill: 'node', stroke: 'border', width: 1.6, dash: '5 3' },
  'bpmn-event-waiting-inner': { fill: 'none', stroke: 'border', width: 1.4, dash: '4 2.5' },
  'bpmn-event-end': { fill: 'node', stroke: 'accent', width: 4 },
  'bpmn-gateway': { fill: 'node', stroke: 'border', width: 1.6 },
  'bpmn-gateway-marker': { fill: 'none', stroke: 'ink', width: 3, round: true },
  'bpmn-gateway-or-marker': { fill: 'none', stroke: 'ink', width: 3 },
  'bpmn-gateway-ring': { fill: 'none', stroke: 'ink', width: 1.2 },
  'bpmn-marker': { fill: 'none', stroke: 'ink', width: 1.3, round: true },
  'bpmn-marker-filled': { fill: 'ink', stroke: 'ink', width: 1.3, round: true },
  'bpmn-marker-cut': { fill: 'none', stroke: 'node', width: 1.3, round: true },
  'bpmn-subprocess-marker': { fill: 'none', stroke: 'ink', width: 1.4, round: true },
  'bpmn-link-target': { fill: 'none', hit: true },
  'bpmn-link-box': { fill: 'node', stroke: 'border', width: 1.3 },
  'bpmn-data': { fill: 'node', stroke: 'border', width: 1.6, round: true },
  'bpmn-annotation': { fill: 'none', stroke: 'line', width: 1.6 },
  'bpmn-flow-sequence': flow(),
  'bpmn-flow-conditional': flow(),
  'bpmn-flow-default': flow(),
  'bpmn-flow-message': flow('7 4'),
  'bpmn-flow-association': flow('1 4'),
  'bpmn-arrow': { fill: 'line', stroke: 'line', width: 1, round: true },
  'bpmn-arrow-open': { fill: 'node', stroke: 'line', width: 1.4, round: true },
  'bpmn-arrow-line': { fill: 'none', stroke: 'line', width: 1.6, round: true },
  'bpmn-message-start': { fill: 'node', stroke: 'line', width: 1.4 },
  'bpmn-condition': { fill: 'node', stroke: 'line', width: 1.4 },
  'bpmn-slash': { fill: 'none', stroke: 'line', width: 1.8, round: true },
  'bpmn-chip': { fill: 'chip' },
  'bpmn-text': { fill: 'ink' },
  'bpmn-text-outer': { fill: 'text' },
  'bpmn-text-label': { fill: 'text' },
  'bpmn-text-muted': { fill: 'text' },
  'bpmn-title': { fill: 'text' },
};

// ── Primitives ────────────────────────────────────────────────────────────────

export type PathStep =
  | readonly ['M' | 'L', number, number]
  | readonly ['Q', number, number, number, number]
  | readonly ['C', number, number, number, number, number, number]
  | readonly ['A', number, number, number, boolean, boolean, number, number]
  | readonly ['Z'];

export interface TextLine { x: number; y: number; text: string }

export type Prim =
  | { tag: 'circle'; cls: string; cx: number; cy: number; r: number }
  | { tag: 'rect'; cls: string; x: number; y: number; width: number; height: number; rx?: number }
  | { tag: 'polygon'; cls: string; points: number[] }
  | { tag: 'path'; cls: string; d: PathStep[] }
  | { tag: 'text'; cls: string; lines: TextLine[]; size: number; anchor: 'start' | 'middle' | 'end'; bold?: boolean; turn?: Point };

export interface SceneItem {
  /** A `link` is the mark on a sub-process with contents, where a click on the box opens the box. */
  kind: 'title' | 'pool' | 'lane' | 'group' | 'flow' | 'node' | 'link';
  id: string;
  /** What a screen reader says for this item. */
  name: string;
  /** How a sub-process or call with contents is drawn. Without contents there is nothing to open. */
  view?: BpmnView;
  /** The page that a click opens. The name of a shape that is a link is underlined, as links are in text. */
  link?: BpmnLink;
  prims: Prim[];
}

export interface Scene {
  /** The view box. */
  x: number;
  y: number;
  width: number;
  height: number;
  items: SceneItem[];
}

// ── Names ─────────────────────────────────────────────────────────────────────

const GATEWAYS: Readonly<Record<string, string>> = {
  xor: 'Exclusive', and: 'Parallel', or: 'Inclusive', event: 'Event-based', complex: 'Complex',
};
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A short, stable accessible name, such as "Timer start event: Nightly". */
export function nodeName(node: BpmnNode): string {
  const label = node.label?.trim() || node.id;
  if (node.kind === 'event') {
    const trigger = node.subtype?.replace('-', ' ');
    const place = node.attachedTo ? 'boundary' : node.position === 'intermediate' && node.throwing ? 'intermediate throw' : node.position ?? 'intermediate';
    return `${sentence(trigger ? `${trigger} ${place}` : place)} event: ${label}`;
  }
  if (isActivity(node)) return `${sentence(activityName(node))}: ${label}`;
  if (node.kind === 'gateway') return `${GATEWAYS[node.subtype ?? ''] ?? 'Gateway'} gateway: ${label}`;
  if (node.kind === 'note') return `Annotation: ${label}`;
  if (node.kind === 'store') return `Data store: ${label}`;
  return `Data ${node.subtype ?? 'object'}: ${label}`;
}

const viewOf = ({ expanded }: BpmnNode): BpmnView | undefined => (expanded === undefined ? undefined : expanded ? 'expanded' : 'collapsed');

const FLOWS: Readonly<Record<BpmnFlow['kind'], string>> = {
  sequence: 'Sequence flow', conditional: 'Sequence flow', default: 'Default flow', message: 'Message flow', association: 'Association',
};

/** Such as "Default flow from Approved? to Notify Rejection: no". */
function flowName(flow: BpmnFlow, labels: ReadonlyMap<string, string>): string {
  const end = (id: string) => labels.get(id)?.trim() || id;
  return `${FLOWS[flow.kind]} from ${end(flow.source)} to ${end(flow.target)}${flow.label ? `: ${flow.label}` : ''}`;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Points of a shape drawn around (0, 0), scaled and moved to (x, y). */
function around(x: number, y: number, k: number, points: readonly number[]): number[] {
  return points.map((value, i) => (i % 2 ? y : x) + value * k);
}

function stroke(cls: string, points: readonly number[]): Prim {
  const d: PathStep[] = [];
  for (let i = 0; i < points.length; i += 2) d.push([i ? 'L' : 'M', points[i], points[i + 1]]);
  return { tag: 'path', cls, d };
}

const lineAt = (cls: string, x: number, y: number, k: number, points: readonly number[]) => stroke(cls, around(x, y, k, points));
const shapeAt = (cls: string, x: number, y: number, k: number, points: readonly number[]): Prim =>
  ({ tag: 'polygon', cls, points: around(x, y, k, points) });

function textOf(label: LabelBox, cls: string, bold = false): Prim {
  const { lines, x, y, size, anchor, vertical } = label;
  const lineHeight = size * LINE_HEIGHT;
  // A space after each line but the last keeps the words apart for search and copy.
  const space = anchor === 'middle' ? approximateWidth(' ', size) / 2 : 0;
  return {
    tag: 'text', cls, size, anchor, bold, turn: vertical ? { x, y } : undefined,
    lines: lines.map((text, i) => {
      const last = i === lines.length - 1;
      return { text: last ? text : `${text} `, x: last ? x : x + space, y: y + (i - (lines.length - 1) / 2) * lineHeight + size * 0.35 };
    }),
  };
}

// ── Markers ───────────────────────────────────────────────────────────────────

const PENTAGON = [0, -8.5, 8.1, -2.6, 5, 6.9, -5, 6.9, -8.1, -2.6];
const PLUS = [-2.6, -8, 2.6, -8, 2.6, -2.6, 8, -2.6, 8, 2.6, 2.6, 2.6, 2.6, 8, -2.6, 8, -2.6, 2.6, -8, 2.6, -8, -2.6, -2.6, -2.6];

function envelope(x: number, y: number, k: number, filled: boolean): Prim[] {
  return [
    { tag: 'rect', cls: filled ? 'bpmn-marker-filled' : 'bpmn-marker', x: x - 8 * k, y: y - 5.5 * k, width: 16 * k, height: 11 * k },
    lineAt(filled ? 'bpmn-marker-cut' : 'bpmn-marker', x, y, k, [-7.4, -4.8, 0, 1.4, 7.4, -4.8]),
  ];
}

/** Trigger markers. Catching events draw them open, throwing ones filled (7.5, 10.5). */
function trigger(type: string | undefined, x: number, y: number, k: number, filled: boolean): Prim[] {
  const cls = filled ? 'bpmn-marker-filled' : 'bpmn-marker';
  switch (type) {
    case 'message': return envelope(x, y, k * 1.05, filled);
    case 'timer': return [
      { tag: 'circle', cls: 'bpmn-marker', cx: x, cy: y, r: 9 * k },
      lineAt('bpmn-marker', x, y, k, [0, -6.2, 0, 0, 4.4, 2.6]),
      ...[[0, -9, 0, -7.4], [9, 0, 7.4, 0], [0, 9, 0, 7.4], [-9, 0, -7.4, 0]].map(tick => lineAt('bpmn-marker', x, y, k, tick)),
    ];
    case 'error': return [shapeAt(cls, x, y, k, [-7.5, 7.5, -2.8, -6.5, 2, 1, 7.5, -7.5, 2.8, 6.5, -2, -1])];
    case 'escalation': return [shapeAt(cls, x, y, k, [0, -8.5, 6.5, 7.5, 0, 1.5, -6.5, 7.5])];
    case 'cancel': return [shapeAt(cls, x, y, k, [-7.5, -4.7, -4.7, -7.5, 0, -2.8, 4.7, -7.5, 7.5, -4.7, 2.8, 0, 7.5, 4.7, 4.7, 7.5, 0, 2.8, -4.7, 7.5, -7.5, 4.7, -2.8, 0])];
    case 'compensation': return [shapeAt(cls, x, y, k, [-0.5, -6, -0.5, 6, -8.5, 0]), shapeAt(cls, x, y, k, [7.5, -6, 7.5, 6, -0.5, 0])];
    case 'conditional': return [
      { tag: 'rect', cls: 'bpmn-marker', x: x - 6.5 * k, y: y - 8 * k, width: 13 * k, height: 16 * k },
      ...[-4.8, -1.6, 1.6, 4.8].map(dy => lineAt('bpmn-marker', x, y, k, [-4.2, dy, 4.2, dy])),
    ];
    case 'link': return [shapeAt(cls, x, y, k, [-8.5, -3.4, 1.5, -3.4, 1.5, -7.4, 8.8, 0, 1.5, 7.4, 1.5, 3.4, -8.5, 3.4])];
    case 'signal': return [shapeAt(cls, x, y, k, [0, -8.5, 8.4, 6, -8.4, 6])];
    case 'terminate': return [{ tag: 'circle', cls: 'bpmn-marker-filled', cx: x, cy: y, r: 10 * k }];
    case 'multiple': return [shapeAt(cls, x, y, k, PENTAGON)];
    case 'parallel-multiple': return [shapeAt(cls, x, y, k, PLUS)];
    default: return [];
  }
}

function gear(x: number, y: number, k: number): Prim[] {
  const points: number[] = [];
  for (let tooth = 0; tooth < 8; tooth++) {
    for (const [turn, radius] of [[-0.3, 5.6], [-0.17, 7.8], [0.17, 7.8], [0.3, 5.6]]) {
      const angle = (tooth + turn * 1.15) * (Math.PI / 4);
      points.push(Math.sin(angle) * radius, -Math.cos(angle) * radius);
    }
  }
  return [shapeAt('bpmn-marker', x, y, k, points), { tag: 'circle', cls: 'bpmn-marker', cx: x, cy: y, r: 2.5 * k }];
}

/** Task type markers, in the upper left corner (10.3.3). */
function taskMarker(type: string | undefined, x: number, y: number, k: number): Prim[] {
  const p = (dx: number, dy: number): [number, number] => [x + dx * k, y + dy * k];
  switch (type) {
    case 'user': return [
      { tag: 'circle', cls: 'bpmn-marker', cx: x, cy: y - 3.6 * k, r: 3.6 * k },
      { tag: 'path', cls: 'bpmn-marker', d: [['M', ...p(-7, 8)], ['C', ...p(-7, 0.6), ...p(7, 0.6), ...p(7, 8)], ['Z']] },
    ];
    case 'service': return gear(x, y, k);
    case 'script': return [
      { tag: 'path', cls: 'bpmn-marker', d: [['M', ...p(-2.5, -7.5)], ['L', ...p(6.5, -7.5)], ['C', ...p(2, -3), ...p(8, 2.5), ...p(3.5, 7.5)], ['L', ...p(-5.5, 7.5)], ['C', ...p(-1, 2.5), ...p(-7, -3), ...p(-2.5, -7.5)], ['Z']] },
      ...[-3.8, 0, 3.8].map((dy, i) => lineAt('bpmn-marker', x, y, k, [-2.4 + i * 0.4, dy, 2.4 + i * 0.4, dy])),
    ];
    case 'send': return envelope(x + 1 * k, y - 1 * k, k, true);
    case 'receive': return envelope(x + 1 * k, y - 1 * k, k, false);
    case 'manual': return [{
      tag: 'path', cls: 'bpmn-marker', d: [
        ['M', ...p(-7.5, 0.5)], ['L', ...p(-2.5, -5.4)], ['C', ...p(-1.2, -6.8), ...p(0.8, -5.4), ...p(-0.4, -3.9)], ['L', ...p(-2, -2)],
        ['L', ...p(6, -2)], ['C', ...p(7.8, -2), ...p(7.8, 0.3), ...p(6, 0.3)], ['L', ...p(1.5, 0.3)],
        ['M', ...p(6, 0.3)], ['C', ...p(7.6, 0.3), ...p(7.6, 2.6), ...p(6, 2.6)], ['L', ...p(1.5, 2.6)],
        ['M', ...p(5.6, 2.6)], ['C', ...p(7, 2.6), ...p(7, 4.8), ...p(5.4, 4.8)], ['L', ...p(1.5, 4.8)],
        ['M', ...p(4.8, 4.8)], ['C', ...p(6, 4.8), ...p(5.8, 6.9), ...p(4.4, 6.9)], ['L', ...p(-3, 6.9)], ['C', ...p(-5, 6.9), ...p(-6.5, 6.2), ...p(-7.5, 5)], ['Z'],
      ],
    }];
    case 'rule': return [
      { tag: 'rect', cls: 'bpmn-marker', x: x - 7.5 * k, y: y - 6 * k, width: 15 * k, height: 12 * k },
      { tag: 'rect', cls: 'bpmn-marker-filled', x: x - 7.5 * k, y: y - 6 * k, width: 15 * k, height: 3.4 * k },
      lineAt('bpmn-marker', x, y, k, [-7.5, 1.8, 7.5, 1.8]),
      lineAt('bpmn-marker', x, y, k, [-2.8, -2.6, -2.8, 6]),
    ];
    default: return [];
  }
}

/** Markers at the lower edge of an activity (10.3, figures 10.9 and 10.28). */
function edgeMarker(type: EdgeMarker, x: number, y: number, k: number): Prim[] {
  const bars = (across: boolean) => [-4, 0, 4].map((d): Prim => ({
    tag: 'rect', cls: 'bpmn-marker-filled', x: x + (across ? -5 : d - 0.5) * k, y: y + (across ? d - 0.5 : -5) * k, width: (across ? 10 : 1) * k, height: (across ? 1 : 10) * k,
  }));
  switch (type) {
    // A line that curls back on itself, with an arrowhead.
    case 'loop': return [
      { tag: 'path', cls: 'bpmn-subprocess-marker', d: [['M', x + 2.7 * k, y + 4.7 * k], ['A', 5.4 * k, 5.4 * k, 0, true, false, x - 3.1 * k, y + 4.4 * k]] },
      lineAt('bpmn-subprocess-marker', x, y, k, [-6.9, 4.6, -3.1, 4.4, -4.2, 0.8]),
    ];
    // Three lines: upright for all at once, level for one after the other.
    case 'parallel': return bars(false);
    case 'sequential': return bars(true);
    case 'compensation': return trigger('compensation', x + 0.4 * k, y, k * 0.8, false);
    // A plus in a small square.
    case 'collapsed': return [
      { tag: 'rect', cls: 'bpmn-subprocess-marker', x: x - EDGE_MARKER * k / 2, y: y - EDGE_MARKER * k / 2, width: EDGE_MARKER * k, height: EDGE_MARKER * k },
      lineAt('bpmn-subprocess-marker', x, y, k, [-4, 0, 4, 0]),
      lineAt('bpmn-subprocess-marker', x, y, k, [0, -4, 0, 4]),
    ];
  }
}

function gatewayMarker(type: string | undefined, x: number, y: number, k: number): Prim[] {
  switch (type) {
    case 'xor': return [lineAt('bpmn-gateway-marker', x, y, k, [-6.5, -7.5, 6.5, 7.5]), lineAt('bpmn-gateway-marker', x, y, k, [6.5, -7.5, -6.5, 7.5])];
    case 'and': return [lineAt('bpmn-gateway-marker', x, y, k, [0, -10, 0, 10]), lineAt('bpmn-gateway-marker', x, y, k, [-10, 0, 10, 0])];
    // A circle and nothing else (10.6.3).
    case 'or': return [{ tag: 'circle', cls: 'bpmn-gateway-or-marker', cx: x, cy: y, r: 9.5 * k }];
    case 'complex': return [[0, -10, 0, 10], [-10, 0, 10, 0], [-7, -7, 7, 7], [7, -7, -7, 7]].map(points => lineAt('bpmn-gateway-marker', x, y, k, points));
    // The same marker as an intermediate event that waits for one of several triggers (10.6.6).
    case 'event': return [
      { tag: 'circle', cls: 'bpmn-gateway-ring', cx: x, cy: y, r: 13.5 * k },
      { tag: 'circle', cls: 'bpmn-gateway-ring', cx: x, cy: y, r: 10.8 * k },
      shapeAt('bpmn-gateway-ring', x, y, k * 0.72, PENTAGON),
    ];
    default: return [];
  }
}

// ── Elements ──────────────────────────────────────────────────────────────────

function drawNode(node: BpmnNode, box: BpmnLayoutNode, k: number): Prim[] {
  const { x, y, width, height, label } = box;
  const left = x - width / 2;
  const top = y - height / 2;
  const right = left + width;
  const bottom = top + height;
  const out: Prim[] = [];
  let text = 'bpmn-text-outer';
  if (node.kind === 'event') {
    const r = width / 2;
    if (node.position === 'end') {
      // One thick ring (10.5.3). The markers of an end event are always filled.
      out.push({ tag: 'circle', cls: 'bpmn-event-end', cx: x, cy: y, r: r - 1.2 * k }, ...trigger(node.subtype, x, y, k, true));
    } else if (node.position === 'start') {
      out.push({ tag: 'circle', cls: 'bpmn-event', cx: x, cy: y, r }, ...trigger(node.subtype, x, y, k, false));
    } else {
      const waiting = node.nonInterrupting ? '-waiting' : '';
      out.push(
        { tag: 'circle', cls: `bpmn-event${waiting}`, cx: x, cy: y, r },
        { tag: 'circle', cls: `bpmn-event${waiting}-inner`, cx: x, cy: y, r: EVENT_INNER_RADIUS * k },
        ...trigger(node.subtype, x, y, k * 0.86, !!node.throwing),
      );
    }
  } else if (node.kind === 'gateway') {
    out.push({ tag: 'polygon', cls: 'bpmn-gateway', points: [x, top, right, y, x, bottom, left, y] }, ...gatewayMarker(node.subtype, x, y, k));
  } else if (node.kind === 'note') {
    // An open bracket (8.4.1). A folded page would be a data object.
    out.push(stroke('bpmn-annotation', [left + 9 * k, top, left, top, left, bottom, left + 9 * k, bottom]));
  } else if (node.kind === 'data') {
    const fold = 11 * k;
    out.push(
      { tag: 'path', cls: 'bpmn-data', d: [['M', left, top], ['L', right - fold, top], ['L', right, top + fold], ['L', right, bottom], ['L', left, bottom], ['Z']] },
      stroke('bpmn-marker', [right - fold, top, right - fold, top + fold, right, top + fold]),
    );
    if (node.subtype === 'collection') {
      for (const dx of [-4, 0, 4]) out.push(lineAt('bpmn-marker', x, bottom, k, [dx, -11, dx, -3]));
    } else if (node.subtype) {
      out.push(shapeAt(node.subtype === 'output' ? 'bpmn-marker-filled' : 'bpmn-marker', left + 11 * k, top + 11 * k, k * 0.72, [-8.5, -3, 1, -3, 1, -6.5, 8, 0, 1, 6.5, 1, 3, -8.5, 3]));
    }
  } else if (node.kind === 'store') {
    const ry = 6 * k;
    const arc = (dy: number): PathStep[] => [['M', left, top + ry + dy], ['A', width / 2, ry, 0, false, false, right, top + ry + dy]];
    out.push(
      { tag: 'path', cls: 'bpmn-data', d: [['M', left, top + ry], ['A', width / 2, ry, 0, false, true, right, top + ry], ['L', right, bottom - ry], ['A', width / 2, ry, 0, false, true, left, bottom - ry], ['Z']] },
      ...[0, 4.5 * k, 9 * k].map((dy): Prim => ({ tag: 'path', cls: 'bpmn-marker', d: arc(dy) })),
    );
  } else {
    if (!node.expanded) text = 'bpmn-text';
    const cls = node.kind === 'call' ? (node.expanded ? 'bpmn-call-frame' : 'bpmn-call') : node.expanded ? 'bpmn-frame' : 'bpmn-task';
    out.push({ tag: 'rect', cls, x: left, y: top, width, height, rx: TASK_RX * k });
    out.push(...taskMarker(cornerMarker(node), left + TASK_MARKER_OFFSET * k, top + TASK_MARKER_OFFSET * k, k));
    // One group in the middle, whatever markers there are (10.3.3, 10.3.5).
    const markers = edgeMarkers(node);
    markers.forEach((marker, i) => out.push(...edgeMarker(marker,
      x + (i - (markers.length - 1) / 2) * (EDGE_MARKER + EDGE_MARKER_GAP) * k, bottom - (EDGE_MARKER / 2 + EDGE_MARKER_GAP) * k, k)));
  }
  if (label) out.push(textOf(label, text));
  return out;
}

/** An arrow that leaves its box, for a link that cannot be the shape itself. */
function drawLinkMark(box: BpmnLayoutNode, k: number): Prim[] {
  const { target, box: frame, x, y, arrow } = linkControl(box.x - box.width / 2, box.y - box.height / 2, k);
  return [
    { tag: 'rect', cls: 'bpmn-link-target', ...target },
    { tag: 'rect', cls: 'bpmn-link-box', ...frame, rx: 3 * k },
    ...arrow.map(points => lineAt('bpmn-subprocess-marker', x, y, k, points)),
  ];
}

// ── Connectors ────────────────────────────────────────────────────────────────

const unit = (a: Point, b: Point): Point => {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
};
const along = (p: Point, d: Point, forward: number, side = 0): [number, number] =>
  [p.x + d.x * forward - d.y * side, p.y + d.y * forward + d.x * side];

/** A polyline with its corners rounded. */
function rounded(points: Point[], radius: number): PathStep[] {
  const d: PathStep[] = [['M', points[0].x, points[0].y]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const r = Math.min(radius, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    d.push(['L', ...along(b, unit(b, a), r)], ['Q', b.x, b.y, ...along(b, unit(b, c), r)]);
  }
  const last = points[points.length - 1];
  d.push(['L', last.x, last.y]);
  return d;
}

function drawFlow(item: BpmnFlow, edge: BpmnLayoutEdge, condition: boolean, k: number): Prim[] {
  const points = edge.points.map(point => ({ ...point }));
  if (points.length < 2) return [];
  const first = points[0];
  const end = points[points.length - 1];
  const leave = unit(first, points[1]);
  const arrive = unit(points[points.length - 2], end);
  const message = item.kind === 'message';
  const association = item.kind === 'association';
  const marks: Prim[] = [];
  const start = { ...first };
  const tip = { ...end };
  if (!association) {
    marks.push({ tag: 'polygon', cls: message ? 'bpmn-arrow-open' : 'bpmn-arrow', points: [...along(end, arrive, -10 * k, 4.6 * k), end.x, end.y, ...along(end, arrive, -10 * k, -4.6 * k)] });
    [tip.x, tip.y] = along(end, arrive, -9 * k);
  } else if (item.directed) {
    marks.push(stroke('bpmn-arrow-line', [...along(end, arrive, -8 * k, 5 * k), end.x, end.y, ...along(end, arrive, -8 * k, -5 * k)]));
  }
  if (message) {
    // A message starts with an open circle (9.4).
    const [cx, cy] = along(first, leave, 4 * k);
    marks.push({ tag: 'circle', cls: 'bpmn-message-start', cx, cy, r: 4 * k });
    [start.x, start.y] = along(first, leave, 8 * k);
  }
  if (condition) {
    marks.push({ tag: 'polygon', cls: 'bpmn-condition', points: [first.x, first.y, ...along(first, leave, 8 * k, 4.6 * k), ...along(first, leave, 16 * k), ...along(first, leave, 8 * k, -4.6 * k)] });
    [start.x, start.y] = along(first, leave, 16 * k);
  }
  if (item.kind === 'default') {
    // Where branches leave a gateway as one line, the slash stands on the part that is only this one's.
    let before = edge.sharedStart ?? 0;
    let i = 1;
    for (; i < points.length - 1; i++) {
      const length = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      if (before < length - 1) break;
      before -= length;
    }
    const way = unit(points[i - 1], points[i]);
    marks.push(stroke('bpmn-slash', [...along(points[i - 1], way, before + 7 * k, -6 * k), ...along(points[i - 1], way, before + 13 * k, 6 * k)]));
  }
  points[0] = start;
  points[points.length - 1] = tip;
  return [{ tag: 'path', cls: `bpmn-flow-${item.kind}`, d: rounded(points, 7 * k) }, ...marks];
}

function chip(label: LabelBox, k: number): Prim[] {
  const width = label.width + 8 * k;
  const height = label.height + 2 * k;
  return [
    { tag: 'rect', cls: 'bpmn-chip', x: label.x - width / 2, y: label.y - height / 2, width, height, rx: 4 * k },
    textOf(label, 'bpmn-text-muted'),
  ];
}

// ── Scene ─────────────────────────────────────────────────────────────────────

/** Everything to draw, back to front. `fontSize` must be the one used for the layout. */
export function buildScene(db: BpmnDb, layout: BpmnLayout, fontSize = BASE_FONT_SIZE): Scene {
  const k = fontSize / BASE_FONT_SIZE;
  const nodes = new Map(db.getNodes().map(node => [node.id, node]));
  const flows = new Map(db.getFlows().map(item => [item.id, item]));
  const implicit = new Set(db.getPools().filter(pool => pool.implicit).map(pool => pool.id));
  const conditions = conditionsOf(db);
  const labels = new Map([...db.getPools(), ...db.getNodes()].map(({ id, label }) => [id, label ?? '']));
  const items: SceneItem[] = [];

  for (const pool of layout.pools) {
    if (implicit.has(pool.id)) continue;
    const prims: Prim[] = [{ tag: 'rect', cls: 'bpmn-pool', x: pool.x, y: pool.y, width: pool.width, height: pool.height }];
    // The name of a pool is set apart by a line; the name of a lane must not be (9.3, 10.8).
    if (pool.headerWidth) prims.push({ tag: 'rect', cls: 'bpmn-pool-header', x: pool.x, y: pool.y, width: pool.headerWidth, height: pool.height });
    if (pool.text) prims.push(textOf(pool.text, 'bpmn-text-label', true));
    items.push({ kind: 'pool', id: pool.id, name: `Pool: ${pool.label}`, prims });
  }
  const depth = Math.max(0, ...layout.nodes.map(node => node.depth));
  for (let level = 0; level <= depth; level++) {
    for (const lane of layout.lanes.filter(entry => entry.depth === level)) {
      const prims: Prim[] = [{ tag: 'rect', cls: 'bpmn-lane', x: lane.x, y: lane.y, width: lane.width, height: lane.height }];
      if (lane.text) prims.push(textOf(lane.text, 'bpmn-text-label'));
      items.push({ kind: 'lane', id: lane.id, name: `Lane: ${lane.label}`, prims });
    }
    for (const group of layout.groups.filter(entry => entry.depth === level)) {
      const prims: Prim[] = [{ tag: 'rect', cls: 'bpmn-group', x: group.x, y: group.y, width: group.width, height: group.height, rx: 10 * k }];
      if (group.text) prims.push(textOf(group.text, 'bpmn-text-label'));
      items.push({ kind: 'group', id: group.id, name: `Group: ${group.label}`, prims });
    }
    const edges = layout.edges.filter(edge => edge.depth === level);
    for (const edge of edges) {
      const item = flows.get(edge.id)!;
      items.push({ kind: 'flow', id: edge.id, name: flowName(item, labels), prims: drawFlow(item, edge, conditions.has(item.id), k) });
    }
    const boxes = layout.nodes.filter(node => node.depth === level);
    // Boundary events last: they sit on top of their activity's border.
    for (const riding of [false, true]) {
      for (const box of boxes) {
        const node = nodes.get(box.id)!;
        if ((node.attachedTo !== undefined) !== riding) continue;
        const { id, link } = node;
        const item: SceneItem = { kind: 'node', id, name: nodeName(node), view: viewOf(node), prims: drawNode(node, box, k) };
        if (!link) items.push(item);
        else if (item.view) items.push(item, { kind: 'link', id, name: `${linkText(link)}: ${labels.get(id)?.trim() || id}`, link, prims: drawLinkMark(box, k) });
        else items.push({ ...item, link });
      }
    }
    // Flow labels last, so no line runs over them.
    for (const edge of edges) {
      if (edge.label) items.push({ kind: 'flow', id: edge.id, name: flows.get(edge.id)!.label ?? '', prims: chip(edge.label, k) });
    }
  }
  const pad = 8 * k;
  const title = db.getDiagramTitle().trim();
  const size = fontSize * 1.35;
  const above = title ? size * 1.9 : 0;
  if (title) {
    items.unshift({
      kind: 'title', id: 'title', name: title,
      prims: [{ tag: 'text', cls: 'bpmn-title', size, anchor: 'middle', bold: true, lines: [{ text: title, x: layout.width / 2, y: size * 0.35 - above / 2 }] }],
    });
  }
  const width = Math.max(layout.width, title ? approximateWidth(title, size, true) : 0);
  return { x: (layout.width - width) / 2 - pad, y: -above - pad, width: width + 2 * pad, height: layout.height + above + 2 * pad, items };
}
