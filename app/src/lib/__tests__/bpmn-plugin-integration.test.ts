/**
 * bpmn-plugin-integration.test.ts
 *
 * Exercises the adapter through Mermaid's public registration and rendering APIs.
 * Covers the pinned host version, the canonical corpus, and adapter-specific
 * rendering behavior.
 *
 * Uses happy-dom to inspect the SVG returned by the strict Mermaid host.
 *
 * @vitest-environment happy-dom
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

import { createMermaid } from 'mermaid';
import type { MermaidError } from 'mermaid';
import { bpmnPlugin, MERMAID_VERSION_TARGET } from '../bpmn-plugin';
import { DETECTOR_KEY } from '../bpmn-detector';
import { fold } from '../bpmn-fold';
import { parse } from '../bpmn-parser';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXAMPLES_DIR = resolve(__dirname, '../../../examples');
const corpusFiles = readdirSync(EXAMPLES_DIR).filter(file => file.endsWith('.mmd')).sort();

const LINEAR_PROCESS = readFileSync(resolve(EXAMPLES_DIR, '01-linear-process.mmd'), 'utf-8');
const mermaid = createMermaid();

const ANNOTATION = `process-map
start s1 "Start"
task t1 "Review request"
note n1 "See SLA policy"
end e1 "Done"
s1 --> t1
t1 --> e1
t1 --- n1`;

const INTERMEDIATE_EVENT = `process-map
start s1 "Start"
intermediate i1 "Validated"
end e1 "Done"
s1 --> i1
i1 --> e1`;

const COLLAPSED_SUBPROCESS = `process-map
start s1 "Start"
subprocess sp1 "Process Order"
end e1 "Done"
s1 --> sp1
sp1 --> e1`;

beforeAll(async () => {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
  await mermaid.registerPlugins([bpmnPlugin]);
});

// ---------------------------------------------------------------------------
// Version pin
// ---------------------------------------------------------------------------
describe('MERMAID_VERSION_TARGET', () => {
  it('is exported from bpmn-plugin', () => {
    expect(typeof MERMAID_VERSION_TARGET).toBe('string');
    expect(MERMAID_VERSION_TARGET).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('matches the installed mermaid package version', () => {
    // Dynamically resolve the installed mermaid package.json to verify
    // the devDependency pin matches MERMAID_VERSION_TARGET.
    const pkgPath = resolve(__dirname, '../../../node_modules/mermaid/package.json');
    const installedVersion: string = JSON.parse(readFileSync(pkgPath, 'utf-8')).version;
    expect(installedVersion).toBe(MERMAID_VERSION_TARGET);
  });
});

describe('Mermaid external host corpus', () => {
  it.each(corpusFiles)('renders the BPMN model for %s', async (file) => {
    const source = readFileSync(resolve(EXAMPLES_DIR, file), 'utf-8');
    const model = fold(parse(source));
    const nodes = model.getNodes();
    const pools = model.getPools();
    const lanes = model.getLanes();
    const flows = model.getFlows();
    const id = `test-corpus-${file.slice(0, -4)}`;
    const { diagramType, svg } = await mermaid.render(id, source);
    const svgDocument = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const root = svgDocument.documentElement;

    expect(diagramType).toBe(DETECTOR_KEY);
    expect(root.localName).toBe('svg');
    expect(root.getAttribute('id')).toBe(id);
    const count = (selector: string) => root.querySelectorAll(selector).length;
    const of = (...kinds: string[]) => nodes.filter(node => kinds.includes(node.kind));
    expect(count('rect.bpmn-pool')).toBe(pools.length);
    expect(count('rect.bpmn-lane')).toBe(lanes.length);
    expect(count('rect.bpmn-task')).toBe(of('task').length + of('subprocess').filter(node => !node.expanded).length);
    expect(count('rect.bpmn-frame')).toBe(of('subprocess').filter(node => node.expanded).length);
    expect(count('rect.bpmn-call')).toBe(of('call').length);
    expect(count('polygon.bpmn-gateway')).toBe(of('gateway').length);
    expect(count('path.bpmn-data')).toBe(of('data', 'store').length);
    expect(count('path.bpmn-annotation')).toBe(of('note').length);
    // One thin ring to start, two to continue, one thick ring to end.
    const events = of('event');
    const between = events.filter(node => node.position === 'intermediate');
    expect(count('circle.bpmn-event-end')).toBe(events.filter(node => node.position === 'end').length);
    expect(count('circle.bpmn-event') + count('circle.bpmn-event-waiting'))
      .toBe(events.filter(node => node.position !== 'end').length);
    expect(count('circle.bpmn-event-inner') + count('circle.bpmn-event-waiting-inner')).toBe(between.length);

    const flowClasses = Array.from(root.querySelectorAll('path[class^="bpmn-flow-"]'), element => element.getAttribute('class')).sort();
    expect(flowClasses).toEqual(flows.map(flow => `bpmn-flow-${flow.kind}`).sort());
    const messages = flows.filter(flow => flow.kind === 'message').length;
    expect(count('polygon.bpmn-arrow')).toBe(flows.filter(flow => flow.kind !== 'message' && flow.kind !== 'association').length);
    expect(count('polygon.bpmn-arrow-open')).toBe(messages);
    expect(count('circle.bpmn-message-start')).toBe(messages);
    expect(count('.bpmn-slash')).toBe(flows.filter(flow => flow.kind === 'default').length);

    // Every label is in the drawing, whole and in the order of its words.
    const labels = Array.from(root.querySelectorAll('g > text'), element => element.textContent).sort();
    const expected = [...nodes, ...pools, ...lanes, ...flows].flatMap(({ label }) => (label ? [label] : []));
    if (model.getDiagramTitle()) expected.push(model.getDiagramTitle());
    expect(labels).toEqual(expected.sort());

    const prepared = await mermaid.prepare(source);
    for (const lane of lanes) {
      const id = `lane:${lane.id}`;
      const entry = prepared.parse.ast.children?.find(node => node.id === id);
      expect(entry?.type).toBe('lane');
      expect(source.slice(entry!.range.start, entry!.range.end)).toContain(lane.label);
      expect(root.querySelector(`[data-ast="${id}"] rect.bpmn-lane`)).not.toBeNull();
    }
    const titleIds = root.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
    const descriptionIds = root.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
    expect(titleIds.map(ref => svgDocument.getElementById(ref)?.textContent)).toContain(model.getAccTitle());
    expect(descriptionIds.map(ref => svgDocument.getElementById(ref)?.textContent))
      .toContain(model.getAccDescription());
  });

  it('also registers the diagram using registerExternalDiagrams', async () => {
    const externalHost = createMermaid();
    externalHost.initialize({ startOnLoad: false, securityLevel: 'strict' });
    await externalHost.registerExternalDiagrams([bpmnPlugin]);
    const { diagramType, svg } = await externalHost.render('test-external-registration', LINEAR_PROCESS);
    expect(diagramType).toBe(DETECTOR_KEY);
    expect(svg).toContain('Submit Request');
  });
});

describe('Mermaid external host annotation rendering', () => {
  it('renders the note as an open bracket and the association as dots without an arrowhead', async () => {
    const { svg } = await mermaid.render('test-annotation', ANNOTATION);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    expect(root.querySelector('path.bpmn-annotation + text')?.textContent).toBe('See SLA policy');
    const association = root.querySelector('path.bpmn-flow-association');
    expect(association?.getAttribute('stroke-dasharray')).toBe('1,4');
    expect(association?.parentElement?.querySelector('[class^="bpmn-arrow"]')).toBeNull();
  });
});

describe('Mermaid external host text', () => {
  it('preserves literal punctuation and markup-like text in labels', async () => {
    const source = `process-map
accTitle: R&D <QA> process
start s1 "R&D <QA>"
task t1 "Review A > B"
s1 --> t1`;
    const { svg } = await mermaid.render('test-literal-labels', source);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    expect(root.querySelector('title')?.textContent).toBe('R&D <QA> process');
    expect(Array.from(root.querySelectorAll('g > text'), element => element.textContent))
      .toEqual(['R&D <QA>', 'Review A > B']);
    expect(root.querySelector('qa')).toBeNull();
  });

  it('draws pools, lanes, branches and messages in the text format', async () => {
    const source = readFileSync(resolve(EXAMPLES_DIR, '06-cross-pool-collaboration.mmd'), 'utf-8');
    const { diagramType, text, warnings } = await mermaid.render('test-cross-pool-text', source, { format: 'ascii' });
    expect(diagramType).toBe(DETECTOR_KEY);
    for (const part of ['┌─ Company ─', '├─ Procurement ─', '─ accepted ─►', '╭─ send ─', '△', '▽']) expect(text).toContain(part);
    expect(warnings).toEqual([]);
  });

  it('prints a title above the drawing only when the source has one', async () => {
    const steps = 'task a "A"\ntask b "B"\na --> b';
    const top = async (source: string) => (await mermaid.render('test-text-top', source, { format: 'ascii' })).text.split('\n')[0].trim();
    expect(await top(`process-map\n${steps}`)).toMatch(/^╭─/);
    expect(await top(`process-map\naccTitle: Handoff\n${steps}`)).toBe('Handoff');
    expect(await top(`process-map\ntitle Two steps\naccTitle: Handoff\n${steps}`)).toBe('Two steps');
  });

  it('prints the title above the drawing, and keeps to 7-bit characters on request', async () => {
    const source = '---\ntitle: Two steps\n---\nprocess-map\ntask a "First"\ntask b "Second"\na --> b';
    const { text } = await mermaid.render('test-text-title', source, { format: 'ascii', ascii: { charset: 'ascii' } });
    expect(text).toBe([
      '        Two steps',
      '+---------+    +---------+',
      '|  First  +--->| Second  |',
      '+---------+    +---------+',
    ].join('\n'));
  });

  it('prints a list where the drawing is wider than asked for', async () => {
    const source = readFileSync(resolve(EXAMPLES_DIR, '06-cross-pool-collaboration.mmd'), 'utf-8');
    const { text } = await mermaid.render('test-text-list', source, { format: 'ascii', ascii: { maxWidth: 80 } });
    expect(text.split('\n')).toEqual(expect.arrayContaining([
      'Cross-Pool Vendor Collaboration',
      '[t2] Company / Procurement | send | Send PO to Vendor',
      '[t3] Vendor / Vendor Operations | receive | Receive Purchase Order',
      '[g1] --> [t5] yes',
      '[g1] --> [t6] no',
      '[t2] ~~> [t3]',
      '[t5] ~~> [t7]',
      '[t6] ~~> [t7]',
    ]));
  });

  it('stays within the work limit of the host', async () => {
    const source = readFileSync(resolve(EXAMPLES_DIR, '09-quote-to-order.mmd'), 'utf-8');
    const { svg } = await mermaid.render('test-work-limit', source, { limits: { maxLayoutWork: 0 } });
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    for (const flow of parse(source).getFlows()) expect(root.querySelector(`g[data-id="${flow.id}"] path`), `${flow.source} to ${flow.target}`).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Intermediate event — plain double-ring rendering through Mermaid's plugin
// path, independent of the React renderer snapshots.
// ---------------------------------------------------------------------------
describe('Mermaid external host intermediate event', () => {
  it('emits the plain double-ring SVG for an intermediate event', async () => {
    const { svg } = await mermaid.render('test-intermediate-event', INTERMEDIATE_EVENT);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const eventLabel = Array.from(root.querySelectorAll('g > text'))
      .find(element => element.textContent === 'Validated');
    const rings = eventLabel?.parentElement?.querySelectorAll('circle') ?? [];
    expect(Array.from(rings, ring => ring.getAttribute('r'))).toEqual(['18', '14']);
  });
});

// ---------------------------------------------------------------------------
// Collapsed subprocess — task footprint and centered plus marker through
// Mermaid's plugin path, independent of the React renderer snapshots.
// ---------------------------------------------------------------------------
describe('Mermaid external host collapsed subprocess', () => {
  it('emits a task with a plus in a square at the bottom center', async () => {
    const { svg } = await mermaid.render('test-collapsed-subprocess', COLLAPSED_SUBPROCESS);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const rect = root.querySelector('rect.bpmn-task')!;
    const box = (element: Element) => {
      const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(name => Number(element.getAttribute(name)));
      return { x, y, width, height, center: x + width / 2, bottom: y + height };
    };
    const task = box(rect);
    expect(rect.parentElement?.querySelector('text')?.textContent).toBe('Process Order');
    const square = box(rect.parentElement!.querySelector('rect.bpmn-subprocess-marker')!);
    expect(square.width).toBe(square.height);
    expect(square.center).toBeCloseTo(task.center, 1);
    expect(task.bottom - square.bottom).toBeCloseTo(3, 1);
    expect(rect.parentElement?.querySelectorAll('path.bpmn-subprocess-marker')).toHaveLength(2);
  });
});

describe('Mermaid external host theme variables', () => {
  // Converters such as librsvg cannot read CSS variables and fill the shapes black.
  // The theme auto writes a style sheet of its own.
  it.each(['default', 'auto'] as const)('uses no CSS variable in the theme %s when the host turns them off', async theme => {
    const host = createMermaid();
    host.initialize({ output: { cssVariables: false } });
    await host.registerPlugins([bpmnPlugin]);
    for (const file of corpusFiles) {
      const source = readFileSync(resolve(EXAMPLES_DIR, file), 'utf-8');
      const id = `test-plain-${file.slice(0, -4)}`;
      expect((await mermaid.render(id, source, { config: { theme } })).svg, file).toContain('var(--');
      expect((await host.render(id, source, { config: { theme } })).svg, file).not.toContain('var(--');
    }
  });

  it('keeps custom colors local to each rendering of the same source', async () => {
    const customColor = '#883366';
    const customRender = mermaid.render('test-custom-theme', LINEAR_PROCESS, {
      config: { theme: 'base', themeVariables: { primaryColor: customColor } },
    });
    const defaultRender = mermaid.render('test-default-theme', LINEAR_PROCESS);
    const [custom, defaults] = await Promise.all([customRender, defaultRender]);
    expect(custom.svg.toLowerCase()).toContain(customColor);
    expect(defaults.svg.toLowerCase()).not.toContain(customColor);
  });

  describe('outlines', () => {
    const LANE = 'process-map\npool p "Shop" {\n  lane a "Sales" {\n    task t "Check"\n    intermediate i "Wait"\n    end e "Done"\n  }\n}\nt --> i --> e';
    const THEMES = ['default', 'dark', 'redux', 'redux-color', 'redux-dark', 'redux-dark-color', 'classic', 'classic-dark',
      'forest', 'neutral', 'base', 'neo', 'neo-dark'] as const;
    type Rgba = readonly number[];
    const parseHex = (hex: string): Rgba => [1, 3, 5, 7].map(at => (at < hex.length ? parseInt(hex.slice(at, at + 2), 16) / 255 : 1));
    const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
    const luminance = (color: Rgba) => {
      const [r, g, b] = color.map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    /** The contrast of a line with what it is drawn on. */
    const contrast = (line: string, under: Rgba) => {
      const [light, dark] = [luminance(over(parseHex(line), under)), luminance(under)].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    };
    const hostWith = async (output: object) => {
      const host = createMermaid();
      host.initialize({ output });
      const seen = { page: [] as Rgba };
      await host.registerPlugins([{ ...bpmnPlugin, render: (model, layout, ctx, w) => {
        const open = ctx.theme.dark ? [0, 0, 0, 1] : [1, 1, 1, 1];
        seen.page = over(ctx.theme.rgba('background')!.map((value, i) => (i < 3 ? value / 255 : value)), open);
        bpmnPlugin.render(model, layout, ctx, w);
      } }]);
      return { host, seen };
    };
    /** The outlines as written without CSS variables, and the page color of the same theme. */
    const outlines = async (config: object) => {
      const { host, seen } = await hostWith({ cssVariables: false });
      const { svg } = await host.render('outlines', LANE, { config });
      const root = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const read = (shape: string, name = 'stroke') => root.querySelector(shape)!.getAttribute(name)!;
      return {
        page: seen.page, frames: ['.bpmn-pool', '.bpmn-pool-header', '.bpmn-lane'].map(shape => read(shape)),
        steps: ['.bpmn-task', '.bpmn-event', '.bpmn-event-end'].map(shape => read(shape)), ring: read('.bpmn-event-inner'), fill: read('.bpmn-event', 'fill'),
      };
    };
    const expectClear = ({ page, frames, steps, ring, fill }: Awaited<ReturnType<typeof outlines>>, about: string) => {
      for (const stroke of [...frames, ...steps]) expect(contrast(stroke, page), `${about}: ${stroke}`).toBeGreaterThanOrEqual(3);
      expect(contrast(ring, over(parseHex(fill), page)), `${about}: ring ${ring} on ${fill}`).toBeGreaterThanOrEqual(3);
    };

    it.each(THEMES)('and every other line of every example are easy to see (3:1) in the theme %s', async theme => {
      const { host, seen } = await hostWith({ cssVariables: false });
      let lines = 0;
      for (const file of corpusFiles) {
        const { svg } = await host.render('lines', readFileSync(resolve(EXAMPLES_DIR, file), 'utf-8'), { config: { theme } });
        for (const [, shape, stroke] of svg.matchAll(/ class="(bpmn-[\w-]+)"[^>]* stroke="(#[^"]+)"/g)) {
          // Cut out of a filled mark, in the color of the box.
          if (shape === 'bpmn-marker-cut') continue;
          expect(contrast(stroke, seen.page), `${shape} ${stroke} in ${file}`).toBeGreaterThanOrEqual(3);
          lines++;
        }
      }
      expect(lines).toBeGreaterThan(500);
      expectClear(await outlines({ theme }), theme);
    });

    it.each(THEMES)('are easy to see in the theme %s on a transparent page', async theme => {
      expectClear(await outlines({ theme, themeVariables: { background: 'transparent' } }), theme);
    });

    it.each([
      // Mermaid Theme Builder leaves the outline of pools to Mermaid here.
      ['a light palette', { background: '#f0f9ff', tertiaryColor: '#e0f2fe' }],
      ['a dark palette', { background: '#111827', tertiaryColor: '#374151', primaryTextColor: '#f9fafb', textColor: '#f9fafb' }],
      ['white text on dark boxes', { background: '#ffffff', primaryColor: '#0f766e', primaryTextColor: '#ffffff', tertiaryColor: '#f0fdfa' }],
      ['a border as dark as its box', { background: '#ffffff', primaryColor: '#1e3a8a', primaryTextColor: '#ffffff', textColor: '#111111' }],
    ])('are easy to see in %s on the base theme', async (name, themeVariables) => {
      expectClear(await outlines({ theme: 'base', themeVariables }), name);
    });

    it('are easy to see in any palette that sets no border', async () => {
      let seed = 7;
      const color = () => `#${[0, 1, 2].map(() => ((seed = (seed * 48271) % 2147483647) % 256).toString(16).padStart(2, '0')).join('')}`;
      for (let i = 0; i < 60; i++) {
        const themeVariables = { background: color(), primaryColor: color(), primaryTextColor: color(), tertiaryColor: color() };
        expectClear(await outlines({ theme: 'base', themeVariables }), JSON.stringify(themeVariables));
      }
    });

    it('keep a color of the theme that is easy to see', async () => {
      expect((await outlines({ theme: 'neutral' })).frames).toEqual(['#707070', '#707070', '#707070']);
      expect((await outlines({ theme: 'default' })).steps).toEqual(['#6a6fdc', '#6a6fdc', '#6a6fdc']);
      expect((await outlines({ theme: 'classic', themeVariables: { background: 'transparent' } })).steps[0]).toBe('#9370db');
    });

    it('keep a color that the author chose, for all diagrams or for this one', async () => {
      const shared = await outlines({ theme: 'default', themeVariables: { clusterBorder: '#dddddd', nodeBorder: '#eeeeee' } });
      expect([shared.frames[0], shared.steps[0]]).toEqual(['#dddddd', '#eeeeee']);
      const borders = await outlines({ theme: 'base', themeVariables: { tertiaryBorderColor: '#dddddd', primaryBorderColor: 'oklch(0.4 0.2 260)' } });
      expect([borders.frames[0], borders.steps[0]]).toEqual(['#dddddd', 'oklch(0.4 0.2 260)']);
      const own = await outlines({ theme: 'default', themeVariables: { clusterBorder: '#dddddd', poolBorder: '#112233', stepBorder: '#223344' } });
      expect([own.frames[0], own.steps[0]]).toEqual(['#112233', '#223344']);
      expect((await outlines({ theme: 'dark', themeVariables: { poolBorder: '#aabbcc' } })).frames[0]).toBe('#aabbcc');
      // The host drops what is not a color, and warns.
      expect((await outlines({ theme: 'default', themeVariables: { stepBorder: 'zzz' } })).steps[0]).toBe('#6a6fdc');
    });

    it('are the first clear one of the mix, the text color, and black or white', async () => {
      const lane = async (themeVariables: object, theme = 'base') => (await outlines({ theme, themeVariables })).frames[0];
      const mixed = await lane({ background: '#ffffff', clusterBkg: '#ffffff', tertiaryColor: '#ffffff', textColor: '#000000' });
      expect(mixed).toBe('#6c6c6c');
      expect(await lane({ background: '#ffffff', tertiaryColor: '#ffffff', textColor: '#767676' })).toBe('#767676');
      expect(await lane({ background: '#ffffff', tertiaryColor: '#ffffff', textColor: '#eeeeee' })).toBe('#000000');
      expect(await lane({ background: 'transparent', tertiaryColor: '#ffffff', textColor: '#eeeeee' })).toBe('#000000');
    });

    it('replace a border that the author set where the theme does not use it, or the host dropped it', async () => {
      expect((await outlines({ theme: 'neutral', themeVariables: { primaryBorderColor: '#eeeeee' } })).steps[0]).toBe('#4d4d4d');
      for (const name of ['primaryBorderColor', 'tertiaryBorderColor']) expectClear(await outlines({ theme: 'base', themeVariables: { [name]: 'zzz' } }), name);
    });

    it('leave a page that only a browser can measure to the browser', async () => {
      const config = { theme: 'base', themeVariables: { background: 'oklch(0.2 0.02 260)', primaryTextColor: '#ffffff' } } as const;
      const { frames } = await outlines(config);
      expect(frames[0]).toBe('#d2d4d9');
      const { host } = await hostWith({});
      expect((await host.render('oklch', LANE, { config })).svg).toMatch(/class="bpmn-lane"[^>]* stroke="var\(--_pmpb\)"/);
      expect((await host.render('oklch', LANE, { config })).svg).toMatch(/class="bpmn-event-inner"[^>]* stroke="var\(--_pmr\)"/);
      for (const themeVariables of [{ background: '#111827', primaryColor: 'oklch(0.3 0.03 260)', tertiaryColor: 'oklch(0.3 0.03 260)' }, { background: '#ffffff', textColor: 'oklch(0.95 0 0)' }]) {
        const { svg } = await host.render('oklch-colors', LANE, { config: { theme: 'base', themeVariables } });
        expect(svg).toMatch(/class="bpmn-lane"[^>]* stroke="var\(--_pmpb\)"/);
        expect(svg).toMatch(/class="bpmn-task"[^>]* stroke="var\(--_pmsb\)"/);
      }
      // The rule cannot measure a page that shows through.
      for (const theme of ['base', 'neo', 'redux', 'forest']) {
        const themeVariables = { background: 'transparent', textColor: 'oklch(0.25 0.03 260)', primaryTextColor: 'oklch(0.25 0.03 260)' };
        const { svg } = await host.render('oklch-open', LANE, { config: { theme, themeVariables } });
        // Neither the rule nor a color mixed with the text, which was not measured.
        expect(svg).toMatch(/class="bpmn-lane"[^>]* stroke="var\(--_pmpb[14]\)"/);
        expect(svg).toMatch(/class="bpmn-task"[^>]* stroke="var\(--_pmsb[14]\)"/);
      }
      // Nor a box that shows the page.
      const ringOn = async (theme: string, themeVariables: object) => /class="bpmn-event-inner"[^>]* stroke="var\((--_\w+)\)"/.exec((await host.render('clear-box', LANE, { config: { theme, themeVariables } })).svg)![1];
      expect(await ringOn('default', { mainBkg: 'transparent', stepBorder: 'oklch(0.35 0.1 260)' })).toMatch(/^--_pmsb/);
      expect(await ringOn('base', { mainBkg: 'transparent', background: '#808080', nodeBorder: '#7f7f7f', textColor: '#818181' })).not.toBe('--_pmr');
      expect(await ringOn('auto', { mainBkg: 'transparent' })).toBe('--_pmsb1');
      for (const [theme, border] of [['default', 'oklch(0.9 0.05 260)'], ['forest', 'oklch(0.75 0.12 130)']]) {
        const { svg } = await host.render('oklch-border', LANE, { config: { theme, themeVariables: { stepBorder: border } } });
        expect(svg).toMatch(/class="bpmn-event-inner"[^>]* stroke="var\(--_pmr\)"/);
      }
      for (const border of [{}, { primaryBorderColor: '#1e293b' }]) {
        const box = { theme: 'base', themeVariables: { primaryColor: 'oklch(0.3 0.1 260)', primaryTextColor: '#ffffff', ...border } } as const;
        expect((await host.render('oklch-box', LANE, { config: box })).svg).toMatch(/class="bpmn-event-inner"[^>]* stroke="var\(--_pmr\)"/);
      }
    });

    it('show the ring of a non-interrupting event on a dark box', async () => {
      const { host } = await hostWith({ cssVariables: false });
      const source = 'process-map\nstart s\ntask t "Check"\nboundary:timer b "Late" on t non-interrupting\nend e\ns --> t --> e\nb --> e';
      const { svg } = await host.render('waiting', source, { config: { theme: 'base', themeVariables: { background: '#ffffff', primaryColor: '#1e3a8a', primaryTextColor: '#ffffff' } } });
      expect(svg).toMatch(/class="bpmn-event-waiting-inner"[^>]* stroke="#ffffff"/);
      // Where the border and the text are both faint on the box, black or white is left.
      for (const [background, box, faint, ring] of [['#000000', '#eeeeee', '#dddddd', '#000000'], ['#ffffff', '#333333', '#222222', '#ffffff']]) {
        const { svg } = await host.render('faint', source, { config: { theme: 'base', themeVariables: { background, mainBkg: box, nodeBorder: faint, nodeTextColor: faint } } });
        expect(svg).toMatch(new RegExp(`class="bpmn-event-waiting-inner"[^>]* stroke="${ring}"`));
      }
    });

    describe('with the theme auto', () => {
      /** The variable that a shape is drawn with, and its value in the light and in the dark palette. */
      const palettes = async (shape: string, themeVariables?: object) => {
        const { host } = await hostWith({});
        const { svg } = await host.render('auto', LANE, { config: { theme: 'auto', ...(themeVariables && { themeVariables }) } });
        const alias = new RegExp(`class="${shape}"[^>]* stroke="var\\((--_\\w+)\\)"`).exec(svg)![1];
        return { alias, values: [...svg.matchAll(new RegExp(`${alias}:([^;}]+)`, 'g'))].map(match => match[1]) };
      };

      it('measures pools in each palette, and keeps the clear steps', async () => {
        const lane = await palettes('bpmn-lane');
        expect(lane.alias).toBe('--_pmpb');
        expect(lane.values).toHaveLength(2);
        for (const value of lane.values) expect(value).toContain('var(--mermaid-clusterBorder,color(from');
        for (const shape of ['bpmn-task', 'bpmn-event-inner']) expect((await palettes(shape)).alias).toBe('--_pmsb1');
      });

      it('takes the mix on an open page, which has nothing to measure', async () => {
        const open = { background: 'transparent' };
        expect((await palettes('bpmn-lane', open)).alias).toBe('--_pmpb2');
        expect((await palettes('bpmn-task', open)).alias).toBe('--_pmsb1');
      });

      it('measures steps and rings where the author changed what is behind them', async () => {
        expect((await palettes('bpmn-task', { background: '#111827' })).alias).toBe('--_pmsb');
        expect((await palettes('bpmn-event-inner', { background: '#111827' })).alias).toBe('--_pmr');
        expect((await palettes('bpmn-event-inner', { mainBkg: '#1e3a8a' })).alias).toBe('--_pmr');
        expect((await palettes('bpmn-task', { primaryBorderColor: '#eeeeee' })).alias).toBe('--_pmsb1');
        expect((await palettes('bpmn-event-inner', { primaryBorderColor: '#eeeeee' })).alias).toBe('--_pmr');
        // Three limits choose between four colors: the border, the text in the box, black and white.
        const ring = await palettes('bpmn-event-inner', { mainBkg: '#374151' });
        for (const value of ring.values) expect(value.match(/\*1e9/g)).toHaveLength(3);
      });
    });

    it.each(['default', 'dark', 'base', 'auto'] as const)('follow the CSS of the page in the theme %s', async theme => {
      const { host } = await hostWith({});
      const { svg } = await host.render('live', LANE, { config: { theme } });
      for (const [shape, names] of [['bpmn-lane', ['poolBorder', 'clusterBorder']], ['bpmn-task', ['stepBorder', 'nodeBorder']]] as const) {
        const alias = new RegExp(`class="${shape}"[^>]* stroke="var\\((--_\\w+)\\)"`).exec(svg)![1];
        const declared = svg.split(`${alias}:`)[1].split(';')[0];
        for (const name of names) expect(svg, `${shape}: ${declared}`).toContain(`--mermaid-${name},`);
        expect(declared).toContain(`var(--mermaid-${names[0]},`);
      }
    });
  });
});

describe('Mermaid external host error recovery', () => {
  it('rejects malformed BPMN and renders a corrected diagram with the same ID', async () => {
    const id = 'test-bpmn-recovery';
    const prior = await mermaid.render(id, LINEAR_PROCESS);
    expect(prior.svg).toContain('Simple Linear Process');

    const malformed = 'process-map\naccTitle: Rejected BPMN\n}';
    await expect(mermaid.render(id, malformed)).rejects.toThrow(/line 3, column 1: unexpected }/);

    const corrected = `process-map
accTitle: Corrected BPMN
start s1 "Restart"
end e1 "Resolved"
s1 --> e1`;
    const { svg } = await mermaid.render(id, corrected);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    expect(root.querySelector('title')?.textContent).toBe('Corrected BPMN');
    expect(Array.from(root.querySelectorAll('g > text'), element => element.textContent)).toEqual(['Restart', 'Resolved']);
    expect(root.querySelector('path.bpmn-flow-sequence + polygon.bpmn-arrow')).not.toBeNull();
  });
});

describe('Mermaid host limits and rework', () => {
  it('routes a return and a self loop without losing the exit', async () => {
    const source = `process-map
start s "Open"
task:user a "Check"
xor b "Complete?"
end e "Done"
s --> a
a --> a: "retry"
a --> b
b --> a: "revise"
b --> e: "yes"`;
    const { svg } = await mermaid.render('rework', source);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    expect(root.querySelectorAll('path.bpmn-flow-conditional')).toHaveLength(3);
    expect(root.querySelectorAll('.bpmn-arrow')).toHaveLength(5);
    expect(root.textContent).toContain('revise');
    expect(svg).not.toMatch(/NaN|Infinity/);
  });

  it('honors per-render limits on nodes and edges', async () => {
    for (const limits of [{ maxNodes: 2 }, { maxEdges: 1 }]) {
      await expect(mermaid.render('limited', LINEAR_PROCESS, { config: { limits } })).rejects.toMatchObject({ code: 'LIMIT' });
    }
  });

  it('retains physical error lines after front matter', async () => {
    const source = '---\ntitle: Review\n---\nprocess-map\n  }';
    await expect(mermaid.render('preamble', source)).rejects.toThrow(/line 5, column 3: unexpected/);
    expect(await mermaid.parse(source, { suppressErrors: true })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// What a Mermaid 13 host expects of every plugin
// ---------------------------------------------------------------------------
describe('Mermaid 13 contract', () => {
  const sources = corpusFiles.map(file => [file, readFileSync(resolve(EXAMPLES_DIR, file), 'utf-8')] as const);
  const SMALL = 'process-map\nstart s "Go"\ntask:user t "Check"\nend e "Done"\ns --> t --> e';
  const parsed = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;

  it.each(sources)('%s renders without a warning, and the same way twice', async (_file, source) => {
    const host = async () => {
      const instance = createMermaid();
      instance.initialize({ deterministic: true });
      await instance.registerPlugins([bpmnPlugin]);
      return instance.render('same', source);
    };
    const [first, second] = [await host(), await host()];
    expect(first.warnings).toEqual([]);
    expect(first.svg).toBe(second.svg);
  });

  it.each(sources)('%s has a model that can cross a worker boundary', async (_file, source) => {
    const { parse: result } = await mermaid.prepare(source);
    expect(structuredClone(result.model)).toEqual(result.model);
  });

  it('reports every problem at its own position', async () => {
    const problems = async (source: string) => {
      const error = await mermaid.parse(source).then(() => undefined, caught => caught as MermaidError);
      return error!.diagnostics.map(({ code, message, range }) => ({ code, message, text: source.slice(range.start, range.end) }));
    };
    expect((await problems('process-map\nstart s "Go"\ntaks:user t "Check"\nend e "Done"\ns -> t\nt --> e')).map(({ code, text }) => [code, text])).toEqual([
      ['UNKNOWN_STATEMENT', 'taks'],
      ['INVALID_FLOW', '->'],
    ]);
    const [missing] = await problems('process-map\nstart begin "Go"\nend e "Done"\nbegn --> e');
    expect(missing).toMatchObject({ code: 'UNDEFINED_NODE_REF', text: 'begn' });
    expect(missing.message).toContain('Did you mean begin?');
  });

  it('draws bad BPMN with a warning instead of refusing it', async () => {
    const { warnings, svg } = await mermaid.render('warned', 'process-map\npool a "A" {\n  task x "X"\n}\npool b "B" {\n  task y "Y"\n}\nx --> y');
    expect(warnings.map(warning => warning.code)).toEqual(['CROSS_POOL_SEQUENCE_FLOW']);
    expect(parsed(svg).querySelector('path.bpmn-flow-sequence')).not.toBeNull();
  });

  it('reads its options and its title from front matter', async () => {
    const wide = await mermaid.render('options', `---\ntitle: Quarterly check\nconfig:\n  bpmn:\n    rankSpacing: 120\n    fontSize: 20\n    useMaxWidth: false\n---\n${SMALL}`);
    const plain = await mermaid.render('options', SMALL);
    const root = parsed(wide.svg);
    expect(root.querySelector('text.bpmn-title')?.textContent).toBe('Quarterly check');
    expect(root.querySelector('title')?.textContent).toBe('Quarterly check');
    expect(Number(root.getAttribute('width'))).toBeGreaterThan(plain.width + 200);
    expect(root.querySelector('.bpmn-text')?.getAttribute('font-size')).toBe('20');
    expect(parsed(plain.svg).getAttribute('width')).toBe('100%');
  });

  describe('levels of detail', () => {
    const LEVELS = `process-map
title Order to cash
start s "Order"
subprocess credit "Check credit" {
  lane clerk "Credit clerk" {
    task:user a "Review the account"
  }
  lane boss "Credit manager" {
    subprocess b "Decide" {
      task:user c "Set the limit"
    }
  }
  a --> b
}
end e "Cash"
s --> credit --> e`;
    const front = (...options: string[]) => `---\nconfig:\n  process-map:\n${options.map(option => `    ${option}\n`).join('')}---\n${LEVELS}`;
    const shown = (svg: string) => [...parsed(svg).querySelectorAll('g > text')].map(element => element.textContent);

    it('draws lanes in a sub-process where it stands', async () => {
      const { svg, warnings } = await mermaid.render('levels-open', LEVELS);
      expect(warnings).toEqual([]);
      expect(shown(svg)).toEqual(expect.arrayContaining(['Check credit', 'Credit clerk', 'Credit manager', 'Set the limit']));
      expect(parsed(svg).querySelectorAll('rect.bpmn-lane')).toHaveLength(2);
      expect(parsed(svg).querySelector('rect.bpmn-pool')).toBeNull();
    });

    it('folds with a depth, or with the statement that flowcharts use', async () => {
      const stages = ['Order to cash', 'Order', 'Check credit', 'Cash'];
      for (const source of [front('depth: 0'), `${LEVELS}\ncredit@{ view: collapsed }`]) {
        const { svg } = await mermaid.render('levels-folded', source);
        expect(shown(svg).sort()).toEqual([...stages].sort());
        expect(parsed(svg).querySelector('desc')?.textContent).toBe('3 process elements and 2 connections.');
      }
      expect(shown((await mermaid.render('levels-one', front('depth: 1'))).svg)).not.toContain('Set the limit');
    });

    it('draws one sub-process as a page', async () => {
      const { svg } = await mermaid.render('levels-page', front('depth: 0', 'focus: credit'));
      const root = parsed(svg);
      expect(root.querySelector('title')?.textContent).toBe('Check credit');
      expect(root.querySelectorAll('rect.bpmn-pool')).toHaveLength(1);
      expect(shown(svg)).toEqual(expect.arrayContaining(['Credit clerk', 'Review the account', 'Decide']));
      expect(shown(svg)).not.toContain('Order');
      const { text } = await mermaid.render('levels-page', front('depth: 0', 'focus: credit'), { format: 'ascii' });
      expect(text).toContain('├─ Credit clerk ─');
      const list = (await mermaid.render('levels-list', front('focus: credit'), { format: 'ascii', ascii: { maxWidth: 20 } })).text;
      expect(list.split('\n')).toContain('[a] Check credit / Credit clerk | user | Review the account');
    });

    it('says when the page it is asked for is not there, but not about a setting of the site', async () => {
      const { warnings, svg } = await mermaid.render('levels-none', front('focus: nowhere'));
      expect(warnings.map(warning => warning.code)).toEqual(['FOCUS_NOT_FOUND']);
      expect(shown(svg)).toContain('Set the limit');
      expect((await mermaid.render('levels-site', LEVELS, { config: { 'process-map': { focus: 'nowhere' } } } as never)).warnings).toEqual([]);
    });

    it('checks what it does not draw', async () => {
      await expect(mermaid.parse(front('depth: 0').replace('a --> b', 'a --> x'))).rejects.toThrow(/"x"/);
    });
  });

  it('carries both palettes for theme auto, scoped to the diagram', async () => {
    const { svg } = await mermaid.render(':r1:', SMALL, { config: { theme: 'auto' } });
    const root = parsed(svg);
    const scope = root.getAttribute('data-p');
    const sheet = root.querySelector('style')?.textContent ?? '';
    expect(scope).toMatch(/^p-[a-z0-9]+$/);
    expect(sheet).toMatch(new RegExp(`^svg\\[data-p=${scope}\\]\\{.+\\}@media \\(prefers-color-scheme:dark\\)\\{svg\\[data-p=${scope}\\]\\{.+\\}\\}$`));
    for (const name of new Set([...svg.matchAll(/(?:fill|stroke)="var\((--[\w-]+)/g)].map(match => match[1]))) {
      expect(sheet, name).toContain(`${name}:`);
    }
    expect((await mermaid.render('fixed', SMALL)).svg).not.toContain('<style');
  });

  it('keeps hostile text as text, wherever it is written', async () => {
    const payloads = ['</text></svg><script>alert(1)</script>', '\" onload=\"alert(1)', '<img src=x onerror=alert(1)>', 'javascript:alert(1)', '#60;script#62;', '&lt;b&gt;'];
    for (const payload of payloads) {
      const text = payload.replace(/"/g, '#quot;');
      const source = `process-map\ntitle ${text}\naccTitle: ${text}\naccDescr: ${text}\npool p "${text}" {\n  lane l "${text}" {\n    group g "${text}" {\n      task t "${text}"\n    }\n    note n "${text}"\n    end e "${text}"\n  }\n}\nt --> e: "${text}"\nn --- t`;
      const { svg } = await mermaid.render('hostile', source);
      const tags = new Set([...svg.matchAll(/<([a-z]+)/gi)].map(match => match[1]));
      expect([...tags].filter(tag => !['svg', 'title', 'desc', 'g', 'path', 'polygon', 'circle', 'rect', 'text', 'tspan'].includes(tag)), payload).toEqual([]);
      const attributes = [...parsed(svg).querySelectorAll('*')].flatMap(element => element.getAttributeNames());
      expect(attributes.filter(name => /^on|href/i.test(name)), payload).toEqual([]);
    }
  });
});
