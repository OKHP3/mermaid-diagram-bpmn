/**
 * bpmn-shapes.ts
 *
 * Shared shape geometry for bpmn-beta diagrams.
 *
 * Consumed by:
 *   - bpmn-plugin.ts    (Mermaid 13 SVG writer)
 *   - bpmn-renderer.tsx (React JSX output for the workbench)
 *
 * Authoring rule: this module must remain framework-agnostic and have no
 * runtime dependencies beyond plain TypeScript. Do not import React here.
 */
import { PIXEL_METRICS } from './bpmn-layout';
import type { Point } from './bpmn-layout';

// ---------------------------------------------------------------------------
// Geometry constants: single source of truth for all shape dimensions
// ---------------------------------------------------------------------------

/** Radius of every event circle. */
export const EVENT_RADIUS = PIXEL_METRICS.eventSize / 2;

/** Inner ring radius of an intermediate event (thin double ring). */
export const EVENT_INTERMEDIATE_INNER_RADIUS = EVENT_RADIUS - 3;

/** Stroke widths that tell the three event positions apart, as BPMN draws them. */
export const EVENT_STROKE = { start: 1.6, intermediate: 1.4, end: 3.4 } as const;

/** Half-size of the gateway diamond (from center to each cardinal point). */
export const GATEWAY_HALF = PIXEL_METRICS.gatewaySize / 2;

/** Border-radius on task rectangles. */
export const TASK_RX = 8;

/** Offset of the task marker icon from the top-left corner of the task box. */
export const TASK_MARKER_OFFSET_X = 14;
export const TASK_MARKER_OFFSET_Y = 13;

/** Half-size of the collapsed subprocess marker box. */
export const SUBPROCESS_MARKER_HALF = 6;

/** Font size of labels inside tasks, annotations and lane headers. */
export const LABEL_FONT_SIZE = PIXEL_METRICS.fontSize;

/** Font size of labels beside events and gateways and on flows. */
export const SMALL_FONT_SIZE = PIXEL_METRICS.smallFontSize;

/** Font size for pool header labels. */
export const POOL_LABEL_FONT_SIZE = PIXEL_METRICS.fontSize;

/** Corner radius of routed flows. */
export const FLOW_CORNER_RADIUS = 7;

/** Length and half-width of a flow arrowhead. */
export const ARROW_LENGTH = 10;
export const ARROW_HALF = 4.2;

/** Radius of the open circle at the start of a message flow. */
export const MESSAGE_START_RADIUS = 3.2;

/** Padding of the background box behind a flow label. */
export const FLOW_LABEL_PAD = 3;

// ---------------------------------------------------------------------------
// Route helpers
// ---------------------------------------------------------------------------

export interface PathSink {
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  quadTo(x1: number, y1: number, x: number, y: number): unknown;
}

/** Unit vector from `a` to `b`; zero when the points coincide. */
export function direction(a: Point, b: Point): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return length ? { x: (b.x - a.x) / length, y: (b.y - a.y) / length } : { x: 0, y: 0 };
}

/**
 * Traces a route with rounded corners. `trimStart` and `trimEnd` shorten the
 * first and last segment, for markers that sit on the line's ends.
 */
export function traceRoute(points: Point[], sink: PathSink, radius = FLOW_CORNER_RADIUS, trimStart = 0, trimEnd = 0): void {
  if (points.length < 2) return;
  const pts = points.map(p => ({ ...p }));
  const first = direction(pts[0], pts[1]), last = direction(pts[pts.length - 2], pts[pts.length - 1]);
  pts[0] = { x: pts[0].x + first.x * trimStart, y: pts[0].y + first.y * trimStart };
  const n = pts.length - 1;
  pts[n] = { x: pts[n].x - last.x * trimEnd, y: pts[n].y - last.y * trimEnd };
  sink.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) {
    const before = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const after = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    const r = Math.min(radius, before / 2, after / 2);
    const into = direction(pts[i - 1], pts[i]), out = direction(pts[i], pts[i + 1]);
    sink.lineTo(pts[i].x - into.x * r, pts[i].y - into.y * r);
    sink.quadTo(pts[i].x, pts[i].y, pts[i].x + out.x * r, pts[i].y + out.y * r);
  }
  sink.lineTo(pts[n].x, pts[n].y);
}

/**
 * Traces a route as separate dashes, for writers without a dash-pattern
 * attribute. The pattern runs on through corners. Work is bounded on long routes.
 */
export function dashRoute(points: Point[], sink: PathSink, dash: number, gap: number, trimStart = 0, trimEnd = 0): void {
  if (points.length < 2) return;
  const total = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
  const scale = Math.max(1, (total - trimStart - trimEnd) / ((dash + gap) * 400));
  const on = dash * scale, period = (dash + gap) * scale, end = total - trimEnd;
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const d = direction(a, b);
    const at = (s: number) => ({ x: a.x + d.x * (s - walked), y: a.y + d.y * (s - walked) });
    // Dashes that overlap this segment, counted from the trimmed start of the route.
    const from = Math.max(walked, trimStart), to = Math.min(walked + length, end);
    for (let k = Math.max(0, Math.floor((from - trimStart) / period)); trimStart + k * period < to; k++) {
      const s = Math.max(from, trimStart + k * period), e = Math.min(to, trimStart + k * period + on);
      if (e <= s) continue;
      const p = at(s), q = at(e);
      sink.moveTo(p.x, p.y);
      sink.lineTo(q.x, q.y);
    }
    walked += length;
  }
}

/** SVG path data for a route, for renderers that write attribute strings. */
export function routePath(points: Point[], radius = FLOW_CORNER_RADIUS, trimStart = 0, trimEnd = 0): string {
  const out: string[] = [];
  const f = (n: number) => String(Math.round(n * 100) / 100);
  traceRoute(points, {
    moveTo: (x, y) => out.push(`M${f(x)},${f(y)}`),
    lineTo: (x, y) => out.push(`L${f(x)},${f(y)}`),
    quadTo: (x1, y1, x, y) => out.push(`Q${f(x1)},${f(y1)} ${f(x)},${f(y)}`),
  }, radius, trimStart, trimEnd);
  return out.join('');
}

/** Corner coordinates of the arrowhead at the end of a route: left, tip, right. */
export function arrowHead(points: Point[]): number[] {
  const tip = points[points.length - 1];
  const d = direction(points[points.length - 2] ?? tip, tip);
  const bx = tip.x - d.x * ARROW_LENGTH, by = tip.y - d.y * ARROW_LENGTH;
  return [bx - d.y * ARROW_HALF, by + d.x * ARROW_HALF, tip.x, tip.y, bx + d.y * ARROW_HALF, by - d.x * ARROW_HALF];
}

/** The short slash that marks a default flow, as x1, y1, x2, y2. */
export function defaultSlash(points: Point[]): number[] {
  const d = direction(points[0], points[1] ?? points[0]);
  const x = points[0].x + d.x * 9, y = points[0].y + d.y * 9;
  const dx = d.x * 3 - d.y * 6, dy = d.y * 3 + d.x * 6;
  return [x - dx, y - dy, x + dx, y + dy];
}

/** Center of the open circle at the start of a message flow. */
export function messageStart(points: Point[]): Point {
  const d = direction(points[0], points[1] ?? points[0]);
  return { x: points[0].x + d.x * MESSAGE_START_RADIUS, y: points[0].y + d.y * MESSAGE_START_RADIUS };
}

// ---------------------------------------------------------------------------
// Text utilities
// ---------------------------------------------------------------------------

/**
 * HTML/XML-escape a string for safe inclusion in SVG attributes or text nodes.
 * React JSX and the Mermaid SVG writer escape on their own; this is for
 * callers that assemble markup by hand.
 */
export function escapeXml(s: string | undefined): string {
  return (s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
