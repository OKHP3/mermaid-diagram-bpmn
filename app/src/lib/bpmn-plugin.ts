/** DOM-free Mermaid 13 plugin. The host owns output escaping and the theme. */
import type { DiagramPlugin } from 'mermaid';
import { DETECTOR_KEY, detect } from './bpmn-detector.js';
import { BpmnDb, parse, ParseError } from './bpmn-parser.js';
import type { BpmnNode, BpmnFlow, BpmnPool, BpmnLane } from './bpmn-db.js';
import { layoutGraph } from './bpmn-layout.js';
import type { BpmnLayout, BpmnLayoutNode, Point } from './bpmn-layout.js';
import {
  truncateLabel, EVENT_RADIUS, EVENT_START_INNER_RADIUS, EVENT_END_INNER_RADIUS,
  EVENT_INTERMEDIATE_INNER_RADIUS, GATEWAY_HALF, TASK_RX, TASK_MARKER_OFFSET_X,
  TASK_MARKER_OFFSET_Y, LABEL_FONT_SIZE, POOL_LABEL_FONT_SIZE,
} from './bpmn-shapes.js';

export const MERMAID_VERSION_TARGET = '13.0.0';

// A prepared diagram may cross a worker boundary. Keep its model cloneable.
interface Model {
  nodes: BpmnNode[];
  flows: BpmnFlow[];
  pools: BpmnPool[];
  lanes: BpmnLane[];
  title: string;
  description: string;
}

type Plugin = DiagramPlugin<Model, BpmnLayout>;
type Writer = Parameters<Plugin['render']>[3];
type Theme = Parameters<Plugin['render']>[2]['theme'];
type Parsed = Exclude<ReturnType<Plugin['parse']>, { lean: true }>;

const parseDiagram: Plugin['parse'] = (source, { preprocessed, limits }) => {
  const start = preprocessed.bodyStart;
  const range = { start, end: source.length };
  const diagnostics: Parsed['diagnostics'] = [];
  // Mask the preamble without shifting UTF-16 offsets or physical line numbers.
  const body = source.slice(0, start).replace(/[^\r\n]/g, ' ') + source.slice(start);
  const starts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === '\n') starts.push(i + 1);
  function lineRange(line = 1) {
    const from = starts[line - 1] ?? source.length;
    const to = starts[line] === undefined ? source.length : starts[line] - 1;
    const text = source.slice(from, to);
    return { start: from + text.length - text.trimStart().length, end: from + text.trimEnd().length };
  }

  let db: BpmnDb;
  try {
    db = parse(body);
  } catch (error) {
    const known = error instanceof ParseError;
    diagnostics.push({
      severity: 'error', code: known ? error.code : 'BPMN_PARSE_ERROR',
      message: error instanceof Error ? error.message : 'Unable to read the BPMN source.',
      range: known ? lineRange(error.line) : range,
    });
    db = new BpmnDb();
  }
  const model: Model = {
    nodes: db.getNodes(), flows: db.getFlows(), pools: db.getPools(), lanes: db.getLanes(),
    title: db.getAccTitle() || 'BPMN Diagram', description: db.getAccDescription() ?? '',
  };
  if (limits && model.nodes.length + model.pools.length + model.lanes.length > limits.maxNodes) {
    diagnostics.push({ severity: 'error', code: 'NODE_LIMIT', message: `BPMN exceeds the host limit of ${limits.maxNodes} nodes.`, range });
  }
  if (limits && model.flows.length > limits.maxEdges) {
    diagnostics.push({ severity: 'error', code: 'EDGE_LIMIT', message: `BPMN exceeds the host limit of ${limits.maxEdges} flows.`, range });
  }
  const symbols: Parsed['symbols'] = [];
  const children = [...model.pools, ...model.lanes, ...model.nodes, ...model.flows].map(item => {
    const span = lineRange(item.sourceLine);
    const type = 'kind' in item ? item.kind : 'laneIds' in item ? 'pool' : 'lane';
    const text = source.slice(span.start, span.end);
    if ('source' in item) {
      for (const [name, offset] of [[item.source, 0], [item.target, text.search(/(?:-->|==>|~~>|---)\s+/)]] as const) {
        const pos = span.start + text.indexOf(name, Math.max(0, offset));
        symbols.push({ name, kind: 'node', role: 'ref', range: { start: pos, end: pos + name.length } });
      }
    } else {
      const pos = span.start + text.indexOf(item.id, text.search(/\s/));
      symbols.push({ name: item.id, kind: 'kind' in item ? 'node' : type, role: 'def', range: { start: pos, end: pos + item.id.length } });
    }
    return { id: `${type}:${item.id}`, type, range: span };
  }).sort((a, b) => a.range.start - b.range.start);
  return {
    model, diagnostics, edgeCount: model.flows.length, symbols,
    ast: { id: 'bpmn', type: 'bpmn', range, children },
    statements: children.map(child => ({ kind: child.type, range: child.range })),
  };
};

function layoutModel(model: Model): BpmnLayout {
  const db = new BpmnDb();
  model.nodes.forEach(node => db.addNode(node));
  model.flows.forEach(flow => db.addFlow(flow));
  model.pools.forEach(pool => db.addPool(pool));
  model.lanes.forEach(lane => db.addLane(lane));
  return layoutGraph(db);
}

function palette(theme: Theme) {
  return {
    fill: theme.color('primaryColor'), border: theme.color('primaryBorderColor'),
    line: theme.color('lineColor'), text: theme.color('textColor'),
    ink: theme.color('primaryTextColor'), header: theme.color('clusterBkg'), font: theme.font(),
  };
}
type Palette = ReturnType<typeof palette>;

function label(w: Writer, p: Palette, text: string, x: number, y: number,
  kind: 'node' | 'task' | 'pool' | 'flow' = 'node') {
  w.open('text', {
    x, y, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
    'font-family': p.font, 'font-weight': kind === 'pool' ? 'bold' : 'normal',
    'font-size': kind === 'pool' ? POOL_LABEL_FONT_SIZE : kind === 'flow' ? 10 : LABEL_FONT_SIZE,
    fill: kind === 'task' ? p.ink : p.text,
    class: kind === 'flow' ? 'bpmn-text-muted' : kind === 'pool' ? 'bpmn-text-label' : 'bpmn-text',
  });
  w.text(text);
  w.close();
}

function taskMark(w: Writer, subtype: string | undefined, x: number, y: number, p: Palette) {
  if (!subtype) return;
  const mark = { class: 'bpmn-task-marker', stroke: p.ink, fill: 'none', 'stroke-width': 1.5 } as const;
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    w.leaf('line', { x1: x + x1, y1: y + y1, x2: x + x2, y2: y + y2, ...mark });
  if (subtype === 'user') {
    w.leaf('circle', { cx: x, cy: y - 4, r: 4, ...mark });
    w.leaf('path', { d: w.path().moveTo(x - 6, y + 8).curveTo(x - 6, y + 2, x + 6, y + 2, x + 6, y + 8).done(), ...mark });
  } else if (subtype === 'service') {
    for (const r of [5, 2]) w.leaf('circle', { cx: x, cy: y, r, ...mark });
    for (const sign of [-1, 1]) {
      line(0, 5 * sign, 0, 7 * sign);
      line(5 * sign, 0, 7 * sign, 0);
    }
  } else if (subtype === 'script') {
    w.leaf('rect', { x: x - 5, y: y - 6, width: 10, height: 12, rx: 1, ...mark });
    for (const dy of [-2, 1, 4]) line(-3, dy, dy === 4 ? 1 : 3, dy);
  } else if (subtype === 'send' || subtype === 'receive') {
    w.leaf('rect', { x: x - 6, y: y - 5, width: 12, height: 9, rx: 1, ...mark });
    w.leaf('polyline', { points: [x - 6, y - 5, x, y, x + 6, y - 5], ...mark });
  }
}

function drawNode(w: Writer, p: Palette, node: BpmnNode, box: BpmnLayoutNode) {
  const { x, y, width, height } = box;
  const left = x - width / 2, top = y - height / 2;
  const shape = { fill: p.fill, stroke: p.border, 'stroke-width': 1.5 };
  const text = node.label ?? '';
  w.open('g', { 'data-id': node.id, 'data-ast': `${node.kind}:${node.id}`, 'aria-label': text });
  if (node.kind === 'event') {
    const end = node.position === 'end', start = node.position === 'start';
    const cls = end ? 'bpmn-event-end' : 'bpmn-event';
    w.leaf('circle', { cx: x, cy: y, r: EVENT_RADIUS, class: cls, ...shape, 'stroke-width': end ? 3 : 2 });
    w.leaf('circle', {
      cx: x, cy: y, r: start ? EVENT_START_INNER_RADIUS : end ? EVENT_END_INNER_RADIUS : EVENT_INTERMEDIATE_INNER_RADIUS,
      class: start ? 'bpmn-event-start-inner' : cls, fill: start ? p.border : 'none',
      opacity: start ? 0.25 : 1, stroke: start ? 'none' : p.border, 'stroke-width': end ? 3 : 1.5,
    });
    label(w, p, text, x, y + 31);
  } else if (node.kind === 'gateway') {
    const h = GATEWAY_HALF;
    w.leaf('polygon', { points: [x, y - h, x + h, y, x, y + h, x - h, y], class: 'bpmn-gateway', ...shape });
    const mark = { class: 'bpmn-gateway-marker', stroke: p.ink, 'stroke-width': 2, 'stroke-linecap': 'round' } as const;
    if (node.subtype === 'xor') {
      for (const sign of [-1, 1]) w.leaf('line', { x1: x - 8, y1: y - sign * 8, x2: x + 8, y2: y + sign * 8, ...mark });
    } else if (node.subtype === 'or') {
      w.leaf('circle', { cx: x, cy: y, r: 10, ...mark, class: 'bpmn-gateway-or-marker', fill: 'none' });
    } else {
      w.leaf('line', { x1: x, y1: y - 10, x2: x, y2: y + 10, ...mark });
      w.leaf('line', { x1: x - 10, y1: y, x2: x + 10, y2: y, ...mark });
    }
    label(w, p, text, x, y + h + 14);
  } else if (node.kind === 'note') {
    const right = left + width, bottom = top + height;
    w.leaf('path', { d: w.path().moveTo(left, top).lineTo(right - 12, top).lineTo(right, top + 12)
      .lineTo(right, bottom).lineTo(left, bottom).close().done(), class: 'bpmn-annotation', ...shape });
    w.leaf('path', { d: w.path().moveTo(right - 12, top).lineTo(right - 12, top + 12).lineTo(right, top + 12).done(),
      class: 'bpmn-annotation-fold', ...shape, fill: 'none' });
    label(w, p, truncateLabel(text), x, y, 'task');
  } else {
    w.leaf('rect', { x: left, y: top, width, height, rx: TASK_RX, class: 'bpmn-task', ...shape });
    if (node.kind === 'subprocess') {
      const cy = top + height - 9;
      const mark = { class: 'bpmn-subprocess-marker', stroke: p.ink, 'stroke-width': 1.5 };
      w.leaf('line', { x1: x - 5, y1: cy, x2: x + 5, y2: cy, ...mark });
      w.leaf('line', { x1: x, y1: cy - 5, x2: x, y2: cy + 5, ...mark });
    } else {
      taskMark(w, node.subtype, left + TASK_MARKER_OFFSET_X, top + TASK_MARKER_OFFSET_Y, p);
    }
    label(w, p, truncateLabel(text), x, y - (node.kind === 'subprocess' ? 3 : 0), 'task');
  }
  w.close();
}

function drawFlow(w: Writer, p: Palette, flow: BpmnFlow, points: Point[], from: BpmnLayoutNode, to: BpmnLayoutNode, kinds: Map<string, BpmnNode['kind']>) {
  // Routed returns already start and end on shape boundaries.
  const routed = points.length > 2;
  const direction = (a: Point, b: Point) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  };
  const first = direction(points[0], points[1]);
  const last = direction(points[points.length - 2], points[points.length - 1]);
  function boundary(n: BpmnLayoutNode, sign: number): Point {
    const kind = kinds.get(n.id);
    const radius = kind === 'event' ? EVENT_RADIUS
      : kind === 'gateway' ? GATEWAY_HALF / (Math.abs(first.x) + Math.abs(first.y))
      : Math.min(n.width / Math.abs(first.x), n.height / Math.abs(first.y)) / 2;
    return { x: n.x + sign * first.x * radius, y: n.y + sign * first.y * radius };
  }
  if (!routed && !first.x && !first.y) return;
  const route = routed ? points : [boundary(from, 1), boundary(to, -1)];
  const a = route[0], b = route[route.length - 1];
  const association = flow.kind === 'association', message = flow.kind === 'message';
  const line = { class: association ? 'bpmn-flow--association' : `bpmn-flow-${flow.kind}`,
    stroke: p.line, 'stroke-width': 1.8, fill: 'none' } as const;
  w.open('g', { 'data-id': flow.id, 'data-ast': `${flow.kind}:${flow.id}` });
  if (association || message) {
    // Distinct short association dashes and long message dashes. Bound work on long edges.
    const path = w.path();
    for (let i = 1; i < route.length; i++) {
      const s = route[i - 1], e = route[i], unit = direction(s, e);
      const length = Math.hypot(e.x - s.x, e.y - s.y);
      const step = Math.max(message ? 10 : 5, length / 512);
      for (let j = 0; j * step < length; j++) {
        const start = j * step, end = Math.min(length, start + step * (message ? 0.6 : 0.4));
        path.moveTo(s.x + unit.x * start, s.y + unit.y * start).lineTo(s.x + unit.x * end, s.y + unit.y * end);
      }
    }
    w.leaf('path', { d: path.done(), ...line });
  } else if (routed) {
    w.leaf('polyline', { points: route.flatMap(point => [point.x, point.y]), ...line });
  } else {
    w.leaf('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, ...line });
  }
  if (!association) {
    const x = b.x - last.x * 11, y = b.y - last.y * 11;
    w.leaf('polygon', {
      points: [x + last.y * 4, y - last.x * 4, b.x, b.y, x - last.y * 4, y + last.x * 4],
      class: message ? 'bpmn-arrow-open' : 'bpmn-arrow', stroke: p.line, fill: message ? p.fill : p.line,
    });
  }
  if (flow.kind === 'default') {
    const x = a.x + 8 * first.x, y = a.y + 8 * first.y;
    const dx = 3 * first.x - 6 * first.y, dy = 3 * first.y + 6 * first.x;
    w.leaf('line', { x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy, class: 'bpmn-slash', stroke: p.line, 'stroke-width': 2 });
  }
  if (flow.label) {
    const s = route[route.length / 2 - 1], e = route[route.length / 2];
    label(w, p, flow.label, (s.x + e.x) / 2, (s.y + e.y) / 2 - 9, 'flow');
  }
  w.close();
}

const draw: Plugin['render'] = (model, layout, ctx, w) => {
  const p = palette(ctx.theme);
  // Horizontal participant names remain readable without rotating text or adding a DOM dependency.
  const extra = layout.pools.reduce((width, pool) => Math.max(width, pool.label.length * 8 + 16 - pool.headerWidth), 0);
  const top = layout.hasPools ? -40 : Math.min(-70, ...layout.nodes.map(n => n.y - 75));
  const bottom = layout.hasPools ? layout.height + 40 : Math.max(70, ...layout.nodes.map(n => n.y + 75));
  const width = layout.width + extra + 40, height = bottom - top;
  const titleId = `${ctx.idPrefix}-title`, descId = `${ctx.idPrefix}-desc`;
  w.open('svg', {
    xmlns: 'http://www.w3.org/2000/svg', id: ctx.rootId, 'data-mermaid-version': ctx.version,
    viewBox: [-extra - 20, top, width, height], width, height, preserveAspectRatio: 'xMidYMid meet',
    role: 'img', 'aria-labelledby': titleId, 'aria-describedby': descId, style: ctx.theme.rootStyleText(),
  });
  w.open('title', { id: titleId });
  w.text(model.title);
  w.close();
  w.open('desc', { id: descId });
  w.text(model.description || `${model.nodes.length} process steps and ${model.flows.length} connections.`);
  w.close();
  for (const band of [...layout.pools, ...layout.lanes]) {
    const lane = 'poolId' in band;
    const x = band.x - (lane ? 0 : extra), y = band.y;
    const header = band.headerWidth + (lane ? 0 : extra);
    const cls = lane ? 'bpmn-lane' : 'bpmn-pool';
    w.open('g', { 'data-id': band.id, 'data-ast': `${lane ? 'lane' : 'pool'}:${band.id}` });
    w.leaf('rect', { x, y, width: band.width + (lane ? 0 : extra), height: band.height,
      class: cls, fill: 'none', stroke: p.border, 'stroke-width': lane ? 1 : 1.5 });
    w.leaf('rect', { x, y, width: header, height: band.height, class: `${cls}-header`,
      fill: p.header, stroke: p.border, opacity: lane ? 0.4 : 0.7 });
    label(w, p, band.label, x + header / 2, y + band.height / 2, lane ? 'node' : 'pool');
    w.close();
  }
  const kinds = new Map(model.nodes.map(node => [node.id, node.kind]));
  const boxes = new Map(layout.nodes.map(box => [box.id, box]));
  const edges = new Map(layout.edges.map(edge => [`${edge.from}:${edge.to}`, edge.points]));
  for (const flow of model.flows) {
    const from = boxes.get(flow.source), to = boxes.get(flow.target);
    const points = edges.get(`${flow.source}:${flow.target}`);
    if (from && to && points) drawFlow(w, p, flow, points, from, to, kinds);
  }
  for (const node of model.nodes) {
    const box = boxes.get(node.id);
    if (box) drawNode(w, p, node, box);
  }
  w.close();
};

// A stable, line-oriented process view for terminal output, reviews and diffs.
function textView(model: Model): string {
  const pools = new Map(model.pools.map(pool => [pool.id, pool.label]));
  const lanes = new Map(model.lanes.map(lane => [`${lane.poolId}:${lane.id}`, lane.label]));
  const lines = [model.title];
  if (model.description) lines.push(model.description);
  for (const node of model.nodes) {
    const role = [node.poolId && pools.get(node.poolId), node.laneId && lanes.get(`${node.poolId}:${node.laneId}`)]
      .filter(Boolean).join(' / ');
    const kind = node.position ?? node.subtype ?? node.kind;
    lines.push(`[${node.id}] ${role ? role + ' | ' : ''}${kind} | ${node.label || node.id}`);
  }
  const arrows = { sequence: '-->', conditional: '-->', default: '==>', message: '~~>', association: '---' };
  for (const flow of model.flows) {
    lines.push(`[${flow.source}] ${arrows[flow.kind]} [${flow.target}]${flow.label ? ' ' + flow.label : ''}`);
  }
  return lines.map(line => line.trimEnd()).join('\n');
}

export const bpmnPlugin: Plugin = {
  kind: 'diagram',
  id: DETECTOR_KEY,
  detector: detect,
  layoutKind: 'custom',
  formats: ['svg', 'ascii'],
  parse: parseDiagram,
  layout: layoutModel,
  render: draw,
  ascii: textView,
};

export default bpmnPlugin;
