/**
 * bpmn-source-theme.ts
 *
 * The colors that a diagram brings along: `theme` and `themeVariables`, as Mermaid Theme Builder writes them, in front
 * matter or in an `%%{init}%%` directive. The workbench has no Mermaid in it, so this file holds the colors of Mermaid
 * 13's themes that the plugin draws with. A test compares them with Mermaid. Where a header on the theme `base` sets
 * only some colors, Mermaid works out shades for the rest. This takes plain ones that can be read.
 */

import { EXPORT_THEME } from './bpmn-styles';
import type { BpmnThemeOptions } from './bpmn-styles';

const DRAWN = ['background', 'mainBkg', 'nodeBorder', 'nodeTextColor', 'textColor', 'lineColor', 'clusterBkg', 'clusterBorder'] as const;
/** What some themes take a drawn color from. */
const SOURCES = ['primaryColor', 'primaryTextColor', 'primaryBorderColor', 'tertiaryColor', 'tertiaryBorderColor'] as const;
/** What the plugin lets an author set for process maps alone. */
const ALONE = ['poolBorder', 'stepBorder'] as const;
type Drawn = (typeof DRAWN)[number];
type Source = (typeof SOURCES)[number];
type Settings = Record<string, unknown>;

export interface SourceTheme extends BpmnThemeOptions {
  nodeTextColor: string;
  ringColor: string;
  edgeLabelBackground: string;
  /** The page the colors are made for. */
  background: string;
}

const LIGHT: Partial<Record<Drawn, Source>> = { textColor: 'primaryTextColor', nodeBorder: 'primaryBorderColor' };
/**
 * The colors of each built-in theme, in the order of `DRAWN`, and where they come from when the diagram sets that.
 * `shade` turns a fill into its outline, by a second color and the share of the first.
 */
export const THEMES: Readonly<Record<string, { colors: string; from?: Partial<Record<Drawn, Source>>; shade?: [string, number] }>> = {
  default: { colors: '#ffffff #f0f1fe #6a6fdc #1f2240 #1f2240 #1f2240 #f9f9fb #bdbccc', from: LIGHT },
  base: {
    colors: '#f4f4f4 #fff4dd #d9cfbc #333333 #333333 #0b0b0b #f6f9ff #d2d4d9',
    from: { ...LIGHT, mainBkg: 'primaryColor', clusterBkg: 'tertiaryColor', clusterBorder: 'tertiaryBorderColor' },
    shade: ['#000000', 0.85],
  },
  neo: {
    colors: '#ffffff #ffffff #000000 #333333 #333333 #000000 #ffffff #e6e6e6',
    from: { textColor: 'primaryTextColor', clusterBkg: 'tertiaryColor', clusterBorder: 'tertiaryBorderColor' },
  },
  'neo-dark': {
    colors: '#333333 #2a2020 #cccccc #e0dfdf #cccccc #cccccc #201f1f #4d4c4c',
    from: { nodeBorder: 'primaryBorderColor', clusterBkg: 'tertiaryColor', clusterBorder: 'tertiaryBorderColor' },
    shade: ['#ffffff', 0.8],
  },
  redux: { colors: '#ffffff #ffffff #28253d #28253d #28253d #000000 #f9f9fb #bdbccc', from: LIGHT },
  'redux-color': { colors: '#ffffff #ffffff #28253d #28253d #28253d #000000 #f9f9fb #bdbccc', from: LIGHT },
  'redux-dark': { colors: '#333333 #111113 #ffffff #e0dfdf #cccccc #cccccc #1e1a2e #bdbccc' },
  'redux-dark-color': { colors: '#333333 #111113 #ffffff #e0dfdf #cccccc #cccccc #1e1a2e #bdbccc' },
  dark: { colors: '#13141f #23254a #8a8ff5 #e8e9f7 #e8e9f7 #e8e9f7 #1e1a2e #bdbccc' },
  'classic-dark': { colors: '#333333 #1f2020 #cccccc #cccccc #cccccc #d3d3d3 #474949 #ffffff40' },
  classic: { colors: '#ffffff #ececff #9370db #333333 #333333 #333333 #ffffde #aaaa33' },
  forest: { colors: '#ffffff #cde498 #13540c #000000 #000000 #000000 #cdffb2 #6eaa49' },
  neutral: { colors: '#ffffff #eeeeee #999999 #000000 #000000 #666666 #fcfcfc #707070' },
};

// ── Colors ────────────────────────────────────────────────────────────────────

const NAMED: Readonly<Record<string, string>> = {
  black: '#000000', silver: '#c0c0c0', gray: '#808080', grey: '#808080', white: '#ffffff', maroon: '#800000', red: '#ff0000',
  purple: '#800080', fuchsia: '#ff00ff', green: '#008000', lime: '#00ff00', olive: '#808000', yellow: '#ffff00', navy: '#000080',
  blue: '#0000ff', teal: '#008080', aqua: '#00ffff', orange: '#ffa500',
};

/** Red, green, blue and alpha from 0 to 1, or undefined for a text that is not a color this file knows. */
function rgbOf(color: string): number[] | undefined {
  const text = NAMED[color.toLowerCase()] ?? color;
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(text)?.[1];
  if (hex) {
    const size = hex.length < 6 ? 1 : 2;
    return [0, 1, 2, 3].map(i => parseInt(hex.slice(i * size, (i + 1) * size).repeat(3 - size) || 'ff', 16) / 255);
  }
  const part = String.raw`\s*(\d{1,3}(?:\.\d{1,6})?)`;
  const parts = new RegExp(String.raw`^(rgb|hsl)a?\(${part}(?:deg)?(?:\s*,|\s)${part}(%?)(?:\s*,|\s)${part}(%?)\s*(?:[,/]\s*(\d{0,3}(?:\.\d{1,6})?)(%?)\s*)?\)$`, 'i').exec(text);
  if (!parts) return undefined;
  const [a, b, c] = [parts[2], parts[3], parts[5]].map(Number);
  const alpha = Math.min(1, Number(parts[7] ?? 1) / (parts[8] ? 100 : 1));
  if (parts[1].toLowerCase() === 'rgb') return parts[4] || parts[6] || Math.max(a, b, c) > 255 ? undefined : [...[a, b, c].map(value => value / 255), alpha];
  if (!parts[4] || !parts[6] || b > 100 || c > 100) return undefined;
  const reach = (b / 100) * Math.min(c / 100, 1 - c / 100);
  return [...[0, 8, 4].map(n => {
    const k = (n + a / 30) % 12;
    return c / 100 - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  }), alpha];
}

const hexOf = (channels: number[]) => `#${channels.map(value => Math.round(value * 255).toString(16).padStart(2, '0')).join('')}`.replace(/^(#.{6})ff$/, '$1');

/** `share` of one color and the rest of another, as Mermaid mixes them: a clear color counts for less. */
function mix(one: string, two: string, share: number): string {
  const [a, b] = [rgbOf(one)!, rgbOf(two)!];
  const [first, second] = [a[3] * share, b[3] * (1 - share)];
  const alpha = first + second;
  return hexOf([...[0, 1, 2].map(i => (alpha ? (a[i] * first + b[i] * second) / alpha : 0)), alpha]);
}

/** A color that lets some of the page through, as it looks there. */
function over(color: string, page: string): string {
  const [a, b] = [rgbOf(color)!, rgbOf(page)!];
  return hexOf([0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])));
}

/** WCAG 2.2 contrast of two colors. */
function contrast(one: string, two: string): number {
  const [light, dark] = [one, two].map(color => {
    const [r, g, b] = rgbOf(color)!.slice(0, 3).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** The one of two colors that stands out more on `paper`, as Mermaid's own `contrast` picks it. */
const clearerOn = (paper: string, first: string, second: string) => (contrast(paper, second) > contrast(paper, first) ? second : first);

// ── Settings ──────────────────────────────────────────────────────────────────

const FLOW_ENTRY = /(?<![\w-])(["']?)([\w-]+)\1\s*:\s*(?:"([^"]*)"|'([^']*)'|([^\s,{}"'][^,{}"']*))/g;

/** `theme` and `themeVariables` under `config:`, in block form or as one `{ }` map. JSON is such a map too. */
function fromFrontMatter(text: string): Settings {
  const yaml = text.replace(/^[ \t]*#.*$/gm, '');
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
    const setting = value && (value[1] ?? value[2] ?? value[3].replace(/,\s*$/, '')).trim();
    if (under === 'config.themeVariables' && setting) themeVariables[key] = setting;
    if (under === 'config' && key === 'theme' && setting) theme = setting;
    path.push({ indent, key });
  }
  const config = yaml.search(/^[ \t]*(?:\{[ \t]*)?["']?config["']? *:/m);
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
  let name: unknown;
  const own: Partial<Record<Drawn | Source | (typeof ALONE)[number] | 'edgeLabelBackground', string>> = {};
  for (const settings of settingsIn(source)) {
    name = settings.theme ?? name;
    const values = settings.themeVariables;
    if (typeof values !== 'object' || values === null) continue;
    for (const key of [...DRAWN, ...SOURCES, ...ALONE, 'edgeLabelBackground'] as const) {
      const value = (values as Settings)[key];
      // The value goes into a stylesheet, and a shared link can carry any text. So it is a color or nothing.
      if (typeof value === 'string' && rgbOf(value.trim())) own[key] = value.trim();
    }
  }
  const known = typeof name === 'string' && Object.hasOwn(THEMES, name);
  if (!known && !Object.keys(own).length) return undefined;

  const { colors, from = {}, shade } = THEMES[known ? String(name) : 'default'];
  const theme = Object.fromEntries(colors.split(' ').map((color, i) => [DRAWN[i], color])) as Record<Drawn, string>;
  const given = (key: Drawn) => (from[key] ? own[from[key]] : undefined);
  const background = own.background ?? theme.background;
  const plain = clearerOn(background, EXPORT_THEME.textColor, '#ffffff');
  /** A color that was not written for this place serves only where it can be seen on the page. */
  const seen = (color: string, least: number) => (contrast(background, color) >= least ? color : plain);

  const label = own.textColor ?? given('textColor') ?? theme.textColor;
  const textColor = own.textColor ?? seen(label, 4.5);
  const mainBkg = own.mainBkg ?? given('mainBkg') ?? theme.mainBkg;
  const paper = over(mainBkg, background);
  const inside = mainBkg === theme.mainBkg && label === theme.textColor ? theme.nodeTextColor : clearerOn(paper, label, background);
  const nodeTextColor = own.nodeTextColor ?? (contrast(paper, inside) >= 4.5 ? inside : clearerOn(paper, EXPORT_THEME.textColor, '#ffffff'));
  /** The first color that is easy to see on `ground`, else black or white, as in the plugin. Its limit has a little to spare. */
  const clear = (ground: string, ...inks: string[]) =>
    inks.find(ink => contrast(ground, over(ink, ground)) >= 3.05) ?? clearerOn(ground, '#000000', '#ffffff');
  /** A faint outline of the theme gives way to a mix with the text color, or to the text color. */
  const outline = (color: string) => clear(background, color, mix(color, textColor, 0.5), textColor);
  const shadeOf = (color: string | undefined) => (color && shade ? mix(color, ...shade) : undefined);
  const nodeBorder = own.stepBorder ?? own.nodeBorder ?? given('nodeBorder') ?? outline(shadeOf(own.primaryColor) ?? theme.nodeBorder);
  /** Names of pools and labels on connectors have the color of text on the page, so what is behind them has to suit it. */
  const ground = (color: string) => (own.textColor || contrast(over(color, background), textColor) >= 4.5 ? color : background);
  return {
    background, mainBkg, textColor, nodeTextColor, nodeBorder,
    ringColor: clear(paper, nodeBorder, nodeTextColor),
    lineColor: own.lineColor ?? seen(theme.lineColor, 3),
    clusterBkg: ground(own.clusterBkg ?? given('clusterBkg') ?? (own.background || own.primaryColor ? background : theme.clusterBkg)),
    clusterBorder: own.poolBorder ?? own.clusterBorder ?? given('clusterBorder') ?? outline(shadeOf(own.tertiaryColor) ?? theme.clusterBorder),
    edgeLabelBackground: ground(own.edgeLabelBackground ?? background),
    // The plugin draws the end event in the color of the other outlines.
    primaryColor: nodeBorder,
  };
}
