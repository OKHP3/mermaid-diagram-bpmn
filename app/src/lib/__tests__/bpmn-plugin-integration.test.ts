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
import { bpmnPlugin, MERMAID_VERSION_TARGET } from '../bpmn-plugin';
import { DETECTOR_KEY } from '../bpmn-detector';
import { parse } from '../bpmn-parser';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXAMPLES_DIR = resolve(__dirname, '../../../examples');
const corpusFiles = readdirSync(EXAMPLES_DIR).filter(file => file.endsWith('.mmd')).sort();

const LINEAR_PROCESS = readFileSync(resolve(EXAMPLES_DIR, '01-linear-process.mmd'), 'utf-8');
const mermaid = createMermaid();

const ANNOTATION = `bpmn-beta
start s1 "Start"
task t1 "Review request"
note n1 "See SLA policy"
end e1 "Done"
s1 --> t1
t1 --> e1
t1 --- n1`;

const INTERMEDIATE_EVENT = `bpmn-beta
start s1 "Start"
intermediate i1 "Validated"
end e1 "Done"
s1 --> i1
i1 --> e1`;

const COLLAPSED_SUBPROCESS = `bpmn-beta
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
    const model = parse(source);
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
    expect(root.querySelectorAll('rect.bpmn-pool')).toHaveLength(pools.length);
    expect(root.querySelectorAll('rect.bpmn-lane')).toHaveLength(lanes.length);
    expect(root.querySelectorAll('rect.bpmn-task')).toHaveLength(
      nodes.filter(node => node.kind === 'task' || node.kind === 'subprocess').length,
    );
    expect(root.querySelectorAll('polygon.bpmn-gateway')).toHaveLength(
      nodes.filter(node => node.kind === 'gateway').length,
    );
    // BPMN draws one ring per event; only an intermediate event carries a second, inner ring.
    expect(root.querySelectorAll('circle.bpmn-event, circle.bpmn-event-end')).toHaveLength(
      nodes.filter(node => node.kind === 'event').length,
    );
    expect(root.querySelectorAll('circle.bpmn-event-end')).toHaveLength(
      nodes.filter(node => node.position === 'end').length,
    );
    expect(root.querySelectorAll('circle.bpmn-event-inner')).toHaveLength(
      nodes.filter(node => node.position === 'intermediate').length,
    );

    const flowElements = root.querySelectorAll('[class^="bpmn-flow-"]');
    const flowClasses = Array.from(flowElements, element => element.getAttribute('class')).sort();
    expect(flowClasses).toEqual(flows.map(flow => flow.kind === 'association'
      ? 'bpmn-flow--association'
      : `bpmn-flow-${flow.kind}`).sort());
    expect(root.querySelectorAll('polygon.bpmn-arrow')).toHaveLength(
      flows.filter(flow => flow.kind !== 'message' && flow.kind !== 'association').length,
    );
    expect(root.querySelectorAll('polygon.bpmn-arrow-open')).toHaveLength(
      flows.filter(flow => flow.kind === 'message').length,
    );
    expect(root.querySelectorAll('.bpmn-slash')).toHaveLength(
      flows.filter(flow => flow.kind === 'default').length,
    );

    // Labels are wrapped into lines, never truncated: every word of every label is drawn.
    const squash = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, '');
    const labels = Array.from(root.querySelectorAll('g > text'), element => squash(element.textContent)).sort();
    const nodeLabels = nodes.map(({ label }) => squash(label));
    const participantLabels = [...pools, ...lanes].map(participant => squash(participant.label));
    const flowLabels = flows.flatMap(flow => flow.label ? [squash(flow.label)] : []);
    expect(labels).toEqual([...nodeLabels, ...participantLabels, ...flowLabels].sort());
    expect(svg).not.toContain('\u2026');
    for (const node of nodes) {
      expect(root.querySelector(`[data-ast="${node.kind}:${node.id}"]`)?.getAttribute('aria-label')).toBe(node.label ?? '');
    }

    // Every flow is one path on horizontal and vertical lines with rounded corners.
    for (const element of flowElements) {
      expect(element.localName).toBe('path');
      expect(element.getAttribute('d')).not.toMatch(/NaN|Infinity/);
    }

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
  it('renders the BPMN text annotation bracket and a dotted association without an arrowhead', async () => {
    const { svg } = await mermaid.render('test-annotation', ANNOTATION);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    expect(root.querySelector('rect.bpmn-annotation-body + path.bpmn-annotation + text')?.textContent)
      .toBe('See SLA policy');
    // The bracket is open on the right: three strokes and no closing segment.
    expect(root.querySelector('path.bpmn-annotation')?.getAttribute('d')).not.toMatch(/Z/i);
    const association = root.querySelector('path.bpmn-flow--association');
    expect(association?.getAttribute('d')?.match(/[Mm]/g)?.length).toBeGreaterThan(1);
    expect(association?.parentElement?.querySelector('.bpmn-arrow, .bpmn-arrow-open')).toBeNull();
  });
});

describe('Mermaid external host text', () => {
  it('preserves literal punctuation and markup-like text in labels', async () => {
    const source = `bpmn-beta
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

  it('draws participants, branches, and message flows in the text format', async () => {
    const source = readFileSync(resolve(EXAMPLES_DIR, '06-cross-pool-collaboration.mmd'), 'utf-8');
    const { diagramType, text, columns, rows } = await mermaid.render('test-cross-pool-text', source, { format: 'ascii' });
    expect(diagramType).toBe(DETECTOR_KEY);
    const lines = text.split('\n');
    expect(lines[0]).toBe('Cross-Pool Vendor Collaboration');
    expect(rows).toBe(lines.length);
    expect(columns).toBe(Math.max(...lines.map(line => [...line].length)));
    for (const line of lines) expect(line).toBe(line.trimEnd());
    // Both pools are framed and named, with their lanes.
    for (const name of ['Company', 'Procurement', 'Vendor', 'Vendor Operations']) expect(text).toContain(`\u2502 ${name} `);
    // Typed tasks carry their type on the top border, and their full name inside the box.
    expect(text).toContain('\u256d\u2500 send \u2500');
    expect(text).toContain('\u256d\u2500 receive \u2500');
    expect(text).toContain('Send PO to');
    // Gateways, end events, arrowheads, branch labels and dotted message flows are drawn.
    expect(text).toContain('<X>');
    expect(text).toContain('(\u25cf)');
    expect(text).toMatch(/\u2500\u25b6/);
    expect(text).toMatch(/yes/);
    expect(text).toContain('\u250a');
    expect(text).toContain('\u25bc');
  });

  it('prints a title above the text drawing only when the source sets one', async () => {
    const untitled = await mermaid.render('test-text-untitled', 'bpmn-beta\ntask a "A"\ntask b "B"\na --> b', { format: 'ascii' });
    expect(untitled.text).not.toContain('BPMN Diagram');
    expect(untitled.text.split('\n')[0]).toContain('\u256d');
    const titled = await mermaid.render('test-text-titled', 'bpmn-beta\naccTitle: Handoff\ntask a "A"\ntask b "B"\na --> b', { format: 'ascii' });
    expect(titled.text.split('\n').slice(0, 2)).toEqual(['Handoff', '']);
  });

  it('draws the text format in 7-bit ASCII on request', async () => {
    const { text } = await mermaid.render('test-ascii-charset', LINEAR_PROCESS, { format: 'ascii', ascii: { charset: 'ascii' } });
    expect(text).toMatch(/^[\x20-\x7e\n]+$/);
    expect(text).toContain('+- user -');
    expect(text).toContain('( )---');
    expect(text).toContain('>(@)');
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
    expect(Array.from(rings, ring => [ring.getAttribute('class'), ring.getAttribute('r')]))
      .toEqual([['bpmn-event', '18'], ['bpmn-event-inner', '15']]);
  });
});

// ---------------------------------------------------------------------------
// Collapsed subprocess — task footprint and centered plus marker through
// Mermaid's plugin path, independent of the React renderer snapshots.
// ---------------------------------------------------------------------------
describe('Mermaid external host collapsed subprocess', () => {
  it('emits a task-sized rounded rectangle with a boxed plus marker', async () => {
    const { svg } = await mermaid.render('test-collapsed-subprocess', COLLAPSED_SUBPROCESS);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const rect = root.querySelector('rect.bpmn-task');
    expect(rect?.getAttribute('width')).toBe('132');
    expect(rect?.getAttribute('height')).toBe('64');
    expect(rect?.getAttribute('rx')).toBe('8');
    expect(rect?.parentElement?.querySelector('text')?.textContent).toBe('Process Order');

    const left = Number(rect?.getAttribute('x'));
    const top = Number(rect?.getAttribute('y'));
    const centerX = left + 66;
    const markerY = top + 64 - 9;
    const box = rect?.parentElement?.querySelector('rect.bpmn-subprocess-marker');
    expect(['x', 'y', 'width', 'height'].map(name => Number(box?.getAttribute(name))))
      .toEqual([centerX - 6, markerY - 6, 12, 12]);
    const markers = rect?.parentElement?.querySelectorAll('line.bpmn-subprocess-marker') ?? [];
    const endpoints = Array.from(markers, line => ['x1', 'y1', 'x2', 'y2'].map(name => Number(line.getAttribute(name))));
    expect(endpoints).toEqual([
      [centerX - 3.5, markerY, centerX + 3.5, markerY],
      [centerX, markerY - 3.5, centerX, markerY + 3.5],
    ]);
  });
});

describe('Mermaid external host theme variables', () => {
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
});

describe('Mermaid external host error recovery', () => {
  it('rejects malformed BPMN and renders a corrected diagram with the same ID', async () => {
    const id = 'test-bpmn-recovery';
    const prior = await mermaid.render(id, LINEAR_PROCESS);
    expect(prior.svg).toContain('Simple Linear Process');

    const malformed = 'bpmn-beta\naccTitle: Rejected BPMN\n}';
    await expect(mermaid.render(id, malformed)).rejects.toThrow(/Line 3: unexpected }/);

    const corrected = `bpmn-beta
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
    const source = `bpmn-beta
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
    for (const name of ['retry', 'revise', 'yes']) {
      expect(Array.from(root.querySelectorAll('g.bpmn-edge-label > text'), element => element.textContent)).toContain(name);
    }
    expect(svg).not.toMatch(/NaN|Infinity/);
  });

  it('honors per-render limits on nodes and edges', async () => {
    for (const limits of [{ maxNodes: 2 }, { maxEdges: 1 }]) {
      await expect(mermaid.render('limited', LINEAR_PROCESS, { config: { limits } })).rejects.toMatchObject({ code: 'LIMIT' });
    }
  });

  it('refuses an arrow to an ID that nobody declared', async () => {
    const source = LINEAR_PROCESS.replace(/--> e1\b/, '--> el');
    expect(source).not.toBe(LINEAR_PROCESS);
    await expect(mermaid.render('ghost', source)).rejects.toThrow(/Line \d+: Flow references undefined target node "el"/);
  });

  it('retains physical error lines after front matter', async () => {
    const source = '---\ntitle: Review\n---\nbpmn-beta\n  }';
    await expect(mermaid.render('preamble', source)).rejects.toThrow(/Line 5: unexpected/);
    expect(await mermaid.parse(source, { suppressErrors: true })).toBe(false);
  });
});
