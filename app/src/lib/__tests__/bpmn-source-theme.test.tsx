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
import { themeOf } from '../bpmn-source-theme';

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
const frontMatter = (themeVariables: object) =>
  `---\nconfig:\n  theme: base\n  themeVariables:\n${Object.entries(themeVariables).map(([name, value]) => `    ${name}: "${value}"`).join('\n')}\n---\n${PROCESS}`;

const mermaid = createMermaid();
beforeAll(async () => {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
  await mermaid.registerPlugins([bpmnPlugin]);
});

const luminance = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
  .map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);

const DRAWN = ['bpmn-task', 'bpmn-event', 'bpmn-event-end', 'bpmn-gateway', 'bpmn-gateway-marker', 'bpmn-pool-header', 'bpmn-flow-sequence', 'bpmn-arrow', 'bpmn-chip', 'bpmn-text', 'bpmn-text-outer', 'bpmn-text-muted'];
/** Pool and lane outlines: Theme Builder leaves them to the host, which mixes one of its own. */
const OUTLINED_BY_HOST = new Set(['bpmn-pool-header']);

describe.each(Object.entries(PALETTES))('the workbench draws %s as Mermaid does', (_name, palette) => {
  it.each([['directive', directive], ['front matter', frontMatter]])('from %s', async (_form, write) => {
    const source = write(palette);
    const { svg } = await mermaid.render('themed', source);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const variables = new Map((root.getAttribute('style') ?? '').split(';').map(entry => entry.split(/:(.*)/s).slice(0, 2).map(part => part.trim()) as [string, string]));
    /** The host declares a short variable for each color, which falls back from its public name to the value. */
    const resolved = (value: string | null | undefined): string => {
      const text = value ?? '';
      // Text on a shape is the text color or the page color, whichever is clearer. The host writes that as a formula.
      const pick = /- ([\d.]+)\)\*1e9.* srgb (.*)\)$/.exec(text);
      if (pick) {
        const step = luminance(palette.mainBkg) > Number(pick[1]) ? 1 : 0;
        return `#${[...pick[2].matchAll(/calc\(([\d.]+) \+ (-?[\d.]+)\*r\)/g)]
          .map(([, from, by]) => Math.round((Number(from) + Number(by) * step) * 255).toString(16).padStart(2, '0')).join('')}`;
      }
      const inner = /^var\((--[\w-]+)(?:,(.*))?\)$/.exec(text);
      return inner ? resolved(variables.get(inner[1]) ?? inner[2]) : text.toLowerCase();
    };

    const css = render(<BpmnRenderer source={source} />).container.querySelector('style')!.textContent!;
    let compared = 0;
    for (const cls of DRAWN) {
      const element = root.querySelector(`.${cls}`);
      if (!element) continue;
      const rule = new RegExp(`\\.${cls} \\{([^}]*)\\}`).exec(css)![1];
      for (const ink of ['fill', 'stroke']) {
        if (!element.getAttribute(ink) || (ink === 'stroke' && OUTLINED_BY_HOST.has(cls))) continue;
        expect(new RegExp(`(?:^|;) ?${ink}: ([^;]+)`).exec(rule)?.[1].trim(), `${ink} of ${cls}`).toBe(resolved(element.getAttribute(ink)));
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(15);
  });
});

describe('themeOf', () => {
  it('leaves a diagram without colors of its own to the site', () => {
    for (const source of [PROCESS, `%%{init: {"theme": "forest"}}%%\n${PROCESS}`, `---\ntitle: Color\n---\n${PROCESS}`, directive({ fontSize: '20px' })]) {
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
    expect(themeOf(directive({ primaryColor: '#102030' }))).toMatchObject({ mainBkg: '#102030', nodeTextColor: '#ffffff', background: '#ffffff' });
    expect(themeOf(directive({ background: '#111827' }))).toMatchObject({ textColor: '#ffffff', lineColor: '#ffffff', nodeBorder: '#ffffff', nodeTextColor: '#ffffff' });
    // White text is meant for the shapes. On a white page it would take the pool and its name with it.
    expect(themeOf(directive({ primaryColor: '#1a4f8a', primaryTextColor: '#ffffff' })))
      .toMatchObject({ nodeTextColor: '#ffffff', textColor: '#0f172a', clusterBorder: '#0f172a' });
    expect(themeOf(directive({ primaryBorderColor: '#eeeeee', tertiaryBorderColor: '#eeeeee' }))).toMatchObject({ nodeBorder: '#0f172a', clusterBorder: '#0f172a' });
    expect(themeOf(directive({ nodeBorder: '#eeeeee' }))?.nodeBorder).toBe('#eeeeee');
    for (const dark of ['navy', 'rgb(10, 20, 30)', 'rgb(10 20 30 / 0.9)', '#102030ff', '#123', 'hsl(210, 50%, 12%)']) {
      expect(themeOf(directive({ mainBkg: dark }))?.nodeTextColor, dark).toBe('#ffffff');
      expect(themeOf(directive({ background: dark }))?.textColor, dark).toBe('#ffffff');
    }
  });

  it('works colors out from the primary ones for the theme base only, as Mermaid does', () => {
    const header = (theme: string, variables: object) => `%%{init: ${JSON.stringify({ theme, themeVariables: variables })}}%%\n${PROCESS}`;
    expect(themeOf(header('dark', { primaryColor: '#ffcc00' }))).toBeUndefined();
    expect(themeOf(header('neo', { primaryColor: '#ffcc00', mainBkg: '#dbeafe' }))?.mainBkg).toBe('#dbeafe');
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
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('takes plain colors only, because the value goes into a stylesheet', () => {
    for (const mainBkg of ['red; } * { display: none', 'url(https://example.com/x)', '#fff</style><script>', 'var(--x)', 'rgb(1,2,3);}', 'notacolor', 'inherit', 'rgb(,,,,,,)', 'rgb(300, 0, 0)', 'constructor', 7, null]) {
      expect(themeOf(directive({ mainBkg })), String(mainBkg)).toBeUndefined();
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
