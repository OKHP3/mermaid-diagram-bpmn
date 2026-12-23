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
  nodeBorder: string;
  clusterBkg: string;
  textColor: string;
  primaryColor: string;
  fontFamily?: string;
  monoFontFamily?: string;
}

export function getStyles(options: BpmnThemeOptions): string {
  const fontFamily = options.fontFamily ?? "var(--app-font-sans, 'DM Sans', system-ui, sans-serif)";
  const monoFontFamily = options.monoFontFamily ?? "var(--app-font-mono, 'JetBrains Mono', monospace)";
  const inks: Record<Ink, string> = {
    none: 'none', node: options.mainBkg, border: options.nodeBorder, accent: options.primaryColor,
    ink: options.textColor, line: options.lineColor, text: options.textColor, frame: options.nodeBorder,
    header: options.clusterBkg, chip: options.mainBkg,
  };
  const rules = Object.entries(PAINT).map(([name, paint]) => {
    const declarations = [`fill: ${inks[paint.fill ?? 'none']}`];
    if (paint.stroke) declarations.push(`stroke: ${inks[paint.stroke]}`, `stroke-width: ${paint.width ?? 1}`);
    if (paint.dash) declarations.push(`stroke-dasharray: ${paint.dash}`);
    if (paint.round) declarations.push('stroke-linecap: round', 'stroke-linejoin: round');
    if (paint.opacity) declarations.push(`opacity: ${paint.opacity}`);
    if (/^bpmn-(text|title)/.test(name)) declarations.push(`font-family: ${name === 'bpmn-text-muted' ? monoFontFamily : fontFamily}`);
    return `    .${name} { ${declarations.join('; ')}; }`;
  });
  return `
${rules.join('\n')}
    .bpmn-task-hover { fill: ${options.primaryColor}; fill-opacity: 0.12; stroke: ${options.primaryColor}; stroke-width: 2; pointer-events: none; }
    .bpmn-task-ext { fill: none; stroke: ${options.nodeBorder}; stroke-width: 2; stroke-dasharray: 5 3; pointer-events: none; }
  `;
}

// Used by the playground (CSS custom properties are resolved by Tailwind in the browser DOM).
export const LIGHT_THEME: BpmnThemeOptions = {
  lineColor: 'hsl(var(--foreground))',
  mainBkg: 'hsl(var(--card))',
  nodeBorder: 'hsl(var(--border))',
  clusterBkg: 'hsl(var(--muted))',
  textColor: 'hsl(var(--foreground))',
  primaryColor: 'hsl(var(--primary))',
};

// Used only for downloaded SVGs. Vector editors do not resolve the app's CSS
// custom properties, so exports must carry the resolved light-palette values.
export const EXPORT_THEME: BpmnThemeOptions = {
  lineColor: '#0f172a',
  mainBkg: '#f6f2ee',
  nodeBorder: '#e9d4af',
  clusterBkg: '#e9e4dd',
  textColor: '#0f172a',
  primaryColor: '#c46a2c',
  // Exports must not depend on the app's bundled DM Sans / JetBrains Mono
  // fonts. Broad system stacks are available to browser previews and common
  // vector editors without adding font files, licensing obligations, or large
  // base64 payloads to every downloaded SVG.
  fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
  monoFontFamily: "ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', 'Courier New', monospace",
};

// Fallback theme with concrete values for Mermaid's SVG context where CSS
// custom properties defined by Tailwind are not available.
export const MERMAID_FALLBACK_THEME: BpmnThemeOptions = {
  primaryColor: '#111827',   /* near-black node fill  */
  lineColor:    '#c46a2c',   /* rust-orange           */
  mainBkg:      '#111827',   /* near-black — matches primaryColor, canonical sibling value */
  nodeBorder:   '#c46a2c',   /* rust-orange border    */
  clusterBkg:   '#0d1117',   /* deep workbench        */
  textColor:    '#e5e7eb',   /* near-white text       */
};

/**
 * Build a BpmnThemeOptions object from Mermaid's themeVariables config block.
 *
 * Mermaid passes its resolved themeVariables to the diagram's `styles` provider.
 * The keys below match Mermaid's own theme variable names:
 *   https://mermaid.js.org/config/theming.html
 *
 * Falls back to MERMAID_FALLBACK_THEME values for any missing key.
 */
export function buildMermaidTheme(themeVariables?: Record<string, string>): BpmnThemeOptions {
  const v = themeVariables ?? {};
  return {
    primaryColor:  v['primaryColor']      ?? MERMAID_FALLBACK_THEME.primaryColor,
    lineColor:     v['lineColor']         ?? v['edgeLabelBackground'] ?? MERMAID_FALLBACK_THEME.lineColor,
    mainBkg:       v['mainBkg']           ?? v['primaryColor']        ?? MERMAID_FALLBACK_THEME.mainBkg,
    nodeBorder:    v['nodeBorder']        ?? v['lineColor']           ?? MERMAID_FALLBACK_THEME.nodeBorder,
    clusterBkg:    v['clusterBkg']        ?? MERMAID_FALLBACK_THEME.clusterBkg,
    textColor:     v['textColor']         ?? v['primaryTextColor']    ?? MERMAID_FALLBACK_THEME.textColor,
  };
}
