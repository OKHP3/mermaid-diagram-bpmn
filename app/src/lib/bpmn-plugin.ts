/**
 * bpmn-plugin.ts
 *
 * The bpmn-beta diagram type for Mermaid 13.
 *
 * Every stage is pure and needs no DOM: it runs in a page, a worker, Node and
 * the `mermaid` command line. The model is plain data that can cross a worker
 * boundary. The host escapes all text and owns the theme.
 */

import type { DiagramPlugin } from 'mermaid';
import { DETECTOR_KEY, detect } from './bpmn-detector.js';
import { BpmnDb, closest, parseSource } from './bpmn-parser.js';
import type { BpmnFlow, BpmnGroup, BpmnLane, BpmnNode, BpmnPool } from './bpmn-db.js';
import { layoutGraph } from './bpmn-layout.js';
import type { BpmnLayout } from './bpmn-layout.js';
import { PAINT, buildScene, nodeName } from './bpmn-scene.js';
import type { Ink, Prim, SceneItem } from './bpmn-scene.js';
import { validate } from './bpmn-validate.js';

export const MERMAID_VERSION_TARGET = '13.0.0';

/** What the parser hands to the layout and the renderer. */
export interface BpmnModel {
  nodes: BpmnNode[];
  flows: BpmnFlow[];
  pools: BpmnPool[];
  lanes: BpmnLane[];
  groups: BpmnGroup[];
  title: string;
  accTitle: string;
  accDescr: string;
}

/** Options under `config: bpmn:` in front matter or `initialize({ bpmn })`. */
export interface BpmnConfig {
  /** Font size of element labels in pixels. Defaults to the theme's. */
  fontSize?: number;
  /** Clear space between rows. */
  nodeSpacing?: number;
  /** Clear space between columns. */
  rankSpacing?: number;
  /** Scale down to the container's width. */
  useMaxWidth?: boolean;
}

type Plugin = DiagramPlugin<BpmnModel, BpmnLayout>;
type Context = Parameters<Plugin['render']>[2];
type Writer = Parameters<Plugin['render']>[3];
type Theme = Context['theme'];
type Attributes = NonNullable<Parameters<Writer['leaf']>[1]>;
type Parsed = Exclude<ReturnType<Plugin['parse']>, { lean: true }>;

// ── Parse ─────────────────────────────────────────────────────────────────────

const parseDiagram: Plugin['parse'] = (source, { preprocessed, limits }) => {
  const bodyStart = preprocessed.bodyStart;
  const whole = { start: bodyStart, end: source.length };
  // Blank the preamble without moving any offset or line number.
  const { db, issues, symbols, spans } = parseSource(source.slice(0, bodyStart).replace(/[^\r\n]/g, ' ') + source.slice(bodyStart));
  const diagnostics: Parsed['diagnostics'] = issues.map(({ severity, code, message, start, end }) => ({
    severity, code, message, range: { start, end },
  }));

  const nodes = new Set(db.getNodes().map(node => node.id));
  const pools = new Set(db.getPools().filter(pool => !pool.implicit).map(pool => pool.id));
  const spanOf = new Map(spans.map(span => [span.id, span]));
  for (const symbol of symbols) {
    if (symbol.role === 'ref' && !nodes.has(symbol.name) && pools.has(symbol.name)) symbol.kind = 'pool';
  }
  // Checks on a text that did not parse would only repeat its errors.
  if (!diagnostics.some(entry => entry.severity === 'error')) {
    for (const problem of validate(db)) {
      const span = spanOf.get(problem.flowId ?? problem.nodeId ?? '');
      // Style advice belongs in the workbench, not in a host's warnings.
      if (problem.code === 'UNBALANCED_GATEWAY' || problem.code === 'ORPHAN_NODE') continue;
      const missing = problem.missingId;
      const reference = missing !== undefined && span
        ? symbols.find(symbol => symbol.role === 'ref' && symbol.name === missing && symbol.start >= span.start && symbol.end <= span.end)
        : undefined;
      const guess = missing !== undefined ? closest(missing, [...nodes, ...pools]) : undefined;
      diagnostics.push({
        severity: missing !== undefined ? 'error' : 'warning', code: problem.code,
        message: guess ? `${problem.message} Did you mean ${guess}?` : problem.message,
        range: reference ? { start: reference.start, end: reference.end } : span ? { start: span.start, end: span.end } : whole,
      });
    }
  }

  const model: BpmnModel = {
    nodes: db.getNodes(), flows: db.getFlows(), pools: db.getPools(), lanes: db.getLanes(), groups: db.getGroups(),
    title: String(preprocessed.frontMatter?.title ?? '') || db.getDiagramTitle(),
    accTitle: db.getAccTitle() ?? '', accDescr: db.getAccDescription() ?? '',
  };
  const size = model.nodes.length + model.pools.length + model.lanes.length;
  if (limits && size > limits.maxNodes) {
    diagnostics.push({ severity: 'error', code: 'NODE_LIMIT', message: `BPMN exceeds the host limit of ${limits.maxNodes} nodes.`, range: whole });
  }
  if (limits && model.flows.length > limits.maxEdges) {
    diagnostics.push({ severity: 'error', code: 'EDGE_LIMIT', message: `BPMN exceeds the host limit of ${limits.maxEdges} flows.`, range: whole });
  }

  const children = spans
    .map(({ id, type, start, end }) => ({ id: `${type}:${id}`, type, range: { start, end } }))
    .sort((a, b) => a.range.start - b.range.start);
  return {
    model, diagnostics, edgeCount: model.flows.length,
    symbols: symbols.map(({ name, kind, role, start, end }) => ({ name, kind, role, range: { start, end } })),
    ast: { id: 'bpmn', type: 'bpmn', range: whole, children },
    statements: children.map(child => ({ kind: child.type, range: child.range })),
  };
};

/** Rebuilds the store from the model, which may have crossed a worker boundary. */
function storeOf(model: BpmnModel): BpmnDb {
  const db = new BpmnDb();
  model.nodes.forEach(node => db.addNode(node));
  model.flows.forEach(flow => db.addFlow(flow));
  model.pools.forEach(pool => db.addPool(pool));
  model.lanes.forEach(lane => db.addLane(lane));
  model.groups.forEach(group => db.addGroup(group));
  db.setDiagramTitle(model.title);
  return db;
}

// ── Layout ────────────────────────────────────────────────────────────────────

const positive = (value: unknown): number | undefined =>
  (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined);
const configOf = (ctx: Context): BpmnConfig => (ctx.config as { bpmn?: BpmnConfig }).bpmn ?? {};

/** Element labels are a little smaller than the theme's body text, as in other BPMN tools. */
function fontSizeOf(ctx: Context): number {
  const size = positive(configOf(ctx).fontSize) ?? parseFloat(String(ctx.theme.value('fontSize'))) * (13 / 14);
  return Math.min(40, Math.max(6, size || 13));
}

const layoutModel: NonNullable<Plugin['layout']> = (model, ctx) => {
  const config = configOf(ctx);
  const family = ctx.theme.value('fontFamily');
  return layoutGraph(storeOf(model), {
    measure: (text, size, bold) => ctx.measurer.width(text, { family, size, weight: bold ? 700 : 400 }, 0),
    fontSize: fontSizeOf(ctx),
    nodeSpacing: positive(config.nodeSpacing),
    rankSpacing: positive(config.rankSpacing),
  });
};

// ── Render ────────────────────────────────────────────────────────────────────

/** The same theme variables that Mermaid's own flowcharts use, so BPMN looks native. */
const inksOf = (theme: Theme) => ({
  none: 'none' as const, node: theme.color('mainBkg'), border: theme.color('nodeBorder'), accent: theme.color('nodeBorder'),
  ink: theme.color('nodeTextColor'), line: theme.color('lineColor'), text: theme.color('textColor'),
  frame: theme.color('clusterBorder'), header: theme.color('clusterBkg'), chip: theme.color('edgeLabelBackground'),
}) satisfies Record<Ink, unknown>;

const ROLES: Readonly<Record<SceneItem['kind'], 'node' | 'group' | 'edge'>> = {
  title: 'node', pool: 'group', lane: 'group', group: 'group', flow: 'edge', node: 'node',
};

function draw(w: Writer, prim: Prim, inks: ReturnType<typeof inksOf>, k: number, kind: SceneItem['kind']) {
  const paint = PAINT[prim.cls];
  if (prim.tag === 'text') {
    const { lines, size, anchor, bold, turn } = prim;
    const single = lines.length === 1 ? lines[0] : undefined;
    w.open('text', {
      class: prim.cls, 'font-size': size, 'text-anchor': anchor, fill: inks[paint.fill ?? 'text'],
      'font-weight': bold ? 'bold' : undefined, x: single?.x, y: single?.y,
      // Numbers only, in the form the host's own `rotate` writes.
      transform: turn ? `rotate(-90,${+turn.x.toFixed(2)},${+turn.y.toFixed(2)})` as Attributes['transform'] : undefined,
    });
    if (single) w.text(single.text);
    else {
      for (const line of lines) {
        w.open('tspan', { x: line.x, y: line.y });
        w.text(line.text);
        w.close();
      }
    }
    w.close();
    return;
  }
  const attributes: Attributes = {
    class: prim.cls,
    fill: inks[paint.fill ?? 'none'],
    stroke: paint.stroke ? inks[paint.stroke] : undefined,
    'stroke-width': paint.width ? paint.width * k : undefined,
    'stroke-dasharray': paint.dash?.split(' ').map(part => +(Number(part) * k).toFixed(2)).join(',') as Attributes['stroke-dasharray'],
    'stroke-linecap': paint.round ? 'round' : undefined,
    'stroke-linejoin': paint.round ? 'round' : undefined,
    opacity: paint.opacity,
  };
  // An outline can be redrawn by the hand-drawn plugin. Markers and heads stay crisp.
  const role = /marker|arrow|chip|slash|condition|message-start|ring/.test(prim.cls) ? undefined : ROLES[kind];
  const put = (tag: 'circle' | 'rect' | 'polygon' | 'path', shape: Attributes) =>
    (role ? w.outline(role, tag, { ...shape, ...attributes }) : w.leaf(tag, { ...shape, ...attributes }));
  if (prim.tag === 'circle') put('circle', { cx: prim.cx, cy: prim.cy, r: prim.r });
  else if (prim.tag === 'rect') put('rect', { x: prim.x, y: prim.y, width: prim.width, height: prim.height, rx: prim.rx });
  else if (prim.tag === 'polygon') put('polygon', { points: prim.points });
  else {
    const path = w.path();
    for (const step of prim.d) {
      if (step[0] === 'M') path.moveTo(step[1], step[2]);
      else if (step[0] === 'L') path.lineTo(step[1], step[2]);
      else if (step[0] === 'Q') path.quadTo(step[1], step[2], step[3], step[4]);
      else if (step[0] === 'C') path.curveTo(step[1], step[2], step[3], step[4], step[5], step[6]);
      else if (step[0] === 'A') path.arcTo(step[1], step[2], step[3], step[4], step[5], step[6], step[7]);
      else path.close();
    }
    put('path', { d: path.done() });
  }
}

/** The host's rule for a style scope: the id itself when it is a plain name, else a hash of it. */
function styleScope(id: string): string {
  if (/^[A-Za-z_][\w-]{0,63}$/.test(id)) return id;
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  return `p-${(hash >>> 0).toString(36)}`;
}

/** The two palettes of `theme: 'auto'`, which follows the reader's light or dark setting. */
function autoSheet(scope: string, auto: NonNullable<ReturnType<Theme['autoDeclarations']>>) {
  const block = (values: Readonly<Record<string, string>>) =>
    `svg[data-p=${scope}]{${Object.entries(values).map(([name, value]) => `${name}:${value}`).join(';')}}`;
  return `${block(auto.light)}@media (prefers-color-scheme:dark){${block(auto.dark)}}` as Parameters<Writer['styleSheet']>[0];
}

const render: Plugin['render'] = (model, layout, ctx, w) => {
  // The root declares the theme variables read before it opens.
  const inks = inksOf(ctx.theme);
  const font = ctx.theme.font();
  const fontSize = fontSizeOf(ctx);
  const scene = buildScene(storeOf(model), layout, fontSize);
  const width = Math.ceil(scene.width);
  const height = Math.ceil(scene.height);
  const fluid = configOf(ctx).useMaxWidth !== false;
  const titleId = `${ctx.idPrefix}-title`;
  const descId = `${ctx.idPrefix}-desc`;
  const theme = ctx.theme.rootStyleText();
  const auto = ctx.theme.autoDeclarations();
  const scope = auto && styleScope(ctx.idPrefix);
  w.open('svg', {
    xmlns: 'http://www.w3.org/2000/svg', id: ctx.rootId, class: 'mermaid mermaid-bpmn',
    viewBox: [scene.x, scene.y, width, height], width: fluid ? '100%' as Attributes['width'] : width, height: fluid ? undefined : height,
    role: 'img', 'aria-roledescription': DETECTOR_KEY, 'aria-labelledby': titleId, 'aria-describedby': descId,
    'data-mermaid-version': ctx.version, 'data-p': scope, 'font-family': font,
    style: (fluid ? `max-width:${width}px;${theme}` : theme) as Attributes['style'],
  });
  if (auto && scope) w.styleSheet(autoSheet(scope, auto));
  w.open('title', { id: titleId });
  w.text(model.accTitle || model.title || 'BPMN diagram');
  w.close();
  w.open('desc', { id: descId });
  w.text(model.accDescr || `${model.nodes.length} process elements and ${model.flows.length} connections.`);
  w.close();
  const types = new Map(model.nodes.map(node => [node.id, node.kind as string]));
  const kinds = new Map(model.flows.map(flow => [flow.id, flow.kind as string]));
  for (const item of scene.items) {
    const type = item.kind === 'node' ? types.get(item.id) : item.kind === 'flow' ? kinds.get(item.id) : item.kind;
    w.open('g', { 'data-id': item.id, 'data-ast': item.kind === 'title' ? undefined : `${type}:${item.id}`, 'aria-label': item.name || undefined });
    for (const prim of item.prims) draw(w, prim, inks, fontSize / 13, item.kind);
    w.close();
  }
  w.close();
};

// ── Text output ───────────────────────────────────────────────────────────────

const ARROWS: Readonly<Record<BpmnFlow['kind'], string>> = {
  sequence: '-->', conditional: '-->', default: '==>', message: '~~>', association: '---',
};

/** A stable, line-oriented view for terminals, reviews and diffs. */
export function textView(model: BpmnModel): string {
  const pools = new Map(model.pools.filter(pool => !pool.implicit).map(pool => [pool.id, pool.label]));
  const lanes = new Map(model.lanes.map(lane => [`${lane.poolId}:${lane.id}`, lane.label]));
  const lines = [model.accTitle || model.title || 'BPMN diagram'];
  if (model.accDescr) lines.push(model.accDescr);
  const flat = (text: string) => text.replace(/\\n|<br\s*\/?>|\s+/gi, ' ').trim();
  for (const pool of model.pools) {
    if (!pool.implicit && !model.nodes.some(node => node.poolId === pool.id)) lines.push(`[${pool.id}] pool | ${flat(pool.label)}`);
  }
  for (const node of model.nodes) {
    const role = [node.poolId && pools.get(node.poolId), node.laneId && lanes.get(`${node.poolId}:${node.laneId}`)].filter(Boolean).join(' / ');
    const event = node.attachedTo ? 'boundary' : node.throwing ? 'throw' : node.position;
    const kind = node.kind === 'event' ? [event, node.subtype].filter(Boolean).join(':')
      : node.kind === 'data' && node.subtype ? `data:${node.subtype}` : node.subtype ?? node.kind;
    const place = node.attachedTo ? ` on [${node.attachedTo}]` : node.parentId ? ` in [${node.parentId}]` : '';
    lines.push(`[${node.id}] ${role ? `${role} | ` : ''}${kind}${place} | ${flat(node.label || node.id)}`);
  }
  for (const flow of model.flows) {
    const arrow = flow.directed ? '..>' : ARROWS[flow.kind];
    lines.push(`[${flow.source}] ${arrow} [${flow.target}]${flow.label ? ` ${flat(flow.label)}` : ''}`);
  }
  return lines.map(line => line.trimEnd()).join('\n');
}

// ── Plugin ────────────────────────────────────────────────────────────────────

export const bpmnPlugin: Plugin = {
  kind: 'diagram',
  id: DETECTOR_KEY,
  configSection: 'bpmn',
  configDefaults: { useMaxWidth: true },
  detector: detect,
  layoutKind: 'custom',
  formats: ['svg', 'ascii'],
  parse: parseDiagram,
  labels: model => [
    ...model.nodes.map(node => node.label ?? ''), ...model.pools.map(pool => pool.label),
    ...model.lanes.map(lane => lane.label), ...model.groups.map(group => group.label),
    ...model.flows.flatMap(flow => (flow.label ? [flow.label] : [])),
  ],
  layout: layoutModel,
  render,
  ascii: textView,
};

export { nodeName };
export default bpmnPlugin;
