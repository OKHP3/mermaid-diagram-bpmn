/**
 * The colors that a diagram brings along, read by the workbench and compared with what Mermaid draws.
 *
 * @vitest-environment happy-dom
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createMermaid } from 'mermaid';
import { bpmnPlugin } from '../bpmn-plugin';
import { BpmnRenderer } from '../bpmn-renderer';
import { THEMES, themeOf } from '../bpmn-source-theme';

const PROCESS = `process-map
pool p1 "Office"
  lane l1 "Clerk"
    start s1 "Start"
    task:user t1 "Check"
    xor g1 "Complete?"
    end e1 "Done"
    end e2 "Returned"
s1 --> t1
t1 --> g1
g1 -->|yes| e1
g1 ==>|no| e2`;

/** Headers as Mermaid Theme Builder 0.16.1 writes them: a light palette and a dark one. */
const PALETTES = {
  'Ocean Depth': { primaryColor: '#1a4f8a', primaryTextColor: '#3d3937', primaryBorderColor: '#0d3060', lineColor: '#2563eb', secondaryColor: '#0ea5e9', tertiaryColor: '#e0f2fe', background: '#f0f9ff', mainBkg: '#dbeafe', nodeBorder: '#1d4ed8', clusterBkg: '#e0f2fe', titleColor: '#1e3a5f', edgeLabelBackground: '#f0f9ff' },
  'Slate Ember': { primaryColor: '#1e2330', primaryTextColor: '#f8fafc', primaryBorderColor: '#f97316', lineColor: '#f97316', secondaryColor: '#2d3748', tertiaryColor: '#374151', background: '#111827', mainBkg: '#1e2330', nodeBorder: '#f97316', clusterBkg: '#1f2937', titleColor: '#f97316', edgeLabelBackground: '#1e2330' },
} as const;
const directive = (themeVariables: object) =>
  `%%{init: ${JSON.stringify({ theme: 'base', fontFamily: 'DM Sans, system-ui, sans-serif', themeVariables })}}%%\n${PROCESS}`;
const neo = (themeVariables: object) => directive(themeVariables).replace('"theme":"base"', '"theme":"neo"');
const frontMatter = (themeVariables: object) =>
  `---\nconfig:\n  theme: base\n  themeVariables:\n${Object.entries(themeVariables).map(([name, value]) => `    ${name}: "${value}"`).join('\n')}\n---\n${PROCESS}`;

const mermaid = createMermaid();
type Host = Parameters<typeof bpmnPlugin.render>[2]['theme'];
let host: Host;
beforeAll(async () => {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
  // The plugin as it is, with a look at the colors that Mermaid hands to it.
  await mermaid.registerPlugins([{ ...bpmnPlugin, render: (model, layout, ctx, writer) => { host = ctx.theme; return bpmnPlugin.render(model, layout, ctx, writer); } }]);
});

const channels = (color: string) => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16));
const contrast = (one: number[], two: number[]) => {
  const [light, dark] = [one, two].map(color => color.map(value => value / 255)
    .map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0)).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};

/** Every color that differs by more than rounding from what the plugin draws with in Mermaid. */
async function differences(source: string) {
  await mermaid.render('themed', source);
  const theme = themeOf(source)!;
  const rgb = (name: string) => [...host.rgba(name)!].slice(0, 3);
  // `outlineOf` in the plugin: the theme's outline where it can be seen, else the plugin's own.
  const outline = (shared: string, own: string) => rgb(contrast(rgb(shared), rgb('background')) >= 3 ? shared : own);
  const drawn = {
    ...Object.fromEntries((['background', 'mainBkg', 'nodeTextColor', 'textColor', 'lineColor', 'clusterBkg', 'edgeLabelBackground'] as const).map(name => [name, rgb(name)])),
    nodeBorder: outline('nodeBorder', 'stepBorder'), clusterBorder: outline('clusterBorder', 'poolBorder'),
  };
  return Object.entries(drawn).flatMap(([name, wanted]) => {
    const color = theme[name as keyof typeof theme]!;
    return channels(color).some((value, i) => Math.abs(value - wanted[i]) > 1) ? [`${name}: ${color}, in Mermaid rgb(${wanted.map(Math.round)})`] : [];
  });
}

describe('the workbench has the colors of Mermaid', () => {
  it.each(Object.entries(PALETTES))('for the palette %s, in each form that Theme Builder writes', async (_name, palette) => {
    for (const write of [directive, frontMatter, neo]) expect(await differences(write(palette))).toEqual([]);
  });

  it.each(Object.keys(THEMES))('for the theme %s', async theme => {
    expect(await differences(`%%{init: {"theme": "${theme}"}}%%\n${PROCESS}`)).toEqual([]);
  });
});

describe('themeOf', () => {
  it('leaves a diagram without colors of its own to the site', () => {
    for (const source of [PROCESS, `%%{init: {"theme": "toString"}}%%\n${PROCESS}`, `---\ntitle: Color\n---\n${PROCESS}`, `%%{init: {"themeVariables": {"fontSize": "20px"}}}%%\n${PROCESS}`]) {
      expect(themeOf(source)).toBeUndefined();
    }
  });

  it('reads single quotes, several lines and the long name of a directive', () => {
    expect(themeOf(`%%{initialize: {\n 'themeVariables': {\n  'mainBkg': '#ffcc00' }\n}}%%\n${PROCESS}`)?.mainBkg).toBe('#ffcc00');
  });

  it('lets a directive win over front matter, and a later directive over an earlier one', () => {
    const [front, first, last] = ['#111111', '#222222', '#333333'];
    const header = frontMatter({ mainBkg: front, lineColor: front }).replace(PROCESS, '');
    const line = (mainBkg: string) => `%%{init: ${JSON.stringify({ themeVariables: { mainBkg } })}}%%\n`;
    expect(themeOf(header + line(first) + line(last) + PROCESS)).toMatchObject({ mainBkg: last, lineColor: front });
  });

  it('reads only themeVariables under config, and no unquoted #', () => {
    expect(themeOf(`---\nthemeVariables:\n  mainBkg: "#ffcc00"\n---\n${PROCESS}`)).toBeUndefined();
    expect(themeOf(`---\nconfig:\n  themeVariables:\n    mainBkg: #ffcc00\n---\n${PROCESS}`)).toBeUndefined();
  });

  it('keeps labels readable where only some colors are written', () => {
    expect(themeOf(directive({ primaryColor: '#102030' }))).toMatchObject({ mainBkg: '#102030', nodeTextColor: '#f4f4f4', background: '#f4f4f4' });
    expect(themeOf(directive({ background: '#111827' }))).toMatchObject({ textColor: '#ffffff', lineColor: '#ffffff', mainBkg: '#fff4dd', nodeTextColor: '#333333' });
    // White text is meant for the shapes. On a white page it would take the pool and its name with it.
    expect(themeOf(directive({ primaryColor: '#1a4f8a', primaryTextColor: '#ffffff' })))
      .toMatchObject({ nodeTextColor: '#ffffff', textColor: '#0f172a' });
    expect(themeOf(directive({ primaryBorderColor: '#eeeeee', tertiaryBorderColor: '#eeeeee' }))).toMatchObject({ nodeBorder: '#333333', clusterBorder: '#333333' });
    expect(themeOf(directive({ nodeBorder: '#eeeeee' }))?.nodeBorder).toBe('#eeeeee');
    for (const dark of ['navy', 'rgb(10, 20, 30)', 'rgb(10 20 30 / 0.9)', '#102030ff', '#123', 'hsl(210, 50%, 12%)']) {
      expect(themeOf(directive({ mainBkg: dark }))?.nodeTextColor, dark).toBe('#f4f4f4');
      expect(themeOf(directive({ background: dark }))?.textColor, dark).toBe('#ffffff');
    }
  });

  it('stays readable with one color on a dark theme, and with a fill that lets the page through', () => {
    const header = (theme: string, variables: object) => `%%{init: ${JSON.stringify({ theme, themeVariables: variables })}}%%\n${PROCESS}`;
    expect(themeOf(header('dark', { lineColor: '#f8fafc' }))).toMatchObject({ background: '#13141f', lineColor: '#f8fafc' });
    expect(themeOf(header('dark', { primaryColor: '#ffcc00' }))?.mainBkg).toBe('#23254a');
    const page = { background: '#111827', primaryTextColor: '#f8fafc' };
    for (const mainBkg of ['rgba(255, 255, 255, 0.1)', '#ffffff1a', 'rgb(255 255 255 / 10%)']) {
      expect(themeOf(header('base', { ...page, mainBkg }))?.nodeTextColor, mainBkg).toBe('#f8fafc');
    }
    // The text color gave way to the page, so a dark ground behind it does too.
    expect(themeOf(header('base', { background: '#ffffff', primaryTextColor: '#ffffff', clusterBkg: '#1f2937', edgeLabelBackground: '#1f2937' })))
      .toMatchObject({ textColor: '#0f172a', clusterBkg: '#ffffff', edgeLabelBackground: '#ffffff' });
  });

  it('keeps text and outlines visible when a header sets only the page or only the text color', () => {
    const header = (theme: string, variables: object) => `%%{init: ${JSON.stringify({ theme, themeVariables: variables })}}%%\n${PROCESS}`;
    expect(themeOf(header('forest', { background: '#000000' }))).toMatchObject({ mainBkg: '#cde498', nodeTextColor: '#000000' });
    expect(themeOf(header('dark', { background: '#ffffff' }))).toMatchObject({ mainBkg: '#23254a', nodeTextColor: '#e8e9f7' });
    expect(themeOf(header('dark', { textColor: '#1a4f8a' }))?.nodeTextColor).toBe('#ffffff');
    expect(themeOf(header('neo', { primaryTextColor: '#ffffff' }))?.nodeTextColor).toBe('#0f172a');
    expect(themeOf(header('default', { textColor: '#ffffff' }))?.clusterBorder).toBe('#0f172a');
  });

  it('leaves out what is commented out, and reads a map over several lines', () => {
    expect(themeOf(`---\nconfig:\n  theme: base\n  # themeVariables: {mainBkg: "#ff0000"}\n---\n${PROCESS}`)?.mainBkg).toBe('#fff4dd');
    expect(themeOf(`---\nconfig: {\n  theme: base,\n  themeVariables: {\n    primaryColor: "#ff0000",\n    lineColor: "#00ff00"\n  }\n}\n---\n${PROCESS}`))
      .toMatchObject({ mainBkg: '#ff0000', lineColor: '#00ff00' });
  });

  it('reads front matter that is written as one map', () => {
    for (const config of ['config:\n  theme: base\n  themeVariables: {primaryColor: "#ffcc00", lineColor: \'#0000ff\'}', 'config: {theme: base, themeVariables: {primaryColor: "#ffcc00", lineColor: "#0000ff"}}',
      '{"config":{"theme":"base","themeVariables":{"primaryColor":"#ffcc00","lineColor":"#0000ff"}}}', 'config :\n  theme : base\n  themeVariables :\n    primaryColor : "#ffcc00"\n    lineColor : "#0000ff"']) {
      expect(themeOf(`---\n${config}\n---\n${PROCESS}`), config).toMatchObject({ mainBkg: '#ffcc00', lineColor: '#0000ff' });
    }
  });

  it('reads a long text with many open directives quickly', () => {
    const started = performance.now();
    themeOf('%%{init: {\n'.repeat(20_000));
    themeOf(`---\nconfig:\n  themeVariables: {${'a'.repeat(20_000)}}${'\n'.repeat(20_000)}---\n`);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('takes plain colors only, because the value goes into a stylesheet', () => {
    for (const mainBkg of ['red; } * { display: none', 'url(https://example.com/x)', '#fff</style><script>', 'var(--x)', 'rgb(1,2,3);}', 'notacolor', 'inherit', 'rgb(,,,,,,)', 'rgb(300, 0, 0)', 'constructor', 7, null]) {
      expect(themeOf(directive({ mainBkg }))?.mainBkg, String(mainBkg)).toBe('#fff4dd');
    }
    for (const mainBkg of ['red', '#fc0', '#ffcc0080', 'rgb(255, 204, 0)', 'hsl(48 100% 50% / 0.5)']) {
      expect(themeOf(directive({ mainBkg }))?.mainBkg).toBe(mainBkg);
    }
  });

  it('survives a directive that is not JSON', () => {
    expect(themeOf(`%%{init: {themeVariables: }}%%\n${PROCESS}`)).toBeUndefined();
  });
});

describe('BpmnRenderer', () => {
  it('puts a themed drawing on the page its colors are made for', () => {
    expect(render(<BpmnRenderer source={directive(PALETTES['Slate Ember'])} />).container.querySelector('svg')!.getAttribute('style')).toMatch(/background: ?#111827/);
    expect(render(<BpmnRenderer source={PROCESS} />).container.querySelector('svg')!.getAttribute('style')).toBeNull();
  });
});
