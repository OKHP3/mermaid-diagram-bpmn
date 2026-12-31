/**
 * bpmn-plugin.ts
 *
 * The process-map diagram type for Mermaid 13. It also reads the first word it had until 0.3.0, bpmn-beta.
 *
 * Every stage is pure and needs no DOM: it runs in a page, a worker, Node and
 * the `mermaid` command line. The model is plain data that can cross a worker
 * boundary. The host escapes all text and owns the theme.
 */

import type { DiagramPlugin } from 'mermaid';
import { DETECTOR_KEY, detect } from './bpmn-detector.js';
import { analyze } from './bpmn-analyze.js';
import { BpmnDb } from './bpmn-parser.js';
import type { BpmnFlow, BpmnGroup, BpmnLane, BpmnNode, BpmnPool, BpmnView } from './bpmn-db.js';
import { canFold, fold } from './bpmn-fold.js';
import { layoutGraph } from './bpmn-layout.js';
import type { BpmnLayout } from './bpmn-layout.js';
import { drawInCells, printable } from './bpmn-ascii.js';
import { linkText, safeHref } from './bpmn-links.js';
import type { BpmnLink } from './bpmn-links.js';
import { PAINT, buildScene, nodeName } from './bpmn-scene.js';
import type { Ink, Prim, SceneItem } from './bpmn-scene.js';
import { FOLD_CLASS } from './bpmn-shapes.js';

export const MERMAID_VERSION_TARGET = '13.0.0';

/** What the parser hands to the layout and the renderer. */
export interface BpmnModel {
  nodes: BpmnNode[];
  flows: BpmnFlow[];
  pools: BpmnPool[];
  lanes: BpmnLane[];
  groups: BpmnGroup[];
  /** What `id@{ view: ... }` says about each sub-process or call, when it says anything. */
  views?: Record<string, BpmnView>;
  title: string;
  accTitle: string;
  accDescr: string;
  /** What front matter says in the options' old section, `bpmn`, which the host no longer passes on. */
  oldOptions?: BpmnConfig;
}

/** Options under `config: process-map:` in front matter or `initialize({ 'process-map': ... })`. The section was `bpmn` until 0.3.0. */
export interface BpmnConfig {
  /** Font size of element labels in pixels. Defaults to the theme's. */
  fontSize?: number;
  /** Clear space between rows. */
  nodeSpacing?: number;
  /** Clear space between columns. */
  rankSpacing?: number;
  /** Scale down to the container's width. */
  useMaxWidth?: boolean;
  /** How many levels of sub-process to draw open. 0 folds them all. A `view` in the text comes first. */
  depth?: number;
  /** The id of a sub-process or call to draw as a page of its own. */
  focus?: string;
  /** Whether a reader can open and close sub-processes in the page, where `bpmnFolding` is registered. Default true. */
  foldToggle?: boolean;
}

type Plugin = DiagramPlugin<BpmnModel, BpmnLayout>;
type Context = Parameters<Plugin['render']>[2];
type Writer = Parameters<Plugin['render']>[3];
type Theme = Context['theme'];
type Attributes = NonNullable<Parameters<Writer['leaf']>[1]>;
type Parsed = Exclude<ReturnType<Plugin['parse']>, { lean: true }>;

// ── Parse ─────────────────────────────────────────────────────────────────────

const parseDiagram: Plugin['parse'] = (source, { preprocessed, limits }) => {
  const { db, diagnostics, symbols, ast, children, whole } = analyze(source, preprocessed.bodyStart);

  db.setDiagramTitle(String(preprocessed.frontMatter?.title ?? '') || db.getDiagramTitle());
  const model = modelOf(db);
  const old = (preprocessed.frontMatter?.config as Sections | undefined)?.bpmn;
  if (old && typeof old === 'object') model.oldOptions = { ...old };
  const size = model.nodes.length + model.pools.length + model.lanes.length;
  if (limits && size > limits.maxNodes) {
    diagnostics.push({ severity: 'error', code: 'NODE_LIMIT', message: `BPMN exceeds the host limit of ${limits.maxNodes} nodes.`, range: whole });
  }
  if (limits && model.flows.length > limits.maxEdges) {
    diagnostics.push({ severity: 'error', code: 'EDGE_LIMIT', message: `BPMN exceeds the host limit of ${limits.maxEdges} flows.`, range: whole });
  }

  // A page that is asked for in the text itself has to be there. A site's own setting can be about another diagram.
  const written = preprocessed.frontMatter?.config as Sections | undefined;
  const focus = written?.[DETECTOR_KEY]?.focus ?? written?.bpmn?.focus;
  if (focus !== undefined && !canFold(db, String(focus))) {
    diagnostics.push({ severity: 'warning', code: 'FOCUS_NOT_FOUND', message: `There is no subprocess or call with contents named "${focus}", so the whole diagram is drawn.`, range: whole });
  }

  return {
    model, diagnostics, edgeCount: model.flows.length, symbols, ast,
    statements: children.map(child => ({ kind: child.type, range: child.range })),
  };
};

/** The store as plain data. */
const modelOf = (db: BpmnDb): BpmnModel => ({
  nodes: db.getNodes(), flows: db.getFlows(), pools: db.getPools(), lanes: db.getLanes(), groups: db.getGroups(),
  ...(db.getViews().size ? { views: Object.fromEntries(db.getViews()) } : {}),
  title: db.getDiagramTitle(), accTitle: db.getAccTitle() ?? '', accDescr: db.getAccDescription() ?? '',
});

/** Rebuilds the store from the model, which may have crossed a worker boundary. */
function storeOf(model: BpmnModel): BpmnDb {
  const db = new BpmnDb();
  model.nodes.forEach(node => db.addNode(node));
  model.flows.forEach(flow => db.addFlow(flow));
  model.pools.forEach(pool => db.addPool(pool));
  model.lanes.forEach(lane => db.addLane(lane));
  model.groups.forEach(group => db.addGroup(group));
  db.setDiagramTitle(model.title);
  db.setAccTitle(model.accTitle);
  db.setAccDescription(model.accDescr);
  for (const [id, view] of Object.entries(model.views ?? {})) db.setView(id, view);
  return db;
}

/** What the reader asked to see of it: all levels, some of them folded, or one sub-process on a page of its own. */
function shownOf(model: BpmnModel, ctx: Context): BpmnDb {
  const { depth, focus } = configOf(ctx, model);
  return fold(storeOf(model), { depth, focus });
}

// ── Layout ────────────────────────────────────────────────────────────────────

const positive = (value: unknown): number | undefined =>
  (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined);
/** The options of a site or a diagram, by section. The new one comes before the old one. */
type Sections = { bpmn?: BpmnConfig } & { [DETECTOR_KEY]?: BpmnConfig };
const configOf = (ctx: Context, { oldOptions }: BpmnModel): BpmnConfig => {
  const { bpmn, [DETECTOR_KEY]: options } = ctx.config as Sections;
  return { ...bpmn, ...oldOptions, ...options };
};

/** Element labels are a little smaller than the theme's body text, as in other BPMN tools. */
function fontSizeOf(ctx: Context, model: BpmnModel): number {
  const size = positive(configOf(ctx, model).fontSize) ?? parseFloat(String(ctx.theme.value('fontSize'))) * (13 / 14);
  return Math.min(40, Math.max(6, size || 13));
}

const layoutModel: NonNullable<Plugin['layout']> = (model, ctx) => {
  // The text drawing starts from the same arrangement in pixels and finds its own distances.
  if (ctx.units.id === 'cell') return layoutGraph(shownOf(model, ctx), { maxWork: ctx.limits.maxLayoutWork });
  const config = configOf(ctx, model);
  const family = ctx.theme.value('fontFamily');
  return layoutGraph(shownOf(model, ctx), {
    measure: (text, size, bold) => ctx.measurer.width(text, { family, size, weight: bold ? 700 : 400 }, 0),
    fontSize: fontSizeOf(ctx, model),
    nodeSpacing: positive(config.nodeSpacing),
    rankSpacing: positive(config.rankSpacing),
    maxWork: ctx.limits.maxLayoutWork,
  });
};

// ── Theme ─────────────────────────────────────────────────────────────────────

/**
 * Outlines carry the meaning of a BPMN diagram, and many themes keep them faint, because in a flowchart they are
 * decoration. `poolBorder` and `stepBorder` are for authors. The others are what `outlineOf` chooses from, each
 * behind the two names an author or a page can set, so a color of theirs is drawn as written.
 */
const candidates = (own: string, shared: string, alias: string) => {
  const unlessSet = (rule: string) => `ifSet(${own}, ifSet(${shared}, ${rule}))`;
  const mixed = `mix(${shared}, textColor, 50%)`;
  const rules = {
    // For `auto`, where the page chooses between two palettes after the drawing is made. The host writes at most four steps.
    [own]: `ifSet(${shared}, contrast(background, ${shared}, contrast(background, ${mixed}, contrast(background, #000000, #ffffff))))`,
    [`${own}Kept`]: `ifSet(${own}, ${shared})`,
    [`${own}Mixed`]: unlessSet(mixed),
    [`${own}Text`]: unlessSet('textColor'),
    [`${own}Black`]: unlessSet('#000000'),
    [`${own}White`]: unlessSet('#ffffff'),
  };
  const vars = Object.keys(rules).map((name, i) => [name, { alias: `${alias}${i || ''}`, kind: 'color' }] as const);
  return { rules, vars: Object.fromEntries(vars) };
};
const POOL = candidates('poolBorder', 'clusterBorder', 'pmpb');
const STEP = candidates('stepBorder', 'nodeBorder', 'pmsb');
/** For the ring inside an event, on its fill. The first is for where `ringOf` cannot measure. */
const RING = {
  rules: { stepRing: 'contrast(mainBkg, stepBorder, contrast(mainBkg, nodeTextColor, contrast(mainBkg, #000000, #ffffff)))', stepRingBlack: '#000000', stepRingWhite: '#ffffff' },
  vars: { stepRing: { alias: 'pmr', kind: 'color' }, stepRingBlack: { alias: 'pmr1', kind: 'color' }, stepRingWhite: { alias: 'pmr2', kind: 'color' } },
} as const;
const themeTable: NonNullable<Plugin['theme']> = {
  vars: { ...POOL.vars, ...STEP.vars, ...RING.vars },
  rules: { light: { ...POOL.rules, ...STEP.rules, ...RING.rules } },
};

type Channels = NonNullable<ReturnType<Theme['rgba']>>;
const over = (top: Channels, under: Channels): Channels => {
  const mixed = [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3]));
  return [mixed[0], mixed[1], mixed[2], 1];
};
/** WCAG 2.2 relative luminance. */
const luminance = (color: Channels) => {
  const [r, g, b] = color.slice(0, 3).map(channel => channel / 255).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Whether a line has 3:1 against what it is drawn on, as WCAG 2.2 asks of graphics (1.4.11), and a little to spare for rounding. */
const isClear = (line: Channels | undefined, under: Channels) => {
  if (!line) return true;
  const [light, dark] = [luminance(over(line, under)), luminance(under)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05) >= 3.05;
};
/** The page behind the drawing. Where the theme leaves it open, it is taken to be as light or dark as the theme. */
const pageOf = (theme: Theme): Channels => {
  const page: Channels = theme.dark ? [0, 0, 0, 1] : [255, 255, 255, 1];
  return over(theme.rgba('background') ?? page, page);
};

/** Whether the host could compute a color. For another, such as `oklch()`, it reports the theme's, and only a browser knows. */
const isKnown = (theme: Theme, name: string) => /^(#|rgba?\(|hsla?\(|[a-z]+$)/i.test(theme.authorColor?.(name) ?? '#');

/** Whether a live rule can measure against a surface. It takes one that lets the page through for solid. */
const isSolid = (theme: Theme, name: string) => (theme.rgba(name)?.[3] ?? 0) === 1;

/** The theme's own outline where it is easy to see, else the first of the plugin's that is. */
function outlineOf(ctx: Context, shared: string, base: string, own: string): string {
  const { theme } = ctx;
  const set = (ctx.config.themeVariables ?? {}) as Record<string, unknown>;
  // The border that the author wrote, under the name that the theme takes this outline from.
  if (set[base] && theme.value(base) === String(set[base]).trim() && theme.value(base) === theme.value(shared)) return `${own}Kept`;
  if (theme.autoDeclarations()) {
    const open = (theme.rgba('background')?.[3] ?? 1) < 1;
    // The two themes of `auto` have clear step borders, so these stay unless the author moved a color.
    if (own === 'stepBorder' && !theme.authorColor?.(shared) && (open || !theme.authorColor?.('background'))) return `${own}Kept`;
    // A rule cannot measure against an open page.
    return open ? `${own}Mixed` : own;
  }
  // The live rule can still measure the page, and a drawing without variables keeps what the author sees elsewhere.
  if (!isKnown(theme, 'background')) return theme.cssVariables ? own : `${own}Kept`;
  // The rule ends in black or white too, and follows the CSS of the page. It needs a page to measure.
  const solid = isSolid(theme, 'background');
  const guessed = theme.cssVariables ? [shared, 'textColor'].filter(name => !isKnown(theme, name)) : [];
  if (solid && guessed.length) return own;
  const page = pageOf(theme);
  const from: Record<string, string[]> = { Kept: [shared], Mixed: [shared, 'textColor'], Text: ['textColor'] };
  const first = Object.keys(from).find(name => !from[name].some(source => guessed.includes(source)) && isClear(theme.rgba(`${own}${name}`), page));
  if (first) return `${own}${first}`;
  if (solid) return own;
  return `${own}${luminance(page) > 0.179 ? 'Black' : 'White'}`;
}

/**
 * The inner ring of an event. It is what makes an event an intermediate one, so it is drawn like the marks in a box:
 * in the border's color where that is clear on the fill, else in the color of the text there.
 */
function ringOf({ theme }: Context, border: string): string {
  const known = isKnown(theme, 'mainBkg');
  // In a box that shows the page, the ring lies on the page as the border does.
  if (known && !isSolid(theme, 'mainBkg') && (theme.autoDeclarations() || !isKnown(theme, border))) return border;
  if (theme.autoDeclarations()) return border === 'stepBorder' || theme.authorColor?.(border) || theme.authorColor?.('mainBkg') ? 'stepRing' : border;
  if (!known || !isKnown(theme, border)) return theme.cssVariables ? 'stepRing' : border;
  const fill = over(theme.rgba('mainBkg') ?? [255, 255, 255, 0], pageOf(theme));
  // `stepBorder` itself is a live rule, whose color in the page can differ from the one measured here.
  return [border === 'stepBorder' && isSolid(theme, 'mainBkg') ? 'stepRing' : border, 'nodeTextColor'].find(name => isClear(theme.rgba(name), fill)) ?? (luminance(fill) > 0.179 ? 'stepRingBlack' : 'stepRingWhite');
}

// ── Render ────────────────────────────────────────────────────────────────────

/** The same theme variables that Mermaid's own flowcharts use, so BPMN looks native. Faint outlines are the exception. */
function inksOf(ctx: Context) {
  const { theme } = ctx;
  const border = outlineOf(ctx, 'nodeBorder', 'primaryBorderColor', 'stepBorder');
  const frame = outlineOf(ctx, 'clusterBorder', 'tertiaryBorderColor', 'poolBorder');
  return {
    none: 'none' as const, node: theme.color('mainBkg'), border: theme.color(border), accent: theme.color(border), ring: theme.color(ringOf(ctx, border)),
    ink: theme.color('nodeTextColor'), line: theme.color('lineColor'), text: theme.color('textColor'),
    frame: theme.color(frame), header: theme.color('clusterBkg'), chip: theme.color('edgeLabelBackground'),
  } satisfies Record<Ink | 'ring', unknown>;
}

const ROLES: Readonly<Record<SceneItem['kind'], 'node' | 'group' | 'edge'>> = {
  title: 'node', pool: 'group', lane: 'group', group: 'group', flow: 'edge', node: 'node', link: 'node',
};

function draw(w: Writer, prim: Prim, inks: ReturnType<typeof inksOf>, k: number, kind: SceneItem['kind'], linked: boolean) {
  const paint = PAINT[prim.cls];
  if (prim.tag === 'text') {
    const { lines, size, anchor, bold, turn } = prim;
    const single = lines.length === 1 ? lines[0] : undefined;
    w.open('text', {
      class: prim.cls, 'font-size': size, 'text-anchor': anchor, fill: inks[paint.fill ?? 'text'],
      'font-weight': bold ? 'bold' : undefined, 'text-decoration': linked ? 'underline' : undefined, x: single?.x, y: single?.y,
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
    stroke: paint.stroke ? inks[/^bpmn-event-(waiting-)?inner$/.test(prim.cls) ? 'ring' : paint.stroke] : undefined,
    'stroke-width': paint.width ? paint.width * k : undefined,
    'stroke-dasharray': paint.dash?.split(' ').map(part => +(Number(part) * k).toFixed(2)).join(',') as Attributes['stroke-dasharray'],
    'stroke-linecap': paint.round ? 'round' : undefined,
    'stroke-linejoin': paint.round ? 'round' : undefined,
    opacity: paint.opacity,
    'pointer-events': paint.hit ? 'all' : undefined,
  };
  // An outline can be redrawn by the hand-drawn plugin. Markers and heads stay crisp.
  const role = /link|marker|arrow|chip|slash|condition|message-start|ring/.test(prim.cls) ? undefined : ROLES[kind];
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

/** The address as this page allows it: `stricter` keeps relative ones, and a site can shorten the list of schemes. */
const hrefOf = (link: BpmnLink, ctx: Context) =>
  safeHref(link.href, ctx.securityLevel === 'stricter' ? [] : ctx.linkSchemes) as Attributes['href'];

const render: Plugin['render'] = (full, layout, ctx, w) => {
  const db = shownOf(full, ctx);
  const model = modelOf(db);
  const options = configOf(ctx, full);
  // The root declares the theme variables read before it opens.
  const inks = inksOf(ctx);
  const font = ctx.theme.font();
  const fontSize = fontSizeOf(ctx, full);
  const scene = buildScene(db, layout, fontSize);
  const hrefs = new Map(scene.items.flatMap(item => {
    const href = item.link && hrefOf(item.link, ctx);
    return href ? [[item, href] as const] : [];
  }));
  const width = Math.ceil(scene.width);
  const height = Math.ceil(scene.height);
  const fluid = options.useMaxWidth !== false;
  const titleId = `${ctx.idPrefix}-title`;
  const descId = `${ctx.idPrefix}-desc`;
  const theme = ctx.theme.rootStyleText();
  const auto = ctx.theme.autoDeclarations();
  const scope = auto && styleScope(ctx.idPrefix);
  w.open('svg', {
    xmlns: 'http://www.w3.org/2000/svg', id: ctx.rootId, class: 'mermaid mermaid-bpmn',
    viewBox: [scene.x, scene.y, width, height], width: fluid ? '100%' as Attributes['width'] : width, height: fluid ? undefined : height,
    // What is inside an image is not there for a screen reader, and a link has to be.
    role: hrefs.size ? 'graphics-document' : 'img', 'aria-roledescription': DETECTOR_KEY, 'aria-labelledby': titleId, 'aria-describedby': descId,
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
    const href = hrefs.get(item);
    if (item.kind === 'link' && !href) continue;
    const type = item.kind === 'node' || item.kind === 'link' ? types.get(item.id) : item.kind === 'flow' ? kinds.get(item.id) : item.kind;
    const name = item.name || undefined;
    w.open('g', { class: item.view && options.foldToggle !== false ? FOLD_CLASS[item.view] : undefined, 'data-id': item.id, 'data-ast': item.kind === 'title' ? undefined : `${type}:${item.id}`, role: name && !href ? 'img' : undefined, 'aria-label': href ? undefined : name });
    if (href) {
      w.open('a', { href, target: item.link!.target, 'aria-label': name });
      w.open('title');
      w.text(linkText(item.link!));
      w.close();
    }
    for (const prim of item.prims) draw(w, prim, inks, fontSize / 13, item.kind, !!href);
    if (href) w.close();
    w.close();
  }
  w.close();
};

// ── Text output ───────────────────────────────────────────────────────────────

const ARROWS: Readonly<Record<BpmnFlow['kind'], string>> = {
  sequence: '-->', conditional: '-->', default: '==>', message: '~~>', association: '---',
};

/** Everything in the diagram as a list, one line for each element and flow. */
export function textList(model: BpmnModel): string {
  const pools = new Map(model.pools.filter(pool => !pool.implicit).map(pool => [pool.id, pool.label]));
  // Lane ids are unique inside their pool or sub-process.
  const lanes = new Map(model.lanes.map(lane => [`${lane.parentId ? `in ${lane.parentId}` : lane.poolId}:${lane.id}`, lane.label]));
  const lines = [printable(model.accTitle || model.title || 'BPMN diagram')];
  if (model.accDescr) lines.push(printable(model.accDescr));
  const flat = (text: string) => printable(text.replace(/\\n|<br\s*\/?>|\s+/gi, ' ')).trim();
  for (const pool of model.pools) {
    if (!pool.implicit && !model.nodes.some(node => node.poolId === pool.id)) lines.push(`[${pool.id}] pool | ${flat(pool.label)}`);
  }
  for (const node of model.nodes) {
    const role = [node.poolId && pools.get(node.poolId), node.laneId && lanes.get(`${node.laneParentId ? `in ${node.laneParentId}` : node.poolId}:${node.laneId}`)].filter(Boolean).join(' / ');
    const event = node.attachedTo ? 'boundary' : node.throwing ? 'throw' : node.position;
    const kind = node.kind === 'event' ? [event, node.subtype].filter(Boolean).join(':')
      : node.kind === 'data' && node.subtype ? `data:${node.subtype}` : node.subtype ?? node.kind;
    const place = node.attachedTo ? ` on [${node.attachedTo}]` : node.parentId ? ` in [${node.parentId}]` : '';
    const link = node.link ? ` (${flat(linkText(node.link))}: ${node.link.href})` : '';
    lines.push(`[${node.id}] ${role ? `${role} | ` : ''}${kind}${place} | ${flat(node.label || node.id)}${link}`);
  }
  for (const flow of model.flows) {
    const arrow = flow.directed ? '..>' : ARROWS[flow.kind];
    lines.push(`[${flow.source}] ${arrow} [${flow.target}]${flow.label ? ` ${flat(flow.label)}` : ''}`);
  }
  return lines.map(line => line.trimEnd()).join('\n');
}

/** The diagram in character cells. Where that is wider than the reader asked for, the list says the same. */
const drawText: NonNullable<Plugin['ascii']> = (model, layout, ctx) => {
  const { charset, maxWidth } = (ctx.config as { ascii?: { charset?: unknown; maxWidth?: unknown } }).ascii ?? {};
  const db = shownOf(model, ctx);
  return drawInCells(db, layout, { ascii: charset === 'ascii', maxWidth: positive(maxWidth) }) ?? textList(modelOf(db));
};

// ── Plugin ────────────────────────────────────────────────────────────────────

export const bpmnPlugin: Plugin = {
  kind: 'diagram',
  id: DETECTOR_KEY,
  // The host only passes a section on that has defaults. A real default here would hide the old section's value.
  configDefaults: {},
  theme: themeTable,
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
  ascii: drawText,
};

export { nodeName };
export default bpmnPlugin;
