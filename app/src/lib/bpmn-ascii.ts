/**
 * bpmn-ascii.ts
 *
 * Draws a diagram in character cells, for terminals, code reviews and Markdown
 * files that no plugin reaches.
 *
 * It starts from the finished pixel layout and keeps its arrangement: the same
 * columns, rows and routes. Only the distances change. Every coordinate becomes
 * a key, every "this is left of that" becomes a rule, and the smallest whole
 * numbers that satisfy all rules are the cells. So whatever the layout keeps
 * apart stays apart here.
 */

import { edgeMarkers } from './bpmn-db';
import type { BpmnDb, BpmnFlow, BpmnNode } from './bpmn-db';
import { conditionsOf, labelRect } from './bpmn-layout';
import type { BpmnLayout, LabelBox, Point } from './bpmn-layout';
import { wrapText } from './bpmn-text';

export interface TextDrawingOptions {
  /** Draw with 7-bit characters. Labels keep theirs. */
  ascii?: boolean;
  /** Give up when the drawing would be wider than this many cells. */
  maxWidth?: number;
}

/** More than this and nobody can read it, and it would take seconds. */
const MOST_ITEMS = 3000;

// ── Text ──────────────────────────────────────────────────────────────────────

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter() : undefined;
/** Without control and direction characters, which a terminal would obey. */
export const printable = (text: string) => text.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ');
const glyphs = (text: string): string[] => (segmenter ? [...segmenter.segment(text)].map(part => part.segment) : [...text]);

/** Cells one glyph takes: 2 for East Asian wide characters and emoji, 0 for a lone mark. */
function cellsOf(glyph: string): number {
  const code = glyph.codePointAt(0) ?? 0;
  if (/^\p{M}|^[\u200b-\u200d\ufeff]/u.test(glyph)) return 0;
  return (code >= 0x1100 && code <= 0x115f) || (code >= 0x2e80 && code <= 0xa4cf) || (code >= 0xac00 && code <= 0xd7a3)
    || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe6f) || (code >= 0xff00 && code <= 0xff60)
    || (code >= 0xffe0 && code <= 0xffe6) || (code >= 0x20000 && code <= 0x3fffd)
    || /^\p{Emoji_Presentation}|\ufe0f/u.test(glyph) ? 2 : 1;
}
export const cellWidth = (text: string): number => glyphs(text).reduce((sum, glyph) => sum + cellsOf(glyph), 0);

// ── Places ────────────────────────────────────────────────────────────────────

/** A cell on one axis: a line of the layout, and a fixed number of cells from it. */
interface At { line: number; off: number }
const beside = (at: At, cells: number): At => ({ line: at.line, off: at.off + cells });

/**
 * Finds the smallest whole places that keep every distance asked for. Lines keep
 * their order from the layout, except the borders of shapes: those fit themselves
 * around what they hold, so the shape is no larger than it has to be.
 */
class Axis {
  private readonly pixels: number[] = [];
  private readonly places: number[] = [];
  /** 0 keeps its order. -1 is a left or top border, 1 a right or bottom one. */
  private readonly borders: (-1 | 0 | 1)[] = [];
  private readonly rules: { from: number; need: number }[][] = [];
  private readonly known = new Map<number, At>();

  private add(pixel: number, border: -1 | 0 | 1): At {
    this.pixels.push(pixel);
    this.places.push(0);
    this.borders.push(border);
    this.rules.push([]);
    return { line: this.pixels.length - 1, off: 0 };
  }

  at(pixel: number): At {
    const key = Math.round(pixel * 10);
    const known = this.known.get(key) ?? this.add(pixel, 0);
    this.known.set(key, known);
    return known;
  }

  border(pixel: number, side: -1 | 1): At { return this.add(pixel, side); }

  /** `b` lies at least `cells` after `a`. */
  after(a: At, b: At, cells: number) {
    if (a.line !== b.line) this.rules[b.line].push({ from: a.line, need: cells + a.off - b.off });
  }

  before(a: At, b: At): boolean { return this.pixels[a.line] < this.pixels[b.line]; }

  solve(): boolean {
    const { pixels, places, borders, rules } = this;
    const order = pixels.map((_, line) => line).sort((a, b) => pixels[a] - pixels[b] || borders[a] - borders[b]);
    // Rules point forward, so one pass meets them. Another one makes sure.
    let settled = false;
    for (let pass = 0; pass < 20 && !settled; pass++) {
      settled = true;
      let least = 0;
      for (const line of order) {
        let place = borders[line] ? places[line] : Math.max(places[line], least);
        for (const { from, need } of rules[line]) place = Math.max(place, places[from] + need);
        if (place !== places[line]) { places[line] = place; settled = false; }
        if (!borders[line]) least = place;
      }
    }
    if (!settled) return false;
    // Left and top borders move up to what they hold.
    const room = new Array<number>(pixels.length).fill(Infinity);
    for (const line of order.reverse()) {
      if (borders[line] < 0 && room[line] < Infinity) places[line] = room[line];
      for (const { from, need } of rules[line]) room[from] = Math.min(room[from], places[line] - need);
    }
    return true;
  }

  of(at: At): number { return this.places[at.line] + at.off; }
}

// ── What stands where ─────────────────────────────────────────────────────────

interface Span { left: At; right: At; top: At; bottom: At }

/** Something that takes cells. The pixel box says what it stands beside. */
interface Item extends Span {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Shapes and words. Lines and borders can be closer to their neighbors. */
  solid: boolean;
  owner: string;
  /** Owners it touches on purpose. */
  near: readonly string[];
  /** A name rather than a shape. */
  name?: boolean;
}

interface Shape extends Span {
  node: BpmnNode;
  form: 'box' | 'heavy' | 'frame' | 'symbol' | 'note';
  lines: string[];
  symbol: string;
  cy: number;
  /** Its middle column. */
  middle: At;
}

interface Words {
  text: string[];
  at: { x: At; y: At };
  anchor: LabelBox['anchor'];
  /** The upright line it names, when it stands beside one, and on which side. */
  beside?: { line: At; side: number };
}
interface Route { flow: BpmnFlow; xs: At[]; ys: At[]; points: Point[]; mark: string; markAt: { x: At; y: At }; from?: Shape }
interface Frame extends Span { title: string; dotted: boolean; round: boolean }

const EVENT_MARK: Readonly<Record<string, string>> = { 'parallel-multiple': 'parallel' };
const GATEWAY_MARK: Readonly<Record<string, string>> = { xor: 'X', and: '+', or: 'O', event: '⌂', complex: '*' };

/** Shapes one row high, such as `(timer)` and `<X>`. */
function symbolOf(node: BpmnNode): string {
  const trigger = EVENT_MARK[node.subtype ?? ''] ?? node.subtype ?? '';
  if (node.kind === 'gateway') return `<${GATEWAY_MARK[node.subtype ?? ''] ?? ' '}>`;
  if (node.kind === 'store') return '{store}';
  if (node.kind === 'data') return `[${node.subtype ?? 'data'}]`;
  if (node.position === 'start') return `(${trigger || ' '})`;
  if (node.position === 'end') return `(●${trigger && ` ${trigger}`})`;
  if (node.nonInterrupting) return `(┄${trigger || ' '}┄)`;
  return `((${node.throwing ? '► ' : ''}${trigger || ' '}))`;
}

const HEADS = { solid: ['►', '◄', '▼', '▲'], open: ['▷', '◁', '▽', '△'], line: ['>', '<', 'v', '^'] } as const;
const headOf = (flow: BpmnFlow) => (flow.kind === 'message' ? HEADS.open : flow.kind !== 'association' ? HEADS.solid : flow.directed ? HEADS.line : undefined);

/** The drawing, or nothing when it does not fit or cannot be drawn. */
export function drawInCells(db: BpmnDb, layout: BpmnLayout, options: TextDrawingOptions = {}): string | undefined {
  const count = 2 * layout.nodes.length + 4 * layout.edges.length;
  if (count > MOST_ITEMS || !(layout.nodes.length + layout.pools.length)) return undefined;
  const plan = new Plan(db, layout);
  const drawing = plan.solve() ? plan.draw(options) : undefined;
  // A reader of the text has no other way to get the accessible title.
  const title = printable(db.getDiagramTitle() || (db.getAccTitle() ?? '')).trim();
  if (drawing === undefined || !title) return drawing;
  const lines = options.maxWidth === undefined ? [title] : wrapText(title, options.maxWidth, 1, cellWidth).lines;
  const width = Math.max(...[...lines, ...drawing.split('\n')].map(cellWidth));
  return [...lines.map(line => ' '.repeat(Math.floor((width - cellWidth(line)) / 2)) + line), drawing].join('\n');
}

class Plan {
  private readonly x = new Axis();
  private readonly y = new Axis();
  private readonly items: Item[] = [];
  private readonly shapes = new Map<string, Shape>();
  private readonly words: Words[] = [];
  private readonly routes: Route[] = [];
  private readonly frames: Frame[] = [];
  private readonly pools = new Map<string, Span>();
  /** Lane borders that run from side to side. */
  private readonly rules: { left: At; right: At; y: At; title: string }[] = [];

  constructor(db: BpmnDb, layout: BpmnLayout) {
    this.addPools(db, layout);
    this.addShapes(db, layout);
    this.addGroups(layout);
    this.addRoutes(db, layout);
    this.keepApart();
  }

  solve(): boolean { return this.x.solve() && this.y.solve(); }

  // ── Collecting ──

  private border(x1: number, y1: number, x2: number, y2: number, span: Span, owner: string) {
    this.items.push({ x1, y1, x2, y2, ...span, solid: false, owner, near: [] });
  }

  private addFrame(x: number, y: number, width: number, height: number, owner: string, title: string, look: { dotted?: boolean; round?: boolean }): Span {
    const span: Span = { left: this.x.border(x, -1), right: this.x.border(x + width, 1), top: this.y.border(y, -1), bottom: this.y.border(y + height, 1) };
    this.enclose(x, y, width, height, owner, title, look, span);
    return span;
  }

  private enclose(x: number, y: number, width: number, height: number, owner: string, title: string, look: { dotted?: boolean; round?: boolean }, span: Span) {
    this.border(x, y, x, y + height, { ...span, right: span.left }, owner);
    this.border(x + width, y, x + width, y + height, { ...span, left: span.right }, owner);
    this.border(x, y, x + width, y, { ...span, bottom: span.top }, owner);
    this.border(x, y + height, x + width, y + height, { ...span, top: span.bottom }, owner);
    this.x.after(span.left, span.right, title ? cellWidth(title) + 5 : 2);
    this.y.after(span.top, span.bottom, 1);
    this.frames.push({ ...span, title, dotted: !!look.dotted, round: !!look.round });
  }

  private addPools(db: BpmnDb, layout: BpmnLayout) {
    const pools = new Map(db.getPools().map(pool => [pool.id, pool]));
    for (const box of layout.pools) {
      const lanes = layout.lanes.filter(lane => lane.parentId === undefined && lane.poolId === box.id);
      const named = !pools.get(box.id)?.implicit;
      // The name of the pool gets a line of its own above the first lane.
      const title = named ? box.label : lanes[0]?.label ?? '';
      const span: Span = { left: this.x.at(box.x), right: this.x.at(box.x + box.width), top: beside(this.y.at(box.y), named && lanes.length ? -1 : 0), bottom: this.y.at(box.y + box.height) };
      this.enclose(box.x, box.y, box.width, box.height, box.id, printable(title).trim(), {}, span);
      this.pools.set(box.id, span);
      lanes.forEach((lane, i) => {
        const title = printable(lane.label).trim();
        const y = this.y.at(lane.y);
        if (named || i) this.rules.push({ left: span.left, right: span.right, y, title });
        this.border(box.x, lane.y, box.x + box.width, lane.y, { ...span, top: y, bottom: y }, box.id);
        this.x.after(span.left, span.right, cellWidth(title) + 5);
        const end = lane.y + lane.height;
        if (i === lanes.length - 1 && end < box.y + box.height - 1) {
          this.rules.push({ left: span.left, right: span.right, y: this.y.at(end), title: '' });
          this.border(box.x, end, box.x + box.width, end, { ...span, top: this.y.at(end), bottom: this.y.at(end) }, box.id);
        }
      });
    }
  }

  /** The lanes of a sub-process, as lines across its frame. Its name stays on the border above them. */
  private divide(frame: Span, box: BpmnLayout['nodes'][number], layout: BpmnLayout, nodes: ReadonlyMap<string, BpmnNode>) {
    const lanes = layout.lanes.filter(lane => lane.parentId === box.id);
    if (!lanes.length) return;
    const across = (at: number, label: string) => {
      const title = printable(label).trim();
      const y = this.y.at(at);
      this.rules.push({ left: frame.left, right: frame.right, y, title });
      this.border(box.x - box.width / 2, at, box.x + box.width / 2, at, { ...frame, top: y, bottom: y }, box.id);
      this.x.after(frame.left, frame.right, cellWidth(title) + 5);
    };
    for (const lane of lanes) across(lane.y, lane.label);
    // What stands in no lane comes after the last one.
    const end = Math.max(...lanes.map(lane => lane.y + lane.height));
    if (layout.nodes.some(node => node.y > end && node.y < box.y + box.height / 2 && nodes.get(node.id)?.parentId === box.id)) across(end, '');
  }

  private addGroups(layout: BpmnLayout) {
    for (const group of layout.groups) this.addFrame(group.x, group.y, group.width, group.height, `group ${group.id}`, printable(group.label).trim(), { dotted: true });
  }

  private addShapes(db: BpmnDb, layout: BpmnLayout) {
    const nodes = new Map(db.getNodes().map(node => [node.id, node]));
    // Boundary events last: they stand on the border of a shape that has to exist.
    const ordered = [...layout.nodes].sort((a, b) => Number(!!nodes.get(a.id)?.attachedTo) - Number(!!nodes.get(b.id)?.attachedTo));
    for (const box of ordered) {
      const node = nodes.get(box.id);
      if (!node) continue;
      const lines = (box.label?.lines ?? []).map(line => printable(line).trim());
      const [x1, y1, x2, y2] = [box.x - box.width / 2, box.y - box.height / 2, box.x + box.width / 2, box.y + box.height / 2];
      const base = { node, lines, symbol: '', cy: box.y, middle: this.x.at(box.x) };
      let shape: Shape;
      if (node.expanded && (layout.lanes.some(lane => lane.parentId === box.id) || layout.nodes.some(other => other.depth > box.depth && nodes.get(other.id)?.parentId === box.id))) {
        const title = [node.kind === 'call' && 'call:', ...lines, footOf(node)].filter(Boolean).join(' ');
        shape = { ...base, form: 'frame', ...this.addFrame(x1, y1, box.width, box.height, box.id, title, { round: true }) };
        this.shapes.set(box.id, shape);
        this.divide(shape, box, layout, nodes);
        continue;
      }
      const host = node.attachedTo === undefined ? undefined : this.shapes.get(node.attachedTo);
      let [width, height] = [0, 1];
      let form: Shape['form'] = 'symbol';
      const widest = Math.max(0, ...lines.map(cellWidth));
      if (node.kind === 'event' || node.kind === 'gateway' || node.kind === 'data' || node.kind === 'store') {
        base.symbol = symbolOf(node);
        width = cellWidth(base.symbol);
      } else if (node.kind === 'note') {
        form = 'note';
        [width, height] = [widest + 2, Math.max(1, lines.length)];
      } else {
        form = node.kind === 'call' ? 'heavy' : 'box';
        width = Math.max(widest + 4, typeOf(node).length + 6, footOf(node).length + 4, 11);
        height = Math.max(1, lines.length) + 2;
      }
      const [left, up] = [Math.floor((width - 1) / 2), Math.floor((height - 1) / 2)];
      const [x, y] = [this.x.at(box.x), this.y.at(box.y)];
      const span: Span = {
        left: this.x.border(x1, -1), right: this.x.border(x2, 1),
        // A symbol is one row high. A boundary event replaces a piece of its host's lower border.
        top: host ? host.bottom : form === 'symbol' ? y : this.y.border(y1, -1), bottom: host ? host.bottom : form === 'symbol' ? y : this.y.border(y2, 1),
      };
      this.x.after(span.left, x, left);
      this.x.after(x, span.right, width - 1 - left);
      this.y.after(span.top, y, up);
      this.y.after(y, span.bottom, height - 1 - up);
      if (host) {
        this.x.after(host.left, span.left, 1);
        this.x.after(span.right, host.right, 1);
        // The markers of its host stand on the same border.
        const foot = host.form === 'frame' ? 0 : footOf(host.node).length;
        if (foot) {
          if (this.x.before(host.middle, x)) this.x.after(host.middle, span.left, Math.floor(foot / 2) + 2);
          else this.x.after(span.right, host.middle, Math.floor((foot - 1) / 2) + 2);
        }
      }
      shape = { ...base, form, ...span };
      this.shapes.set(box.id, shape);
      this.items.push({ x1, y1, x2, y2, ...span, solid: true, owner: box.id, near: host ? [node.attachedTo!] : [] });
      if (form === 'symbol' && box.label && lines.length) this.addWords(lines, box.label, `name ${box.id}`);
    }
  }

  private addWords(text: string[], label: LabelBox, owner: string, near: readonly string[] = [], line?: Words['beside']) {
    const at = { x: this.x.at(label.x), y: this.y.at(label.y) };
    const width = Math.max(...text.map(cellWidth));
    const up = Math.floor((text.length - 1) / 2);
    const left = label.anchor === 'start' ? 0 : label.anchor === 'end' ? width - 1 : Math.floor((width - 1) / 2);
    const span: Span = { left: beside(at.x, -left), right: beside(at.x, width - 1 - left), top: beside(at.y, -up), bottom: beside(at.y, text.length - 1 - up) };
    this.items.push({ ...labelRect(label), ...span, solid: true, owner, near, name: true });
    this.words.push({ text, at, anchor: label.anchor, beside: line });
    return span;
  }

  private addRoutes(db: BpmnDb, layout: BpmnLayout) {
    const flows = new Map(db.getFlows().map(flow => [flow.id, flow]));
    const conditions = conditionsOf(db);
    for (const edge of layout.edges) {
      const flow = flows.get(edge.id);
      if (!flow || edge.points.length < 2) continue;
      const points = edge.points.map(point => ({ ...point }));
      const last = points.length - 1;
      const [from, to] = [this.shapes.get(flow.source), this.shapes.get(flow.target)];
      // A shape one row high takes connectors from the sides in that row only.
      const level = (end: Shape | undefined, i: number, j: number) => {
        if (end && end.form === 'symbol' && points[i].y === points[j].y) points[i].y = points[j].y = end.cy;
      };
      level(to, last, last - 1);
      level(from, 0, 1);
      const [xs, ys] = [points.map(point => this.x.at(point.x)), points.map(point => this.y.at(point.y))];
      const attach = (end: Shape | Span | undefined, i: number, j: number) => {
        if (!end) return;
        const shape = 'node' in end ? end : undefined;
        // Connectors keep off the corners of a box.
        const inset = shape?.form === 'symbol' || shape?.form === 'note' ? 0 : 1;
        if (points[i].y === points[j].y) {
          xs[i] = points[j].x > points[i].x ? beside(end.right, 1) : beside(end.left, -1);
          this.y.after(end.top, ys[i], inset);
          this.y.after(ys[i], end.bottom, inset);
        } else {
          ys[i] = points[j].y > points[i].y ? beside(end.bottom, 1) : beside(end.top, -1);
          this.x.after(end.left, xs[i], inset);
          this.x.after(xs[i], end.right, inset);
        }
      };
      attach(from ?? this.pools.get(flow.source), 0, 1);
      attach(to ?? this.pools.get(flow.target), last, last - 1);

      const mark = flow.kind === 'message' ? '○' : flow.kind === 'default' ? '/' : conditions.has(flow.id) ? '◇' : '';
      const head = headOf(flow) ? 1 : 0;
      // Where branches leave a gateway as one line, the mark stands on the part that is only this one's.
      const long = (i: number) => Math.abs(edge.points[i + 1].x - edge.points[i].x) + Math.abs(edge.points[i + 1].y - edge.points[i].y);
      let own = 0;
      let before = edge.sharedStart ?? 0;
      while (own < last - 1 && before > long(own) - 1) before -= long(own++);
      const apart = edge.sharedStart === undefined ? undefined : (() => {
        const [p, q] = [edge.points[own], edge.points[own + 1]];
        const flat = points[own].y === points[own + 1].y;
        const fork = flat ? this.x.at(p.x + Math.sign(q.x - p.x) * before) : this.y.at(p.y + Math.sign(q.y - p.y) * before);
        return { flat, fork, way: Math.sign(flat ? q.x - p.x : q.y - p.y) };
      })();
      const markAt = !apart ? { x: xs[0], y: ys[0] } : apart.flat ? { x: beside(apart.fork, apart.way), y: ys[own] } : { x: xs[own], y: beside(apart.fork, apart.way) };
      this.routes.push({ flow, xs, ys, points, mark, markAt, from });
      const label = edge.label;
      let labelled = !label || !label.lines.length;
      for (let i = 0; i < last; i++) {
        const [p, q] = [points[i], points[i + 1]];
        const flat = p.y === q.y;
        const forward = flat ? q.x >= p.x : q.y >= p.y;
        const [a, b] = flat ? (forward ? [xs[i], xs[i + 1]] : [xs[i + 1], xs[i]]) : (forward ? [ys[i], ys[i + 1]] : [ys[i + 1], ys[i]]);
        const start = i === 0 && mark && !apart ? 1 : 0;
        const end = i === last - 1 ? head : 0;
        const axis = flat ? this.x : this.y;
        axis.after(a, b, flat ? start + end + (last === 1 ? 2 : 1) : Math.max(1, start + end));
        // Past the fork, one cell for the mark.
        const fork = apart && mark && i === own ? apart.fork : undefined;
        if (fork) axis.after(forward ? fork : a, forward ? b : fork, 2);
        this.items.push({
          x1: Math.min(p.x, q.x), x2: Math.max(p.x, q.x), y1: Math.min(p.y, q.y), y2: Math.max(p.y, q.y),
          ...(flat ? { left: a, right: b, top: ys[i], bottom: ys[i] } : { left: xs[i], right: xs[i], top: a, bottom: b }),
          solid: false, owner: flow.id, near: [i === 0 ? flow.source : '', i === last - 1 ? flow.target : ''],
        });
        // The name of a flow sits in its line, with room for the line on both sides.
        const inLine = label && Math.abs(flat ? label.y - p.y : label.x - p.x) < 1;
        const within = label && (flat ? label.x > Math.min(p.x, q.x) - 1 && label.x < Math.max(p.x, q.x) + 1 : label.y > Math.min(p.y, q.y) - 1 && label.y < Math.max(p.y, q.y) + 1);
        if (labelled || !inLine || !within) continue;
        labelled = true;
        const words = label.lines.map(line => printable(line).trim());
        const whole = words.join(' ');
        // On a level line, a short name becomes one row. A long one keeps its rows, with the line through the middle.
        const text = !flat ? words : cellWidth(whole) <= 28 ? [` ${whole} `] : words.map(line => ` ${line} `);
        const place = flat ? { ...label, y: p.y, lines: text } : { ...label, x: p.x, lines: text };
        const span = this.addWords(text, place, `${flow.id} label`, [flow.id]);
        const [first, final] = flat ? [span.left, span.right] : [span.top, span.bottom];
        axis.after(a, first, 1 + (forward ? start : end));
        axis.after(final, b, 1 + (forward ? end : start));
        const middle = flat ? this.x.at(label.x) : this.y.at(label.y);
        if (fork && (forward ? axis.before(fork, middle) : axis.before(middle, fork))) axis.after(forward ? fork : final, forward ? first : fork, 2);
      }
      if (labelled || !label) continue;
      const i = points.findIndex((p, j) => j < last && p.x === points[j + 1].x && Math.abs(Math.abs(label.x - p.x) - label.width / 2) < label.size
        && label.y > Math.min(p.y, points[j + 1].y) && label.y < Math.max(p.y, points[j + 1].y));
      this.addWords(label.lines.map(line => printable(line).trim()), label, `${flow.id} label`, [], i < 0 ? undefined : { line: xs[i], side: Math.sign(label.x - points[i].x) });
    }
  }

  /** Whatever the layout keeps apart stays apart, on one axis or the other. */
  private keepApart() {
    const { items } = this;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const [a, b] = [items[i], items[j]];
        if (a.near.includes(b.owner) || b.near.includes(a.owner)) continue;
        const across = Math.max(b.x1 - a.x2, a.x1 - b.x2);
        const down = Math.max(b.y1 - a.y2, a.y1 - b.y2);
        if (across < 0.5 && down < 0.5) {
          // Where two lines cross, both go on beyond the crossing. So no arrowhead lands on a border.
          const [level, upright] = a.y1 === a.y2 ? [a, b] : [b, a];
          if (a.solid || b.solid || level.y1 !== level.y2 || upright.x1 !== upright.x2) continue;
          if (level.x1 < upright.x1 - 0.5) this.x.after(level.left, upright.left, 1);
          if (upright.x1 < level.x2 - 0.5) this.x.after(upright.left, level.right, 1);
          if (upright.y1 < level.y1 - 0.5) this.y.after(upright.top, level.top, 1);
          if (level.y1 < upright.y2 - 0.5) this.y.after(level.top, upright.bottom, 1);
          continue;
        }
        // Terminals have more rows than columns to spare.
        if (down > across * 0.4) {
          const [upper, lower] = b.y1 - a.y2 >= a.y1 - b.y2 ? [a, b] : [b, a];
          // An empty row between two shapes, with space for the connector.
          this.y.after(upper.bottom, lower.top, upper.solid && lower.solid && !upper.name && !lower.name ? 2 : 1);
        } else {
          const [before, after] = b.x1 - a.x2 >= a.x1 - b.x2 ? [a, b] : [b, a];
          this.x.after(before.right, after.left, 2);
        }
      }
    }
    // A connector that crosses a border with a name on it passes the name on the right.
    const named = [...this.frames.map(frame => ({ left: frame.left, y: frame.top, title: frame.title })), ...this.rules.map(rule => ({ left: rule.left, y: rule.y, title: rule.title }))];
    for (const { left, y, title } of named) {
      if (!title) continue;
      for (const { xs, ys } of this.routes) {
        for (let i = 1; i < xs.length; i++) {
          if (xs[i].line !== xs[i - 1].line || !this.x.before(left, xs[i])) continue;
          const [top, bottom] = this.y.before(ys[i], ys[i - 1]) ? [ys[i], ys[i - 1]] : [ys[i - 1], ys[i]];
          if (!this.y.before(y, top) && !this.y.before(bottom, y)) this.x.after(beside(left, cellWidth(title) + 3), xs[i], 1);
        }
      }
    }
  }

  // ── Drawing ──

  draw({ ascii, maxWidth }: TextDrawingOptions): string | undefined {
    const { x, y } = this;
    const [low, high] = [Math.min(0, ...this.items.map(item => x.of(item.left))), Math.max(...this.items.map(item => x.of(item.right)))];
    const [top, bottom] = [Math.min(0, ...this.items.map(item => y.of(item.top))), Math.max(...this.items.map(item => y.of(item.bottom)))];
    const width = high - low + 1;
    if (maxWidth !== undefined && width > maxWidth) return undefined;
    const canvas = new Canvas(width, bottom - top + 1, -low, -top);

    for (const frame of this.frames) {
      canvas.box(x.of(frame.left), y.of(frame.top), x.of(frame.right), y.of(frame.bottom), frame.round, frame.dotted);
    }
    for (const rule of this.rules) canvas.line(x.of(rule.left), y.of(rule.y), x.of(rule.right), y.of(rule.y));
    for (const { left, y: row, title } of [...this.frames.map(frame => ({ left: frame.left, y: frame.top, title: frame.title })), ...this.rules]) {
      if (title) canvas.write(x.of(left) + 2, y.of(row), ` ${title} `);
    }

    const riders: Shape[] = [];
    for (const shape of this.shapes.values()) {
      if (shape.form === 'frame') continue;
      if (shape.node.attachedTo !== undefined) { riders.push(shape); continue; }
      this.drawShape(canvas, shape);
    }
    for (const route of this.routes) this.drawRoute(canvas, route);
    for (const rider of riders) canvas.write(x.of(rider.left), y.of(rider.top), pad(rider.symbol, x.of(rider.right) - x.of(rider.left) + 1));
    for (const { text, at, anchor, beside: next } of [...this.words].sort((a, b) => Number(!!a.beside) - Number(!!b.beside))) {
      const row = y.of(at.y) - Math.floor((text.length - 1) / 2);
      const widest = Math.max(...text.map(cellWidth));
      let left = x.of(at.x) - (anchor === 'start' ? 0 : anchor === 'end' ? widest - 1 : Math.floor((widest - 1) / 2));
      let align = anchor;
      if (next) {
        // A name beside a line goes right up to it, as far as nothing is in the way.
        const goal = x.of(next.line) + (next.side > 0 ? 2 : -1 - widest);
        const way = Math.sign(goal - left);
        while (left !== goal && canvas.isFree(way > 0 ? left + widest + 1 : left - 2, row, text.length)) left += way;
        align = next.side > 0 ? 'start' : 'end';
      }
      text.forEach((line, i) => {
        const spare = widest - cellWidth(line);
        canvas.write(left + (align === 'start' ? 0 : align === 'end' ? spare : Math.floor(spare / 2)), row + i, line);
      });
    }
    return canvas.toString(!!ascii);
  }

  private drawShape(canvas: Canvas, shape: Shape) {
    const [x1, y1, x2, y2] = [this.x.of(shape.left), this.y.of(shape.top), this.x.of(shape.right), this.y.of(shape.bottom)];
    const width = x2 - x1 + 1;
    if (shape.form === 'symbol') {
      canvas.write(x1, y1, pad(shape.symbol, width));
      return;
    }
    if (shape.form === 'note') {
      shape.lines.forEach((line, i) => canvas.write(x1 + 2, y1 + i, line));
      for (let row = y1; row <= y2; row++) canvas.glyph(x1, row, y1 === y2 ? '[' : row === y1 ? '┌' : row === y2 ? '└' : '│');
      return;
    }
    if (shape.form === 'heavy') canvas.heavy(x1, y1, x2, y2);
    else canvas.box(x1, y1, x2, y2, true, false);
    const type = typeOf(shape.node);
    if (type) canvas.write(x1 + 2, y1, ` ${type} `);
    const foot = footOf(shape.node);
    if (foot) canvas.write(this.x.of(shape.middle) - Math.floor((foot.length - 1) / 2), y2, foot);
    const first = y1 + 1 + Math.floor((y2 - y1 - 1 - shape.lines.length) / 2);
    shape.lines.forEach((line, i) => canvas.write(x1 + 1 + Math.floor((width - 2 - cellWidth(line)) / 2), first + i, line));
  }

  private drawRoute(canvas: Canvas, { flow, xs, ys, mark, markAt, from }: Route) {
    const cells = xs.map((at, i) => ({ x: this.x.of(at), y: this.y.of(ys[i]) }));
    const last = cells.length - 1;
    const look = flow.kind === 'message' ? 'dotted' : flow.kind === 'association' ? 'dots' : 'solid';
    for (let i = 1; i <= last; i++) canvas.line(cells[i - 1].x, cells[i - 1].y, cells[i].x, cells[i].y, look);
    const step = (a: Point, b: Point) => ({ x: Math.sign(b.x - a.x), y: Math.sign(b.y - a.y) });
    const out = step(cells[0], cells[1]);
    // The line starts at the border of its shape, which gets a branch where it is a box.
    if (look !== 'dots') canvas.join(cells[0].x, cells[0].y, -out.x, -out.y, look);
    if (from && (from.form === 'box' || from.form === 'frame') && look !== 'dots') canvas.branch(cells[0].x - out.x, cells[0].y - out.y, out.x, out.y);
    if (mark) canvas.glyph(this.x.of(markAt.x), this.y.of(markAt.y), mark);
    const heads = headOf(flow);
    const into = step(cells[last - 1], cells[last]);
    if (heads) canvas.glyph(cells[last].x, cells[last].y, heads[into.x > 0 ? 0 : into.x < 0 ? 1 : into.y > 0 ? 2 : 3]);
  }
}

/** The words on the top border of an activity. */
function typeOf(node: BpmnNode): string {
  return [node.kind === 'call' && 'call', node.kind !== 'subprocess' && node.subtype].filter(Boolean).join(' ');
}

/** The markers on its bottom border, such as `[+]` or `[loop]`. */
function footOf(node: BpmnNode): string {
  const words = edgeMarkers(node).map(marker => (marker === 'collapsed' ? '+' : marker));
  return words.length ? `[${words.join(' ')}]` : '';
}

/** Widens `(timer)` or `<X>` evenly when its connectors need the room. */
function pad(symbol: string, width: number): string {
  const spare = width - cellWidth(symbol);
  if (spare <= 0) return symbol;
  const edge = /^[([{<]+/.exec(symbol)![0].length;
  const before = Math.floor(spare / 2);
  return symbol.slice(0, edge) + ' '.repeat(before) + symbol.slice(edge, symbol.length - edge) + ' '.repeat(spare - before) + symbol.slice(symbol.length - edge);
}

// ── Canvas ────────────────────────────────────────────────────────────────────

// The arms of a line cell: up, right, down, left.
const UP = 1;
const RIGHT = 2;
const DOWN = 4;
const LEFT = 8;
const LINES = ' ╵╶└╷│┌├╴┘─┴┐┤┬┼';
const ROUND: Readonly<Record<string, string>> = { '┌': '╭', '┐': '╮', '└': '╰', '┘': '╯' };
const PLAIN: Readonly<Record<string, string>> = {
  '─': '-', '━': '=', '┄': '.', '╴': '-', '╶': '-', '│': '|', '┃': '|', '┊': ':', '╵': '|', '╷': '|',
  '►': '>', '◄': '<', '▼': 'v', '▲': '^', '▷': '>', '◁': '<', '▽': 'v', '△': '^', '○': 'o', '●': '*', '◇': '?', '⌂': 'e', '·': '.',
};

class Canvas {
  private readonly arms: Uint8Array;
  /** 1 when every line in the cell is dotted, 2 when one is solid. */
  private readonly firm: Uint8Array;
  private readonly round: Uint8Array;
  private readonly marks: (string | undefined)[];
  private readonly text: (string | undefined)[];

  constructor(private readonly width: number, private readonly height: number, private readonly dx: number, private readonly dy: number) {
    this.arms = new Uint8Array(width * height);
    this.firm = new Uint8Array(width * height);
    this.round = new Uint8Array(width * height);
    this.marks = new Array<string | undefined>(width * height);
    this.text = new Array<string | undefined>(width * height);
  }

  private cell(x: number, y: number): number {
    const [column, row] = [x + this.dx, y + this.dy];
    return column < 0 || row < 0 || column >= this.width || row >= this.height ? -1 : row * this.width + column;
  }

  /** Whether a column of cells is empty. */
  isFree(x: number, y: number, rows: number): boolean {
    for (let row = y; row < y + rows; row++) {
      const cell = this.cell(x, row);
      if (cell >= 0 && (this.arms[cell] || this.marks[cell] !== undefined || this.text[cell] !== undefined)) return false;
    }
    return true;
  }

  glyph(x: number, y: number, mark: string) {
    const cell = this.cell(x, y);
    if (cell >= 0) this.marks[cell] = mark;
  }

  write(x: number, y: number, text: string) {
    for (const glyph of glyphs(text)) {
      const cells = cellsOf(glyph);
      const cell = this.cell(x, y);
      if (!cells) {
        const before = this.cell(x - 1, y);
        if (before >= 0) this.text[before] = (this.text[before] ?? '') + glyph;
        continue;
      }
      // The ring, bracket or bar of a symbol follows the character set, as lines do.
      if (cell >= 0) this.text[cell] = glyph;
      if (cells === 2 && this.cell(x + 1, y) >= 0) this.text[this.cell(x + 1, y)] = '';
      x += cells;
    }
  }

  private arm(x: number, y: number, arm: number, look: 'solid' | 'dotted') {
    const cell = this.cell(x, y);
    if (cell < 0) return;
    this.arms[cell] |= arm;
    this.firm[cell] = Math.max(this.firm[cell], look === 'solid' ? 2 : 1);
  }

  /** One arm from a cell toward its neighbor. */
  join(x: number, y: number, dx: number, dy: number, look: 'solid' | 'dotted' = 'solid') {
    this.arm(x, y, dx > 0 ? RIGHT : dx < 0 ? LEFT : dy > 0 ? DOWN : UP, look);
  }

  /** The same on a border that is already there. */
  branch(x: number, y: number, dx: number, dy: number) {
    const cell = this.cell(x, y);
    if (cell >= 0 && this.arms[cell] && this.text[cell] === undefined) this.join(x, y, dx, dy);
  }

  line(x1: number, y1: number, x2: number, y2: number, look: 'solid' | 'dotted' | 'dots' = 'solid') {
    const [dx, dy] = [Math.sign(x2 - x1), Math.sign(y2 - y1)];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    for (let i = 0; i <= steps; i++) {
      const [x, y] = [x1 + dx * i, y1 + dy * i];
      if (look === 'dots') { this.glyph(x, y, '·'); continue; }
      if (i) this.join(x, y, -dx, -dy, look);
      if (i < steps) this.join(x, y, dx, dy, look);
    }
  }

  box(x1: number, y1: number, x2: number, y2: number, round: boolean, dotted: boolean) {
    const look = dotted ? 'dotted' : 'solid';
    this.line(x1, y1, x2, y1, look);
    this.line(x2, y1, x2, y2, look);
    this.line(x2, y2, x1, y2, look);
    this.line(x1, y2, x1, y1, look);
    if (round) for (const cell of [this.cell(x1, y1), this.cell(x2, y1), this.cell(x1, y2), this.cell(x2, y2)]) if (cell >= 0) this.round[cell] = 1;
  }

  heavy(x1: number, y1: number, x2: number, y2: number) {
    for (let x = x1 + 1; x < x2; x++) { this.glyph(x, y1, '━'); this.glyph(x, y2, '━'); }
    for (let y = y1 + 1; y < y2; y++) { this.glyph(x1, y, '┃'); this.glyph(x2, y, '┃'); }
    this.glyph(x1, y1, '┏');
    this.glyph(x2, y1, '┓');
    this.glyph(x1, y2, '┗');
    this.glyph(x2, y2, '┛');
  }

  toString(ascii: boolean): string {
    const rows: string[] = [];
    for (let y = 0; y < this.height; y++) {
      let row = '';
      for (let x = 0; x < this.width; x++) {
        const cell = y * this.width + x;
        const text = this.text[cell];
        if (text !== undefined) { row += ascii ? PLAIN[text] ?? text : text; continue; }
        let mark = this.marks[cell];
        if (mark === undefined) {
          mark = LINES[this.arms[cell]];
          if (this.round[cell]) mark = ROUND[mark] ?? mark;
          if (this.firm[cell] === 1) mark = mark === '─' ? '┄' : mark === '│' ? '┊' : mark;
        }
        row += ascii && mark !== ' ' ? PLAIN[mark] ?? (mark > '~' ? '+' : mark) : mark;
      }
      rows.push(row.trimEnd());
    }
    while (rows.length && !rows[rows.length - 1]) rows.pop();
    return rows.join('\n');
  }
}
