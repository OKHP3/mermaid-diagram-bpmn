/**
 * bpmn-source-theme.ts
 *
 * The colors that a diagram brings along in its own `themeVariables`, as Mermaid Theme Builder writes them, in front
 * matter or in an `%%{init}%%` directive. The workbench has no Mermaid in it, so it reads the variables that the
 * plugin draws with. For a color that is not written, Mermaid works out a shade. This takes the color which that
 * shade comes from, or a plain one that can be read. The name of a theme alone changes nothing here.
 */

import { EXPORT_THEME } from './bpmn-styles';
import type { BpmnThemeOptions } from './bpmn-styles';

export interface SourceTheme extends BpmnThemeOptions {
  nodeTextColor: string;
  edgeLabelBackground: string;
  /** The page the colors are made for. */
  background: string;
}

const DRAWN = [
  'background', 'mainBkg', 'nodeBorder', 'nodeTextColor', 'clusterBkg', 'clusterBorder', 'lineColor', 'textColor', 'edgeLabelBackground',
] as const;
/** Only the theme `base` works its colors out from these. The others have their own. */
const SOURCES = ['primaryColor', 'primaryTextColor', 'primaryBorderColor', 'tertiaryColor', 'tertiaryBorderColor'] as const;
type Name = (typeof DRAWN)[number] | (typeof SOURCES)[number];
type Settings = Record<string, unknown>;

// ── Colors ────────────────────────────────────────────────────────────────────

const NAMED: Readonly<Record<string, string>> = {
  black: '#000000', silver: '#c0c0c0', gray: '#808080', grey: '#808080', white: '#ffffff', maroon: '#800000', red: '#ff0000',
  purple: '#800080', fuchsia: '#ff00ff', green: '#008000', lime: '#00ff00', olive: '#808000', yellow: '#ffff00', navy: '#000080',
  blue: '#0000ff', teal: '#008080', aqua: '#00ffff', orange: '#ffa500',
};

/** Red, green and blue from 0 to 1, or undefined for a text that is not a color this file knows. */
function rgbOf(color: string): number[] | undefined {
  const text = NAMED[color.toLowerCase()] ?? color;
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(text)?.[1];
  if (hex) {
    const size = hex.length < 6 ? 1 : 2;
    return [0, 1, 2].map(i => parseInt(hex.slice(i * size, (i + 1) * size).repeat(3 - size), 16) / 255);
  }
  const part = String.raw`\s*(\d{1,3}(?:\.\d{1,6})?)`;
  const parts = new RegExp(String.raw`^(rgb|hsl)a?\(${part}(?:deg)?(?:\s*,|\s)${part}(%?)(?:\s*,|\s)${part}(%?)\s*(?:[,/]\s*[\d.]{1,8}%?\s*)?\)$`, 'i').exec(text);
  if (!parts) return undefined;
  const [a, b, c] = [parts[2], parts[3], parts[5]].map(Number);
  if (parts[1].toLowerCase() === 'rgb') return parts[4] || parts[6] || Math.max(a, b, c) > 255 ? undefined : [a, b, c].map(value => value / 255);
  if (!parts[4] || !parts[6] || b > 100 || c > 100) return undefined;
  const reach = (b / 100) * Math.min(c / 100, 1 - c / 100);
  return [0, 8, 4].map(n => {
    const k = (n + a / 30) % 12;
    return c / 100 - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  });
}

/** WCAG 2.2 contrast of two colors. */
function contrast(one: string, two: string): number {
  const [light, dark] = [one, two].map(color => {
    const [r, g, b] = rgbOf(color)!.map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** The one of two colors that stands out more on `paper`, as Mermaid's own `contrast` picks it. */
const clearerOn = (paper: string, first: string, second: string) => (contrast(paper, second) > contrast(paper, first) ? second : first);

// ── Settings ──────────────────────────────────────────────────────────────────

const FLOW_ENTRY = /(["']?)([\w-]+)\1\s*:\s*(?:"([^"]*)"|'([^']*)'|([^\s,{}"'][^,{}"']*))/g;

/** `theme` and `themeVariables` under `config:`, in block form or as one `{ }` map. JSON is such a map too. */
function fromFrontMatter(yaml: string): Settings {
  const themeVariables: Settings = {};
  let theme: unknown;
  const path: { indent: number; key: string }[] = [];
  for (const line of yaml.split(/\r\n?|\n/)) {
    const entry = /^( *)(["']?)([\w-]+)\2 *:(?:\s+(.*))?$/.exec(line);
    if (!entry) continue;
    const [, { length: indent }, , key, rest = ''] = entry;
    while (path.length && path[path.length - 1].indent >= indent) path.pop();
    const under = path.map(step => step.key).join('.');
    // An unquoted # starts a comment, for Mermaid too.
    const value = /^"([^"]*)"|^'([^']*)'|^([^\s#"'{][^#]*)/.exec(rest);
    const text = value && (value[1] ?? value[2] ?? value[3]).trim();
    if (under === 'config.themeVariables' && text) themeVariables[key] = text;
    if (under === 'config' && key === 'theme' && text) theme = text;
    path.push({ indent, key });
  }
  const config = yaml.search(/^\s*(?:\{\s*)?["']?config["']? *:/m);
  const flow = config < 0 ? undefined : /["']?themeVariables["']? *:\s*\{([^{}]*)\}/.exec(yaml.slice(config));
  if (flow) for (const [, , key, a, b, c] of flow[1].matchAll(FLOW_ENTRY)) themeVariables[key] = (a ?? b ?? c).trim();
  if (config >= 0) theme ??= /[{,]\s*["']?theme["']? *:\s*["']?([\w-]+)/.exec(yaml.slice(config))?.[1];
  return { theme, themeVariables };
}

function* settingsIn(source: string): Generator<Settings> {
  const front = /^\s*---[ \t]*(?:\r\n?|\n)([\s\S]*?)(?:\r\n?|\n)[ \t]*---[ \t]*(?:\r\n?|\n|$)/.exec(source);
  if (front) yield fromFrontMatter(front[1]);
  // A directive comes after front matter, and a later one after an earlier one.
  for (const before of source.split('}%%').slice(0, -1)) {
    const directive = /^%%\{\s*(?:init|initialize)\s*:([\s\S]*)$/.exec(before.slice(Math.max(0, before.lastIndexOf('%%{'))));
    if (!directive) continue;
    try {
      const settings = JSON.parse(directive[1].replaceAll("'", '"')) as unknown;
      if (typeof settings === 'object' && settings !== null) yield settings as Settings;
    } catch { /* Mermaid can't read it either. */ }
  }
}

/** The colors a diagram asks for, or undefined when it asks for none. */
export function themeOf(source: string): SourceTheme | undefined {
  let theme: unknown;
  const own: Partial<Record<Name, string>> = {};
  for (const settings of settingsIn(source)) {
    theme = settings.theme ?? theme;
    const values = settings.themeVariables;
    if (typeof values !== 'object' || values === null) continue;
    for (const name of [...DRAWN, ...SOURCES]) {
      const value = (values as Settings)[name];
      // The value goes into a stylesheet, and a shared link can carry any text. So it is a color or nothing.
      if (typeof value === 'string' && rgbOf(value.trim())) own[name] = value.trim();
    }
  }
  if (theme !== 'base') for (const name of SOURCES) delete own[name];
  if (!Object.keys(own).length) return undefined;

  const background = own.background ?? '#ffffff';
  const plain = clearerOn(background, EXPORT_THEME.textColor, '#ffffff');
  /** A color that was written for something else serves only where it can be seen on the page. */
  const seen = (color: string | undefined, least: number) => (color && contrast(background, color) >= least ? color : plain);
  const mainBkg = own.mainBkg ?? own.primaryColor ?? (own.background ? background : EXPORT_THEME.mainBkg);
  const textColor = own.textColor ?? seen(own.primaryTextColor, 4.5);
  const nodeBorder = own.nodeBorder ?? seen(own.primaryBorderColor, 3);
  return {
    background, mainBkg, textColor, nodeBorder,
    lineColor: own.lineColor ?? plain,
    nodeTextColor: own.nodeTextColor ?? clearerOn(mainBkg, own.textColor ?? own.primaryTextColor ?? plain, background),
    clusterBkg: own.clusterBkg ?? background,
    clusterBorder: own.clusterBorder ?? seen(own.tertiaryBorderColor, 3),
    edgeLabelBackground: own.edgeLabelBackground ?? background,
    // The plugin draws the end event in the color of the other outlines.
    primaryColor: nodeBorder,
  };
}
