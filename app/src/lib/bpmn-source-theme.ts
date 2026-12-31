/**
 * bpmn-source-theme.ts
 *
 * The colors that a diagram brings along in its own `themeVariables`, as Mermaid Theme Builder writes them, in front
 * matter or in an `%%{init}%%` directive. The workbench has no Mermaid in it, so it reads the variables that the
 * plugin draws with. A color that is not written comes from the one Mermaid's `base` theme takes it from, or from the
 * page and the text. The name of a theme alone changes nothing here.
 */

import { EXPORT_THEME } from './bpmn-styles';
import type { BpmnThemeOptions } from './bpmn-styles';

export interface SourceTheme extends BpmnThemeOptions {
  nodeTextColor: string;
  edgeLabelBackground: string;
  /** The page the colors are made for. */
  background: string;
}

const NAMES = [
  'background', 'primaryColor', 'primaryTextColor', 'primaryBorderColor', 'tertiaryColor', 'tertiaryBorderColor',
  'mainBkg', 'nodeBorder', 'nodeTextColor', 'clusterBkg', 'clusterBorder', 'lineColor', 'textColor', 'edgeLabelBackground',
] as const;
type Written = Partial<Record<(typeof NAMES)[number], string>>;

/** The value goes into a stylesheet, and a shared link can carry any text. So it is a plain color or nothing. */
const COLOR = /^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|[a-z]{3,20}|(?:rgb|hsl)a?\([\d\s.,%/]{5,40}\))$/i;

function collect(into: Written, values: unknown) {
  if (typeof values !== 'object' || values === null) return;
  for (const name of NAMES) {
    const value = (values as Record<string, unknown>)[name];
    if (typeof value === 'string' && COLOR.test(value.trim())) into[name] = value.trim();
  }
}

/** `config:` and `themeVariables:` in block form, which is how people and Theme Builder write them. */
function fromFrontMatter(yaml: string): Record<string, string> {
  const values: Record<string, string> = {};
  const path: { indent: number; key: string }[] = [];
  for (const line of yaml.split(/\r\n?|\n/)) {
    const entry = /^( *)(["']?)([\w-]+)\2:(?:\s+(.*))?$/.exec(line);
    if (!entry) continue;
    const [, { length: indent }, , key, rest = ''] = entry;
    while (path.length && path[path.length - 1].indent >= indent) path.pop();
    if (path.map(step => step.key).join('.') === 'config.themeVariables') {
      // An unquoted # starts a comment, for Mermaid too.
      const value = /^"([^"]*)"|^'([^']*)'|^([^\s#"'][^#]*)/.exec(rest);
      if (value) values[key] = (value[1] ?? value[2] ?? value[3]).trim();
    }
    path.push({ indent, key });
  }
  return values;
}

function writtenIn(source: string): Written {
  const written: Written = {};
  const front = /^\s*---[ \t]*(?:\r\n?|\n)([\s\S]*?)(?:\r\n?|\n)[ \t]*---[ \t]*(?:\r\n?|\n|$)/.exec(source);
  if (front) collect(written, fromFrontMatter(front[1]));
  // A directive comes after front matter, and a later one after an earlier one.
  for (const [, json] of source.matchAll(/%%\{\s*(?:init|initialize)\s*:\s*(\{[\s\S]*?\})\s*\}%%/g)) {
    try {
      collect(written, (JSON.parse(json.replaceAll("'", '"')) as { themeVariables?: unknown }).themeVariables);
    } catch { /* Mermaid can't read it either. */ }
  }
  return written;
}

/** WCAG 2.2 relative luminance of a hex color, black or white. */
function luminance(color: string): number | undefined {
  const named = { black: '#000000', white: '#ffffff' }[color.toLowerCase()] ?? color;
  const hex = /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(named) ? named.slice(1) : undefined;
  if (!hex) return undefined;
  const [r, g, b] = [0, 1, 2]
    .map(i => (hex.length === 3 ? hex[i].repeat(2) : hex.slice(i * 2, i * 2 + 2)))
    .map(channel => parseInt(channel, 16) / 255)
    .map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The one of two colors that stands out more on `paper`, as Mermaid's own `contrast` picks it. */
function clearerOn(paper: string, first: string, second: string): string {
  const [page, a, b] = [paper, first, second].map(luminance);
  if (page === undefined || a === undefined || b === undefined) return first;
  const ratio = (ink: number) => (Math.max(page, ink) + 0.05) / (Math.min(page, ink) + 0.05);
  return ratio(b) > ratio(a) ? second : first;
}

/** The colors a diagram asks for, or undefined when it asks for none. */
export function themeOf(source: string): SourceTheme | undefined {
  const own = writtenIn(source);
  if (!Object.keys(own).length) return undefined;
  const background = own.background ?? '#ffffff';
  const plain = clearerOn(background, EXPORT_THEME.textColor, '#ffffff');
  const mainBkg = own.mainBkg ?? own.primaryColor ?? EXPORT_THEME.mainBkg;
  const textColor = own.textColor ?? own.primaryTextColor ?? plain;
  const lineColor = own.lineColor ?? plain;
  const nodeBorder = own.nodeBorder ?? own.primaryBorderColor ?? plain;
  return {
    background, mainBkg, textColor, lineColor, nodeBorder,
    nodeTextColor: own.nodeTextColor ?? clearerOn(mainBkg, textColor, background),
    clusterBkg: own.clusterBkg ?? own.tertiaryColor ?? background,
    clusterBorder: own.clusterBorder ?? own.tertiaryBorderColor ?? textColor,
    edgeLabelBackground: own.edgeLabelBackground ?? background,
    // The plugin draws the end event in the color of the other outlines.
    primaryColor: nodeBorder,
  };
}
