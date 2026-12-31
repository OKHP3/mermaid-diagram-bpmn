/**
 * The page behind a step: reading the line, refusing unsafe addresses, and drawing
 * and writing what is left, through the real Mermaid host.
 *
 * @vitest-environment happy-dom
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMermaid } from 'mermaid';
import { analyze } from '../bpmn-analyze';
import { isStep } from '../bpmn-db';
import { fold } from '../bpmn-fold';
import { bpmnFolding } from '../bpmn-folding';
import { layoutGraph } from '../bpmn-layout';
import { safeHref } from '../bpmn-links';
import { parse, parseSource } from '../bpmn-parser';
import { bpmnPlugin, textList } from '../bpmn-plugin';
import { buildScene } from '../bpmn-scene';
import { bpmnSteps, stepsText, writeSteps } from '../bpmn-steps';
import type { Step } from '../bpmn-steps';
import { randomDiagram } from './support/random-diagram';

const d = (...lines: string[]) => ['process-map', 'task a "Check the order"', ...lines].join('\n');
const linkOf = (source: string, id = 'a') => parse(source).getNodes().find(node => node.id === id)!.link;
const issues = (source: string) => parseSource(source).issues.map(({ code, severity, line }) => `${severity} ${code} ${line}`);

const PROCESS = `process-map
title Orders
start s "Order received"
task:user a "Check the order"
subprocess credit "Check credit" {
  task b "Look it up"
}
xor g
end e "Done"
s --> a --> credit --> g --> e
click a href "#act-001" "Why this step"
click credit href "https://example.com/rule?a=1&b=2" "The rule" _blank
click b href "stories.md#b"
click g href "stories.md#g"`;

const host = async (options = {}, plugins = [bpmnPlugin, bpmnFolding]) => {
  const mermaid = createMermaid();
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', ...options });
  await mermaid.registerPlugins(plugins);
  return mermaid;
};
const drawn = async (source: string, options = {}) => {
  const box = document.createElement('div');
  box.innerHTML = (await (await host(options)).render('links', source)).svg;
  return box.querySelector('svg')!;
};
const anchors = (svg: Element) => Array.from(svg.querySelectorAll('a'), a => `${a.getAttribute('aria-label')} -> ${a.getAttribute('href')}`).sort();

afterEach(() => vi.restoreAllMocks());

describe('reading a link', () => {
  it('has the spelling of a flowchart, with or without href, tooltip and target', () => {
    expect(linkOf(d('click a href "#act-001" "Why this step"'))).toEqual({ href: '#act-001', tip: 'Why this step' });
    expect(linkOf(d('click a "https://example.com"'))).toEqual({ href: 'https://example.com' });
    expect(linkOf(d('click a href "x.md" "Why" _blank %% note'))).toEqual({ href: 'x.md', tip: 'Why', target: '_blank' });
    expect(linkOf(d('click a href "x.md" _top'))).toEqual({ href: 'x.md', target: '_top' });
    expect(linkOf(d('click a href "x.md" "The #quot;why#quot;"'))!.tip).toBe('The "why"');
  });

  it('can stand anywhere, also before the element and inside a block', () => {
    expect(linkOf('process-map\nclick a href "#a"\npool p "P" {\nclick a2 href "#a2"\ntask a\ntask a2\n}', 'a2')).toEqual({ href: '#a2' });
    expect(issues('process-map\npool p "P"\n  task a\nclick a href "#a"\n  task b')).toEqual([]);
  });

  it('leaves an element that is called click alone', () => {
    const source = 'process-map\ntask click "Click"\ntask b\nclick --> b\nclick -- again --> b\nclick ==> b\nclick click href "#c"';
    expect(issues(source)).toEqual([]);
    expect(parse(source).getFlows()).toHaveLength(3);
    expect(linkOf(source, 'click')).toEqual({ href: '#c' });
  });

  it.each([
    ['click a', 'Write the address'], ['click', 'Write the address'], ['click a href https://example.com', 'Write the address'],
    ['click a call show()', 'Write the address'], ['click a href "#a" now', 'Write the address'], ['click a href "#a" "Why', 'Write the address'],
    ['click aa href "#a"', 'Did you mean a?'], ['note n "N"\nclick n href "#n"', 'not the id of an event, an activity or a gateway'],
  ])('reports %j', (line, message) => {
    const [found] = parseSource(d(line)).issues;
    expect(found).toMatchObject({ code: 'INVALID_LINK', severity: 'error' });
    expect(found.message).toContain(message);
  });

  it('points to the word when another one was meant', () => {
    expect(parseSource(d('clik a "#a"')).issues[0].message).toContain('Did you mean click?');
    expect(parseSource(d('link a "#a"')).issues[0].message).toContain('Did you mean click?');
  });

  it('keeps the last link of an element, and none when that one is refused', () => {
    expect(issues(d('click a href "#1"', 'click a href "#2"'))).toEqual(['warning REPEATED_LINE 4']);
    expect(linkOf(d('click a href "#1"', 'click a href "#2"'))).toEqual({ href: '#2' });
    expect(linkOf(d('click a href "#1"', 'click a href "javascript:x"'))).toBeUndefined();
  });

  it('gives editors the id, for rename and hover, and the statement', () => {
    const source = d('click a href "#a"');
    const { symbols, children } = analyze(source, 0);
    const reference = symbols.find(symbol => symbol.role === 'ref')!;
    expect(source.slice(reference.range.start, reference.range.end)).toBe('a');
    expect(children.map(child => child.type)).toEqual(['task', 'click']);
  });
});

describe('addresses', () => {
  it.each([
    '#act-001', '/stories#a', './a.md', '../a.md', 'a b.md', 'a.md?x=1&60=2', 'https://example.com/a?b=%3Cc%3E&d=100%', 'HTTP://example.com',
    'mailto:a@example.com?subject=Why&body=a%0Ab', '#caf\u00e9', '#\u0915\u094d\u200d\u0937', '?q=a:b', '#a:b', 'docs/a:b.md',
  ])('keeps %j as it is written', address => expect(safeHref(address)).toBe(address));

  it.each([
    '', ' ', 'javascript:alert(1)', ' JavaScript:alert(1)', 'java\tscript:alert(1)', 'java\u200bscript:alert(1)', 'java\u200dscript:alert(1)',
    '\u0001javascript:alert(1)', 'javascript&colon;alert(1)', 'javascript&#58;alert(1)', 'java&#x73;cript:alert(1)', 'javascript#58;alert(1)',
    'javascript%3Aalert(1)', 'javascript%253Aalert(1)', '%6aavascript:alert(1)', 'java\\nscript:alert(1)', 'vbscript:x', 'data:text/html,x',
    'file:///etc/passwd', 'ftp://example.com', 'blob:x', 'slack:x', '//example.com', '\\\\example.com', '/\\example.com', '%2f%2fexample.com', '<a>',
  ])('refuses %j', address => expect(safeHref(address)).toBeUndefined());

  it('says so, and draws the diagram without the link', async () => {
    const source = d('click a href "javascript:alert(1)" "Why"');
    expect(issues(source)).toEqual(['warning LINK_REFUSED 3']);
    const svg = await drawn(source);
    expect(svg.querySelector('a')).toBeNull();
    expect(svg.getAttribute('role')).toBe('graphics-document');
    expect(svg.outerHTML).not.toMatch(/javascript|underline/);
  });
});

describe('drawing a link', () => {
  it('makes the whole shape a link, and names the page behind it', async () => {
    const svg = await drawn(PROCESS);
    expect(anchors(svg)).toEqual([
      'Exclusive gateway: g -> stories.md#g', 'Task: Look it up -> stories.md#b',
      'The rule: Check credit -> https://example.com/rule?a=1&b=2', 'User task: Check the order -> #act-001',
    ]);
    const link = svg.querySelector('a[href="#act-001"]')!;
    expect(link.querySelector('title')!.textContent).toBe('Why this step');
    expect(link.querySelector('.bpmn-task')).not.toBeNull();
    expect(link.querySelector('text')!.getAttribute('text-decoration')).toBe('underline');
    // A screen reader does not look inside an image.
    expect(link.closest('[role="img"]')).toBeNull();
    expect(svg.getAttribute('role')).toBe('graphics-document');
  });

  it('opens a new tab only when the text says so, and tells that page nothing', async () => {
    const svg = await drawn(PROCESS);
    expect(svg.querySelector('a[href^="https"]')!.getAttribute('target')).toBe('_blank');
    expect(svg.querySelector('a[href^="https"]')!.getAttribute('rel')).toBe('noopener noreferrer');
    expect(svg.querySelector('a[href^="#"]')!.hasAttribute('target')).toBe(false);
  });

  it('draws a diagram without links as before', async () => {
    const svg = await drawn(PROCESS.replace(/^click.*$/gm, ''));
    expect(svg.getAttribute('role')).toBe('graphics-document');
    expect(svg.querySelectorAll('a, [text-decoration], .bpmn-link-box')).toHaveLength(0);
  });

  it('keeps to what the site allows', async () => {
    expect(anchors(await drawn(PROCESS, { securityLevel: 'stricter' }))).toHaveLength(3);
    expect(anchors(await drawn(PROCESS, { securityLevel: 'stricter' })).join()).not.toContain('https');
    expect((await drawn(PROCESS, { securityLevel: 'stricter' })).querySelector('.bpmn-link-box')).toBeNull();
  });
});

describe('links and folding', () => {
  const folded = `${PROCESS}\ncredit@{ view: collapsed }`;

  it('leaves out the links of what is folded away, and keeps that of the box', async () => {
    expect(anchors(await drawn(folded))).toEqual([
      'Exclusive gateway: g -> stories.md#g', 'The rule: Check credit -> https://example.com/rule?a=1&b=2', 'User task: Check the order -> #act-001',
    ]);
  });

  it('opens the box with a click on it, and the page with a click on its mark', async () => {
    const element = document.body.appendChild(document.createElement('div'));
    await (await host()).mount(element, folded).ready;
    const box = element.querySelector('[aria-expanded="false"]')!;
    const mark = element.querySelector('a[href^="https"]')!;
    // One control inside another would leave a keyboard and a screen reader with only one of them.
    expect(element.querySelector('[role="button"] a, a [role="button"]')).toBeNull();
    mark.addEventListener('click', event => event.preventDefault());
    mark.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(element.querySelector('[aria-expanded="false"]')).toBe(box);
    box.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await vi.waitFor(() => expect(element.querySelector('[aria-expanded="true"]')).not.toBeNull());
    expect(anchors(element)).toContain('Task: Look it up -> stories.md#b');
    element.remove();
  });
});

describe('links in the written steps and lists', () => {
  it('come after the step they belong to', () => {
    expect(stepsText(bpmnSteps(PROCESS)).split('\n').slice(3)).toEqual([
      '1. Start: Order received.',
      '2. Check the order. (Why this step: #act-001)',
      '3. Check credit. (The rule: https://example.com/rule?a=1&b=2)',
      '  3.1. Look it up. Not connected to any other step. (More about this step: stories.md#b)',
      '4. Paths meet here. (More about this step: stories.md#g)',
      '5. End: Done.',
    ]);
  });

  it('are in the list that stands in for a drawing in text', async () => {
    const parsed = bpmnPlugin.parse(PROCESS, { preprocessed: { bodyStart: 0 } } as Parameters<typeof bpmnPlugin.parse>[1]) as { model: Parameters<typeof textList>[0] };
    expect(textList(parsed.model)).toContain('[a] user | Check the order (Why this step: #act-001)');
  });

  it('are lost by no step, in any diagram, at any level', () => {
    const all = (steps: Step[]): Step[] => steps.flatMap(step => [step, ...all(step.steps)]);
    for (let seed = 1; seed <= 150; seed++) {
      const plain = randomDiagram(seed);
      const ids = parse(plain).getNodes().filter(isStep).map(node => node.id);
      const db = parse(`${plain}\n${ids.map(id => `click ${id} href "#${id}"`).join('\n')}`);
      for (const depth of [undefined, 0]) {
        const shown = fold(db, { depth });
        const expected = shown.getNodes().filter(isStep).map(node => `#${node.id}`).sort();
        const scene = buildScene(shown, layoutGraph(shown));
        expect(scene.items.flatMap(item => (item.link ? [item.link.href] : [])).sort(), `drawing ${seed}`).toEqual(expected);
        expect(all(writeSteps(db, { depth }).steps).map(step => step.link?.href).sort(), `steps ${seed}`).toEqual(expected);
      }
    }
  });
});
