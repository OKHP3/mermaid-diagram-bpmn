/**
 * bpmn-styles.ts
 *
 * The workbench's stylesheet and themes. The rules are generated from the
 * scene's `PAINT` table, so the workbench cannot drift from the Mermaid plugin.
 */

import { PAINT } from './bpmn-scene';
import type { Ink } from './bpmn-scene';

export interface BpmnThemeOptions {
  lineColor: string;
  mainBkg: string;
  /** Outlines of events, activities, gateways and data. */
  nodeBorder: string;
  clusterBkg: string;
  /** Outlines of pools and lanes. */
  clusterBorder: string;
  textColor: string;
  /** Text and markers inside a shape. Defaults to `textColor`. */
  nodeTextColor?: string;
  /** The inner ring of an intermediate event. Defaults to `nodeBorder`. */
  ringColor?: string;
  /** The ground behind a label on a connector. Defaults to `mainBkg`. */
  edgeLabelBackground?: string;
  primaryColor: string;
  fontFamily?: string;
  monoFontFamily?: string;
}

export function getStyles(options: BpmnThemeOptions): string {
  const fontFamily = options.fontFamily ?? "var(--app-font-sans, 'DM Sans', system-ui, sans-serif)";
  const monoFontFamily = options.monoFontFamily ?? "var(--app-font-mono, 'JetBrains Mono', monospace)";
  const inks: Record<Ink, string> = {
    none: 'none', node: options.mainBkg, border: options.nodeBorder, accent: options.primaryColor,
    ink: options.nodeTextColor ?? options.textColor, line: options.lineColor, text: options.textColor, frame: options.clusterBorder,
    header: options.clusterBkg, chip: options.edgeLabelBackground ?? options.mainBkg,
  };
  const rules = Object.entries(PAINT).map(([name, paint]) => {
    const declarations = [`fill: ${inks[paint.fill ?? 'none']}`];
    const ring = /^bpmn-event-(waiting-)?inner$/.test(name) && options.ringColor;
    if (paint.stroke) declarations.push(`stroke: ${ring || inks[paint.stroke]}`, `stroke-width: ${paint.width ?? 1}`);
    if (paint.dash) declarations.push(`stroke-dasharray: ${paint.dash}`);
    if (paint.round) declarations.push('stroke-linecap: round', 'stroke-linejoin: round');
    if (paint.hit) declarations.push('pointer-events: all');
    if (paint.opacity) declarations.push(`opacity: ${paint.opacity}`);
    if (/^bpmn-(text|title)/.test(name)) declarations.push(`font-family: ${name === 'bpmn-text-muted' ? monoFontFamily : fontFamily}`);
    return `    .${name} { ${declarations.join('; ')}; }`;
  });
  return `
${rules.join('\n')}
    a.bpmn-link { cursor: pointer; }
    a.bpmn-link text { text-decoration: underline; }
    .bpmn-task-hover { fill: ${options.primaryColor}; fill-opacity: 0.12; stroke: ${options.primaryColor}; stroke-width: 2; pointer-events: none; }
    .bpmn-task-accent { fill: none; stroke: ${options.primaryColor}; stroke-width: 2.4; pointer-events: none; }
  `;
}

/** For a drawing in which sub-processes open and close. */
export const getFoldStyles = (options: BpmnThemeOptions) => `
    .bpmn-fold-target { fill: transparent; }
    .bpmn-fold-box { fill: ${options.mainBkg}; stroke: ${options.nodeBorder}; stroke-width: 1.3; }
    .bpmn-fold-ring { fill: none; stroke: ${options.primaryColor}; stroke-width: 2.4; pointer-events: none; display: none; }
    .bpmn-folded:focus, .bpmn-fold-control:focus { outline: none; }
    .bpmn-folded:focus-visible .bpmn-fold-ring, .bpmn-fold-control:focus-visible .bpmn-fold-ring { display: inline; }
  `;

// The outlines carry the meaning of a BPMN diagram, so they need the contrast of text
// (WCAG 2.2, 1.4.11 asks for 3:1). The site's own border color has less than 1.2:1.
// Used by the playground (CSS custom properties are resolved by Tailwind in the browser DOM).
export const LIGHT_THEME: BpmnThemeOptions = {
  lineColor: 'hsl(var(--foreground))',
  mainBkg: 'hsl(var(--card))',
  nodeBorder: 'hsl(var(--foreground))',
  clusterBkg: 'hsl(var(--muted))',
  clusterBorder: 'hsl(var(--muted-foreground))',
  textColor: 'hsl(var(--foreground))',
  primaryColor: 'hsl(var(--primary))',
};

// Used only for downloaded SVGs. Vector editors do not resolve the app's CSS
// custom properties, so exports must carry the resolved light-palette values.
export const EXPORT_THEME: BpmnThemeOptions = {
  lineColor: '#0f172a',
  mainBkg: '#f6f2ee',
  nodeBorder: '#0f172a',
  clusterBkg: '#eee9e2',
  clusterBorder: '#515761',
  textColor: '#0f172a',
  primaryColor: '#c46a2c',
  // Exports must not depend on the app's bundled DM Sans / JetBrains Mono
  // fonts. Broad system stacks are available to browser previews and common
  // vector editors without adding font files, licensing obligations, or large
  // base64 payloads to every downloaded SVG.
  fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
  monoFontFamily: "ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', 'Courier New', monospace",
};
