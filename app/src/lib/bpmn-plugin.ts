/** DOM-free Mermaid 13 plugin. The host owns output escaping and the theme. */
import type { DiagramPlugin } from 'mermaid';
import { DETECTOR_KEY, detect } from './bpmn-detector.js';
import { BpmnDb, parse, ParseError } from './bpmn-parser.js';
import type { BpmnNode, BpmnFlow, BpmnPool, BpmnLane } from './bpmn-db.js';
import { layoutGraph, CELL_METRICS } from './bpmn-layout.js';
import type { BpmnLayout, BpmnLayoutEdge, BpmnLayoutNode, TextLayout } from './bpmn-layout.js';
import {
  EVENT_RADIUS, EVENT_INTERMEDIATE_INNER_RADIUS, EVENT_STROKE, GATEWAY_HALF, TASK_RX,
  TASK_MARKER_OFFSET_X, TASK_MARKER_OFFSET_Y, SUBPROCESS_MARKER_HALF, LABEL_FONT_SIZE,
  SMALL_FONT_SIZE, POOL_LABEL_FONT_SIZE, ARROW_LENGTH, MESSAGE_START_RADIUS, FLOW_LABEL_PAD,
  traceRoute, dashRoute, arrowHead, defaultSlash, messageStart,
} from './bpmn-shapes.js';
import { drawText } from './bpmn-text.js';
import { findUndefinedNodeRefs } from './bpmn-validate.js';

export const MERMAID_VERSION_TARGET = '13.0.0';

/** Accessible name of a diagram whose source sets no accTitle. */
const DEFAULT_TITLE = 'BPMN Diagram';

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
    // An arrow to nowhere is not drawn, so the picture would lack a path and look complete.
    for (const { code, message, line } of findUndefinedNodeRefs(db)) {
      diagnostics.push({ severity: 'error', code, message: `Line ${line}: ${message}`, range: lineRange(line) });
    }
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
    title: db.getAccTitle() || DEFAULT_TITLE, description: db.getAccDescription() ?? '',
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


type Context = Parameters<Plugin['render']>[2];

function toDb(model: Model): BpmnDb {
  const db = new BpmnDb();
  model.nodes.forEach(node => db.addNode(node));
  model.flows.forEach(flow => db.addFlow(flow));
  model.pools.forEach(pool => db.addPool(pool));
  model.lanes.forEach(lane => db.addLane(lane));
  return db;
}

// The host measures text with the render's own font, so wrapping matches what is drawn.
function layoutModel(model: Model, ctx: Context): BpmnLayout {
  const family = ctx.theme.value('fontFamily');
  const measure = (text: string, size: number, bold?: boolean) =>
    ctx.measurer.width(text, { family, size, weight: bold ? 700 : 400 }, 0);
  return layoutGraph(toDb(model), ctx.units.id === 'cell' ? { ...CELL_METRICS, measure } : { measure });
}

function palette(theme: Theme) {
  return {
    fill: theme.color('mainBkg'), border: theme.color('nodeBorder'),
    line: theme.color('lineColor'), text: theme.color('textColor'),
    ink: theme.color('primaryTextColor'), header: theme.color('clusterBkg'),
    paper: theme.color('background'), note: theme.color('noteBkgColor'),
    noteLine: theme.color('noteBorderColor'), font: theme.font(),
  };
}
type Palette = ReturnType<typeof palette>;
type Attrs = NonNullable<Parameters<Writer['leaf']>[1]>;

/** Distance from the middle of a line box to its baseline, for the render's font. */
function baselineShift(ctx: Context, size: number, bold = false): number {
  const metrics = ctx.measurer.metrics({ family: ctx.theme.value('fontFamily'), size, weight: bold ? 700 : 400 });
  return (metrics.ascent - metrics.descent) / 2;
}

function label(w: Writer, ctx: Context, block: TextLayout, size: number, attrs: Attrs, bold = false) {
  if (block.lines.length === 0) return;
  const first = block.y - ((block.lines.length - 1) * block.lineHeight) / 2 + baselineShift(ctx, size, bold);
  const base = { 'text-anchor': block.anchor, 'font-size': size, 'font-weight': bold ? 'bold' as const : undefined, ...attrs };
  if (block.lines.length === 1) {
    w.open('text', { x: block.x, y: first, ...base });
    w.text(block.lines[0]);
  } else {
    w.open('text', base);
    block.lines.forEach((line, i) => {
      w.open('tspan', { x: block.x, y: first + i * block.lineHeight });
      w.text(line);
      w.close();
    });
  }
  w.close();
}

function taskMark(w: Writer, subtype: string | undefined, x: number, y: number, p: Palette) {
  if (!subtype) return;
  const mark = { class: 'bpmn-task-marker', stroke: p.ink, fill: 'none', 'stroke-width': 1.3 } as const;
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    w.leaf('line', { x1: x + x1, y1: y + y1, x2: x + x2, y2: y + y2, ...mark });
  if (subtype === 'user') {
    w.leaf('circle', { cx: x, cy: y - 3.5, r: 3.5, ...mark });
    w.leaf('path', { d: w.path().moveTo(x - 6.5, y + 7).curveTo(x - 6.5, y + 1, x + 6.5, y + 1, x + 6.5, y + 7).done(), ...mark });
  } else if (subtype === 'service') {
    for (const r of [4.5, 1.8]) w.leaf('circle', { cx: x, cy: y, r, ...mark });
    for (let i = 0; i < 8; i++) {
      const c = Math.cos((i * Math.PI) / 4), s = Math.sin((i * Math.PI) / 4);
      line(c * 4.5, s * 4.5, c * 7, s * 7);
    }
  } else if (subtype === 'script') {
    w.leaf('rect', { x: x - 5, y: y - 6.5, width: 10, height: 13, rx: 1.5, ...mark });
    for (const dy of [-3, 0, 3]) line(-2.5, dy, dy === 3 ? 0.5 : 2.5, dy);
  } else if (subtype === 'send' || subtype === 'receive') {
    // BPMN fills the envelope of a send task and leaves the receive envelope open.
    const sent = subtype === 'send';
    w.leaf('rect', { x: x - 7, y: y - 5, width: 14, height: 10, rx: 1, ...mark, fill: sent ? p.ink : 'none' });
    w.leaf('polyline', { points: [x - 7, y - 5, x, y + 0.5, x + 7, y - 5], ...mark, stroke: sent ? p.fill : p.ink });
  }
}

function drawNode(w: Writer, ctx: Context, p: Palette, node: BpmnNode, box: BpmnLayoutNode) {
  const { x, y, width, height } = box;
  const left = x - width / 2, top = y - height / 2;
  const shape = { fill: p.fill, stroke: p.border, 'stroke-width': 1.5 };
  const outer = { class: 'bpmn-text', fill: p.text };
  const inner = { class: 'bpmn-text', fill: p.ink };
  w.open('g', { 'data-id': node.id, 'data-ast': `${node.kind}:${node.id}`, 'aria-label': node.label ?? '' });
  if (node.kind === 'event') {
    const position = node.position ?? 'start';
    w.outline('node', 'circle', {
      cx: x, cy: y, r: EVENT_RADIUS, class: position === 'end' ? 'bpmn-event-end' : 'bpmn-event',
      ...shape, 'stroke-width': EVENT_STROKE[position],
    });
    if (position === 'intermediate') {
      w.leaf('circle', { cx: x, cy: y, r: EVENT_INTERMEDIATE_INNER_RADIUS, class: 'bpmn-event-inner',
        fill: 'none', stroke: p.border, 'stroke-width': EVENT_STROKE.intermediate });
    }
    label(w, ctx, box.label, SMALL_FONT_SIZE, outer);
  } else if (node.kind === 'gateway') {
    const h = GATEWAY_HALF;
    w.outline('node', 'polygon', { points: [x, y - h, x + h, y, x, y + h, x - h, y], class: 'bpmn-gateway', ...shape });
    const mark = { class: 'bpmn-gateway-marker', stroke: p.ink, 'stroke-width': 2.4, 'stroke-linecap': 'round' } as const;
    if (node.subtype === 'xor') {
      for (const sign of [-1, 1]) w.leaf('line', { x1: x - 6.5, y1: y - sign * 6.5, x2: x + 6.5, y2: y + sign * 6.5, ...mark });
    } else if (node.subtype === 'or') {
      w.leaf('circle', { cx: x, cy: y, r: 9, ...mark, class: 'bpmn-gateway-or-marker', fill: 'none' });
    } else {
      w.leaf('line', { x1: x, y1: y - 10, x2: x, y2: y + 10, ...mark });
      w.leaf('line', { x1: x - 10, y1: y, x2: x + 10, y2: y, ...mark });
    }
    label(w, ctx, box.label, SMALL_FONT_SIZE, outer);
  } else if (node.kind === 'note') {
    // BPMN text annotation: an open bracket on the left of the text.
    w.leaf('rect', { x: left, y: top, width, height, class: 'bpmn-annotation-body', fill: p.note, opacity: 0.35 });
    w.outline('node', 'path', { d: w.path().moveTo(left + 9, top).lineTo(left, top).lineTo(left, top + height)
      .lineTo(left + 9, top + height).done(), class: 'bpmn-annotation', fill: 'none', stroke: p.noteLine, 'stroke-width': 1.5 });
    label(w, ctx, box.label, LABEL_FONT_SIZE, inner);
  } else {
    w.outline('node', 'rect', { x: left, y: top, width, height, rx: TASK_RX, class: 'bpmn-task', ...shape,
      'stroke-width': node.kind === 'call' ? 3.5 : 1.5 });
    if (node.kind === 'subprocess') {
      const m = SUBPROCESS_MARKER_HALF, cy = top + height - m - 3;
      const mark = { class: 'bpmn-subprocess-marker', stroke: p.ink, 'stroke-width': 1.3, fill: 'none' } as const;
      w.leaf('rect', { x: x - m, y: cy - m, width: 2 * m, height: 2 * m, rx: 1, ...mark });
      w.leaf('line', { x1: x - 3.5, y1: cy, x2: x + 3.5, y2: cy, ...mark });
      w.leaf('line', { x1: x, y1: cy - 3.5, x2: x, y2: cy + 3.5, ...mark });
    } else {
      taskMark(w, node.subtype, left + TASK_MARKER_OFFSET_X, top + TASK_MARKER_OFFSET_Y, p);
    }
    label(w, ctx, box.label, LABEL_FONT_SIZE, inner);
  }
  w.close();
}

function drawFlow(w: Writer, p: Palette, flow: BpmnFlow, edge: BpmnLayoutEdge) {
  const { points } = edge;
  if (points.length < 2) return;
  const association = flow.kind === 'association', message = flow.kind === 'message';
  const path = w.path();
  // The line stops at the base of the arrowhead, so a thick stroke never shows past the tip.
  // Dashes are drawn as path segments: the writer accepts no free-form dash pattern.
  if (association) dashRoute(points, path, 1.5, 4);
  else if (message) dashRoute(points, path, 7, 4, 2 * MESSAGE_START_RADIUS, ARROW_LENGTH - 1);
  else traceRoute(points, path, undefined, 0, ARROW_LENGTH - 1);
  w.open('g', { 'data-id': flow.id, 'data-ast': `${flow.kind}:${flow.id}` });
  w.outline('edge', 'path', {
    d: path.done(), class: association ? 'bpmn-flow--association' : `bpmn-flow-${flow.kind}`,
    stroke: p.line, 'stroke-width': association ? 1.5 : 1.6, fill: 'none', 'stroke-linejoin': 'round',
    'stroke-linecap': association ? 'round' : undefined,
  });
  if (!association) {
    w.leaf('polygon', {
      points: arrowHead(points), class: message ? 'bpmn-arrow-open' : 'bpmn-arrow',
      stroke: p.line, 'stroke-width': 1.2, 'stroke-linejoin': 'round', fill: message ? p.paper : p.line,
    });
  }
  if (message) {
    const c = messageStart(points);
    w.leaf('circle', { cx: c.x, cy: c.y, r: MESSAGE_START_RADIUS, class: 'bpmn-message-start',
      stroke: p.line, 'stroke-width': 1.2, fill: p.paper });
  }
  if (flow.kind === 'default') {
    const [x1, y1, x2, y2] = defaultSlash(points);
    w.leaf('line', { x1, y1, x2, y2, class: 'bpmn-slash', stroke: p.line, 'stroke-width': 1.6, 'stroke-linecap': 'round' });
  }
  w.close();
}

function drawFlowLabel(w: Writer, ctx: Context, p: Palette, flow: BpmnFlow, block: TextLayout) {
  const family = ctx.theme.value('fontFamily');
  const widest = Math.max(...block.lines.map(line => ctx.measurer.width(line, { family, size: SMALL_FONT_SIZE, weight: 400 }, 0)));
  const height = block.lines.length * block.lineHeight;
  w.open('g', { 'data-id': `${flow.id}-label`, class: 'bpmn-edge-label' });
  w.leaf('rect', {
    x: (block.anchor === 'middle' ? block.x - widest / 2 : block.anchor === 'end' ? block.x - widest : block.x) - FLOW_LABEL_PAD,
    y: block.y - height / 2, width: widest + 2 * FLOW_LABEL_PAD, height,
    rx: 3, class: 'bpmn-edge-label-box', fill: p.paper, opacity: 0.86,
  });
  label(w, ctx, block, SMALL_FONT_SIZE, { class: 'bpmn-text-muted', fill: p.text });
  w.close();
}

const draw: Plugin['render'] = (model, layout, ctx, w) => {
  // Read every color before the root is opened, so the root declares each alias.
  const p = palette(ctx.theme);
  const width = Math.ceil(layout.width), height = Math.ceil(layout.height);
  const titleId = `${ctx.idPrefix}-title`, descId = `${ctx.idPrefix}-desc`;
  w.open('svg', {
    xmlns: 'http://www.w3.org/2000/svg', id: ctx.rootId, class: 'mermaid mermaid-bpmn',
    'data-mermaid-version': ctx.version, viewBox: [0, 0, width, height], width, height,
    preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-roledescription': 'bpmn',
    'aria-labelledby': titleId, 'aria-describedby': descId, 'font-family': p.font,
    style: ctx.theme.rootStyleText(),
  });
  w.open('title', { id: titleId });
  w.text(model.title);
  w.close();
  w.open('desc', { id: descId });
  w.text(model.description || `${model.nodes.length} process steps and ${model.flows.length} connections.`);
  w.close();

  for (const band of [...layout.pools, ...layout.lanes]) {
    const lane = 'poolId' in band;
    const cls = lane ? 'bpmn-lane' : 'bpmn-pool';
    const cx = band.x + band.headerWidth / 2, cy = band.y + band.height / 2;
    w.open('g', { 'data-id': band.id, 'data-ast': `${lane ? 'lane' : 'pool'}:${band.id}`, 'aria-label': band.label });
    w.leaf('rect', { x: band.x, y: band.y, width: band.headerWidth, height: band.height, class: `${cls}-header`,
      fill: p.header, opacity: lane ? 0.45 : 0.9 });
    w.outline('group', 'rect', { x: band.x, y: band.y, width: band.width, height: band.height,
      class: cls, fill: 'none', stroke: p.border, 'stroke-width': lane ? 1 : 1.5 });
    if (!lane) w.leaf('line', { x1: band.x + band.headerWidth, y1: band.y, x2: band.x + band.headerWidth, y2: band.y + band.height,
      class: 'bpmn-pool-rule', stroke: p.border, 'stroke-width': 1.5 });
    // Participant names read bottom to top, as BPMN draws horizontal pools.
    label(w, ctx, { lines: band.lines, x: cx, y: cy, lineHeight: LABEL_FONT_SIZE + 3, anchor: 'middle' },
      lane ? LABEL_FONT_SIZE : POOL_LABEL_FONT_SIZE,
      { class: lane ? 'bpmn-text' : 'bpmn-text-label', fill: p.text, transform: `rotate(-90 ${cx} ${cy})` as Attrs['transform'] },
      !lane);
    w.close();
  }

  const flows = new Map(model.flows.map(flow => [flow.id, flow]));
  const nodes = new Map(model.nodes.map(node => [node.id, node]));
  for (const edge of layout.edges) {
    const flow = flows.get(edge.id);
    if (flow) drawFlow(w, p, flow, edge);
  }
  for (const box of layout.nodes) {
    const node = nodes.get(box.id);
    if (node) drawNode(w, ctx, p, node, box);
  }
  for (const edge of layout.edges) {
    const flow = flows.get(edge.id);
    if (flow && edge.label) drawFlowLabel(w, ctx, p, flow, edge.label);
  }
  w.close();
};

// The same model as a drawing in character cells, for terminals, reviews and diffs.
// Only a title the author wrote is printed above it.
const text: NonNullable<Plugin['ascii']> = (model, layout, ctx) => drawText(model, layout, {
  title: ctx.title ?? (model.title === DEFAULT_TITLE ? undefined : model.title),
  ascii: (ctx.config as { ascii?: { charset?: string } }).ascii?.charset === 'ascii',
});

export const bpmnPlugin: Plugin = {
  kind: 'diagram',
  id: DETECTOR_KEY,
  detector: detect,
  layoutKind: 'custom',
  formats: ['svg', 'ascii'],
  parse: parseDiagram,
  layout: layoutModel,
  render: draw,
  ascii: text,
};

export default bpmnPlugin;
