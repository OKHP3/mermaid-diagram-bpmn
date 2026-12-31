/**
 * The generator and the checks promised on mermaid-js/mermaid#9252, tried here first: the text
 * keeps that spec's grammar and rules, the model comes back out of this project's parser, and the
 * checks pass on this project's layout and catch a planted fault for every rule.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { layoutGraph } from '../../bpmn-layout';
import { parseSource } from '../../bpmn-parser';
import { RULES, checkDrawing } from './geometry-checks';
import type { Drawing, Point, Rule } from './geometry-checks';
import { randomBpmn } from './random-bpmn';

const SEEDS = 400;
const seeds = Array.from({ length: SEEDS }, (_, seed) => seed);

// ── The grammar table of the spec, written down again as it stands in the issue ──
const ID = '[A-Za-z_]\\w*(?:-\\w+)*';
const NAME = `(?: (${ID}))?(?: "[^"\\\\]*")?`;
const TRIGGERS = 'none|message|timer|error|escalation|cancel|compensation|conditional|link|signal|terminate|parallel-multiple|multiple';
const STATEMENTS = {
  container: new RegExp(`^(pool|lane|group)${NAME}$`),
  event: new RegExp(`^(start|intermediate|throw|boundary|end)(?: (?:${TRIGGERS}))?${NAME}$`),
  gateway: new RegExp(`^(xor|and|or|event-gateway|complex)${NAME}$`),
  activity: new RegExp(`^(?:(?:user|service|receive|send|manual|script|rule) )?(task|subprocess|call)${NAME}$`),
  artifact: new RegExp(`^(data|data-input|data-output|data-collection|data-store|note)${NAME}$`),
  flow: new RegExp(`^(${ID}) (-->|-- [^"]+ -->|-\\.->|\\.\\.>|\\.\\.\\.) (${ID})$`),
};

interface Read { type: string; word: string; pool?: string }

/** Reads a text by the spec: grammar, placement by indentation, and the rules it calls clean. */
function problems(text: string): { problems: string[]; elements: Map<string, Read>; flows: number } {
  const [header, ...lines] = text.trimEnd().split('\n');
  const wrong: string[] = header === 'bpmn-beta LR' ? [] : [`header ${header}`];
  const elements = new Map<string, Read>();
  const flows: string[][] = [];
  const open: { indent: number; type: string; word: string; pool?: string }[] = [];
  for (const line of lines) {
    const indent = line.search(/\S/);
    const body = line.slice(indent);
    const flow = STATEMENTS.flow.exec(body);
    if (flow) { flows.push(flow.slice(1)); continue; }
    const type = Object.keys(STATEMENTS).find(key => STATEMENTS[key as keyof typeof STATEMENTS].test(body));
    if (!type) { wrong.push(`not a statement: ${body}`); continue; }
    const [, word, id] = STATEMENTS[type as keyof typeof STATEMENTS].exec(body)!;
    while (open.length && open[open.length - 1].indent >= indent) open.pop();
    const parent = open[open.length - 1];
    if (parent && parent.type !== 'container' && !(word === 'boundary' && parent.type === 'activity')) wrong.push(`${body} is in a ${parent.word}`);
    if (word === 'boundary' && parent?.type !== 'activity') wrong.push(`${body} has no activity`);
    if (word === 'pool' && parent) wrong.push('a pool is not at the top level');
    if (word === 'lane' && parent && parent.word !== 'pool') wrong.push('a lane is not in a pool or at the top level');
    if (elements.has(id)) wrong.push(`${id} twice`);
    const pool = word === 'pool' ? id : parent?.pool;
    elements.set(id, { type, word, pool });
    open.push({ indent, type, word, pool });
  }
  const pools = [...elements.values()].some(({ word }) => word === 'pool');
  if (pools && [...elements.values()].some(({ pool }) => !pool)) wrong.push('something stands beside the pools');
  for (const [from, arrow, to] of flows) {
    const [a, b] = [elements.get(from), elements.get(to)];
    if (!a || !b) { wrong.push(`unknown end of ${from} ${to}`); continue; }
    const artifacts = [a, b].filter(({ type }) => type === 'artifact').length;
    if (arrow.startsWith('..')) { if (artifacts !== 1) wrong.push(`association ${from} ${to}`); continue; }
    if (artifacts) wrong.push(`${from} ${to} joins an artifact`);
    if (arrow === '-.->') { if (!a.pool || !b.pool || a.pool === b.pool) wrong.push(`message ${from} ${to} does not join two pools`); continue; }
    if (a.pool !== b.pool) wrong.push(`flow ${from} ${to} leaves its pool`);
    if (a.type === 'container' || b.type === 'container') wrong.push(`flow ${from} ${to} joins a container`);
    if (b.word === 'start' || b.word === 'boundary') wrong.push(`flow into ${to}`);
    if (a.word === 'end') wrong.push(`flow out of ${from}`);
  }
  // What a finished process has.
  const sequence = flows.filter(([, arrow]) => arrow.startsWith('--'));
  for (const [id, { type, word, pool }] of elements) {
    if (type === 'container' || type === 'artifact') continue;
    const out = sequence.filter(([from]) => from === id).map(([, , to]) => to);
    const into = sequence.filter(([, , to]) => to === id).length;
    if (word !== 'end' && !out.length) wrong.push(`${id} leads nowhere`);
    if (word !== 'start' && word !== 'boundary' && !into) wrong.push(`nothing leads to ${id}`);
    if (type === 'gateway' && out.length < 2 && into < 2) wrong.push(`${id} neither splits nor joins`);
    if (word === 'event-gateway' && (out.length < 2 || out.some(to => elements.get(to)!.word !== 'intermediate' || sequence.filter(flow => flow[2] === to).length > 1))) wrong.push(`${id} does not wait for events of its own`);
    for (const other of ['start', 'end']) if (![...elements.values()].some(element => element.word === other && element.pool === pool)) wrong.push(`the process of ${id} has no ${other}`);
  }
  const spread = (first: string, next: 0 | 2) => {
    const found = new Set([...elements].filter(([, element]) => element.word === first).map(([id]) => id));
    for (const id of found) {
      for (const flow of sequence) if (flow[next] === id) found.add(flow[2 - next]);
      if (next === 0) lines.forEach((line, i) => {
        const [, indent, rider] = /^( *)boundary \w+ (\w+)/.exec(line) ?? [];
        if (!rider) return;
        const host = lines.slice(0, i).reverse().find(other => other.search(/\S/) < indent.length)!;
        if (new RegExp(` ${id}(?: "|$)`).test(host)) found.add(rider);
      });
    }
    return found;
  };
  const [reached, ending] = [spread('start', 0), spread('end', 2)];
  for (const [id, { type }] of elements) {
    if (type === 'container' || type === 'artifact') continue;
    if (!reached.has(id)) wrong.push(`no start leads to ${id}`);
    if (!ending.has(id)) wrong.push(`${id} gets to no end`);
  }
  for (const [from, arrow, to] of flows) {
    if (arrow !== '..>') continue;
    if (['end', 'throw'].includes(elements.get(from)!.word) || ['start', 'intermediate', 'boundary'].includes(elements.get(to)!.word)) wrong.push(`data ${from} ${to} goes the wrong way`);
    const [a, b] = [from, to].map(id => /^(\S+)/.exec(lines.find(line => new RegExp(`(?:^| )${id}(?: "|$)`).test(line))!.trim())![1]);
    if (a === 'data-output' || b === 'data-input') wrong.push(`data ${from} ${to} goes the wrong way`);
  }
  return { problems: wrong, elements, flows: flows.length };
}

/** This project's layout as plain geometry. */
function draw(seed: number) {
  const model = randomBpmn(seed);
  const { db, issues } = parseSource(model.processMap);
  const layout = layoutGraph(db);
  const byId = new Map(db.getNodes().map(node => [node.id, node]));
  // Lanes without a pool, and elements beside the lanes, stand in frames that are not drawn.
  const drawn = new Set(model.groups.filter(group => group.role !== 'group').map(group => group.id));
  const known = (id?: string) => (id !== undefined && drawn.has(id) ? id : undefined);
  const drawing: Drawing = {
    nodes: layout.nodes.map(({ id, x, y, width, height }) => {
      const node = byId.get(id)!;
      return {
        id, x, y, width, height,
        shape: node.kind === 'event' ? 'circle' : node.kind === 'gateway' ? 'diamond' : 'box',
        parent: known(node.laneId) ?? known(node.poolId),
        ...(node.attachedTo !== undefined && { attach: { host: node.attachedTo, side: 'bottom' as const } }),
      };
    }),
    groups: [
      ...layout.pools.filter(({ id }) => drawn.has(id)).map(({ id, x, y, width, height }) => ({ id, role: 'pool' as const, x, y, width, height })),
      ...layout.lanes.filter(({ id }) => drawn.has(id)).map(({ id, poolId, x, y, width, height }) => ({ id, role: 'lane' as const, parent: known(poolId), x, y, width, height })),
    ],
    edges: layout.edges.map(({ id, from, to, points }) => {
      const kind = db.getFlows().find(flow => flow.id === id)!.kind;
      return { id, from, to, points, kind: kind === 'message' || kind === 'association' ? kind : 'flow' };
    }),
  };
  const expected = { nodes: model.nodes.map(node => node.id), groups: drawn, edges: db.getFlows().map(flow => flow.id) };
  return { model, db, issues, drawing, expected };
}

describe('random BPMN in the spelling of mermaid-js/mermaid#9252', () => {
  it(`keeps the grammar and the rules of the spec, ${SEEDS} times`, () => {
    for (const seed of seeds) {
      const { text, nodes, groups, edges } = randomBpmn(seed);
      const read = problems(text);
      expect(read.problems, `seed ${seed}\n${text}`).toEqual([]);
      expect([read.elements.size, read.flows], `seed ${seed}`).toEqual([nodes.length + groups.length, edges.length]);
    }
  });

  it('is told apart from a text that breaks them', () => {
    expect(problems('bpmn-beta LR\n  pool a\n    task t\n  pool b\n    end e\n  t --> e\n').problems).toContain('flow t e leaves its pool');
    expect(problems('bpmn-beta LR\n  end e\n  start s\n  e --> s\n').problems).toEqual(expect.arrayContaining(['flow into s', 'flow out of e']));
    expect(problems('bpmn-beta LR\n  boundary timer b\n').problems).toContain('boundary timer b has no activity');
    expect(problems('bpmn-beta LR\n  start s\n  xor g\n  s --> g\n').problems).toEqual(expect.arrayContaining(['g leads nowhere', 'g neither splits nor joins', 'the process of s has no end']));
  });

  it('gives the same text for the same seed, and uses every kind of element and flow', () => {
    const all = seeds.map(randomBpmn);
    expect(randomBpmn(7)).toEqual(all[7]);
    const words = new Set(all.flatMap(({ nodes }) => nodes.map(node => node.words.replace(/^(start|intermediate|throw|boundary|end) .*/, '$1'))));
    expect([...words].sort()).toEqual([
      'and', 'boundary', 'call', 'complex', 'data', 'data-collection', 'data-input', 'data-output', 'data-store', 'end', 'event-gateway',
      'intermediate', 'manual task', 'note', 'or', 'receive task', 'rule task', 'script task', 'send task', 'service task', 'start',
      'subprocess', 'task', 'throw', 'user task', 'xor',
    ]);
    expect(new Set(all.flatMap(({ edges }) => edges.map(edge => edge.kind))).size).toBe(3);
    expect(all.some(({ groups }) => groups.some(pool => pool.role === 'pool' && !groups.some(lane => lane.parent === pool.id)))).toBe(true);
  });

  it('means the same model in the spelling of this project', () => {
    for (const seed of seeds) {
      const { model, db, issues } = draw(seed);
      expect(issues, `seed ${seed}\n${model.processMap}`).toEqual([]);
      expect(db.getNodes().map(node => node.id).sort()).toEqual(model.nodes.map(node => node.id).sort());
      const flows = db.getFlows().map(({ source, target, label }) => `${source} ${target} ${label ?? ''}`);
      expect(flows.sort()).toEqual(model.edges.map(({ from, to, label }) => `${from} ${to} ${label ?? ''}`).sort());
    }
  });
});

describe('checks on plain geometry', () => {
  it(`find nothing wrong in ${SEEDS} random drawings of this project, apart from what it does not promise`, () => {
    for (const seed of seeds) {
      const { drawing, expected } = draw(seed);
      // This project draws a message between the outer two of three pools through the middle one.
      expect(checkDrawing(drawing, { expected, skip: ['message-through-pool'] }), `seed ${seed}`).toEqual([]);
    }
  });

  // Two pools with a lane each, a third pool below, and a message that goes around nothing.
  const good = (): Drawing => ({
    groups: [
      { id: 'P', role: 'pool', x: 0, y: 0, width: 500, height: 200 },
      { id: 'L', role: 'lane', parent: 'P', x: 20, y: 0, width: 480, height: 100 },
      { id: 'M', role: 'lane', parent: 'P', x: 20, y: 100, width: 480, height: 100 },
      { id: 'Q', role: 'pool', x: 0, y: 230, width: 500, height: 100 },
      { id: 'R', role: 'pool', x: 0, y: 360, width: 500, height: 60 },
    ],
    nodes: [
      { id: 'a', x: 100, y: 50, width: 80, height: 40, parent: 'L' },
      { id: 'b', x: 120, y: 70, width: 20, height: 20, shape: 'circle', parent: 'L', attach: { host: 'a', side: 'bottom' } },
      { id: 'n', x: 100, y: 15, width: 60, height: 10, parent: 'L', attach: { host: 'a', side: 'top', gap: 10 } },
      { id: 'g', x: 250, y: 50, width: 40, height: 40, shape: 'diamond', parent: 'L' },
      { id: 'c', x: 400, y: 50, width: 80, height: 40, parent: 'L' },
      { id: 'd', x: 400, y: 150, width: 80, height: 40, parent: 'M' },
      { id: 'q', x: 400, y: 280, width: 80, height: 40, parent: 'Q' },
    ],
    edges: [
      { id: 'a-g', from: 'a', to: 'g', kind: 'flow', points: [{ x: 140, y: 50 }, { x: 230, y: 50 }] },
      { id: 'g-c', from: 'g', to: 'c', kind: 'flow', points: [{ x: 270, y: 50 }, { x: 360, y: 50 }] },
      { id: 'g-d', from: 'g', to: 'd', kind: 'flow', points: [{ x: 250, y: 70 }, { x: 250, y: 150 }, { x: 360, y: 150 }] },
      { id: 'd-q', from: 'd', to: 'q', kind: 'message', points: [{ x: 400, y: 170 }, { x: 400, y: 260 }] },
      { id: 'q-R', from: 'q', to: 'R', kind: 'message', points: [{ x: 400, y: 300 }, { x: 400, y: 360 }] },
    ],
  });
  const at = <T extends { id: string }>(items: T[], id: string) => items.find(item => item.id === id)!;

  const faults: Record<Rule, (drawing: Drawing) => void> = {
    finite: d => { at(d.nodes, 'c').x = NaN; },
    missing: d => { d.edges.pop(); },
    overlap: d => { at(d.nodes, 'g').x = 150; },
    attach: d => { at(d.nodes, 'b').y = 80; },
    'attach-lane': d => { at(d.nodes, 'b').parent = 'M'; },
    'lane-in-pool': d => { at(d.groups, 'M').width = 520; },
    'pools-overlap': d => { at(d.groups, 'R').y = 300; },
    'edge-through-node': d => { at(d.edges, 'a-g').points = [{ x: 140, y: 60 }, { x: 440, y: 60 }, { x: 230, y: 50 }]; },
    'message-through-pool': d => { Object.assign(at(d.edges, 'q-R'), { from: 'P', points: [{ x: 60, y: 200 }, { x: 60, y: 360 }] }); },
    'lanes-overlap': d => { at(d.groups, 'M').y = 90; },
    'node-in-group': d => { at(d.nodes, 'd').y = 100; },
    'edge-end': d => { at(d.edges, 'g-c').points[1].x = 350; },
    'shared-line': d => { d.edges.push({ id: 'c-d', from: 'c', to: 'd', kind: 'association', points: [{ x: 400, y: 70 }, { x: 250, y: 90 }, { x: 250, y: 130 }, { x: 360, y: 160 }] }); },
  };
  const expected = { nodes: good().nodes.map(n => n.id), groups: good().groups.map(g => g.id), edges: good().edges.map(e => e.id) };

  it('accept a drawing that has a boundary event, a note beside a task and messages', () => {
    expect(checkDrawing(good(), { expected })).toEqual([]);
  });

  it.each(RULES)('catch a planted fault: %s', (rule) => {
    const drawing = good();
    faults[rule](drawing);
    expect(checkDrawing(drawing, { expected }).map(finding => finding.rule)).toContain(rule);
    if (rule !== 'finite') expect(checkDrawing(drawing, { expected, skip: [rule] }).map(finding => finding.rule)).not.toContain(rule);
  });

  it('catch a note that is beside its task in name only, one that leaves its lane, and a parent that is not drawn', () => {
    const rules = (change: (drawing: Drawing) => void) => {
      const drawing = good();
      change(drawing);
      return checkDrawing(drawing).map(finding => finding.rule);
    };
    expect(rules(d => { at(d.nodes, 'n').x = 400; })).toEqual(['attach']);
    expect(rules(d => { at(d.nodes, 'n').height = 40; at(d.nodes, 'n').y = 0; })).toEqual(['node-in-group']);
    expect(rules(d => { at(d.nodes, 'g').parent = 'nope'; })).toEqual(['missing']);
  });

  it('take a group around a node, and lanes in lanes', () => {
    const drawing = good();
    drawing.groups.push({ id: 'G', role: 'group', parent: 'M', x: 340, y: 120, width: 120, height: 60 }, { id: 'K', role: 'lane', parent: 'M', x: 40, y: 100, width: 460, height: 100 });
    at(drawing.nodes, 'd').parent = 'G';
    expect(checkDrawing(drawing)).toEqual([]);
    // A note beside a task in a group is still in the lane of the task.
    Object.assign(at(drawing.nodes, 'n'), { attach: { host: 'd', side: 'left', gap: 10 }, x: 335, y: 150, width: 30, height: 20, parent: 'M' });
    drawing.edges = drawing.edges.filter(edge => edge.from !== 'n' && edge.to !== 'n');
    expect(checkDrawing(drawing).filter(finding => finding.rule.startsWith('attach'))).toEqual([]);
    drawing.groups.find(group => group.id === 'G')!.y = 170;
    expect(checkDrawing(drawing).map(finding => finding.message)).toContain('group G leaves M');
  });

  it('see lines that run together, however finely they are cut, and not lines that cross', () => {
    const line = (angle: number, step: number, y = 0) => {
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      return Array.from({ length: Math.round(200 / step) + 1 }, (_, i) => ({ x: (i * step - 100) * dx, y: (i * step - 100) * dy + y }));
    };
    const arc = (step: number) => Array.from({ length: Math.round(150 / step) + 1 }, (_, i) => ({ x: 100 * Math.cos((i * step) / 100), y: 100 * Math.sin((i * step) / 100) }));
    const shared = (a: Point[], b: Point[]) => [[a, b], [b, a]].map(([p, q]) => checkDrawing({
      nodes: [], groups: [], edges: [{ id: 'e', from: 'a', to: 'b', kind: 'flow', points: p }, { id: 'f', from: 'c', to: 'd', kind: 'flow', points: q }],
    }).some(finding => finding.rule === 'shared-line'));
    for (const step of [2, 4, 8, 200]) {
      expect(shared(line(0, 200), line(0, step)), `one line, ${step}`).toEqual([true, true]);
      expect(shared(line(0, 200), line(0, step, 3)), `beside, ${step}`).toEqual([false, false]);
      for (const degrees of [20, 30, 40, 90]) expect(shared(line(0, 200), line((degrees * Math.PI) / 180, step)), `${degrees} degrees, ${step}`).toEqual([false, false]);
    }
    const rounded = (points: Point[]) => points.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
    for (const step of [2, 3, 8]) for (const degrees of [10, 30, 45, 80]) {
      const angle = (degrees * Math.PI) / 180;
      expect(shared(line(angle, 200), rounded(line(angle, step))), `rounded, ${degrees} degrees, ${step}`).toEqual([true, true]);
      expect(shared(line(0, 200), rounded(line(angle, step))), `rounded crossing, ${degrees} degrees, ${step}`).toEqual([false, false]);
    }
    for (const step of [2, 2.9, 4]) expect(shared(arc(step), arc(step))).toEqual([true, true]);
    expect(shared(arc(2), arc(3))).toEqual([true, true]);
  });

  it('see a slanted line through a box, a circle and a diamond, and one that only passes the corner of a diamond', () => {
    const through = (shape: 'box' | 'circle' | 'diamond', a: [number, number], b: [number, number]) => checkDrawing({
      groups: [],
      nodes: [{ id: 'x', x: 0, y: 0, width: 40, height: 40, shape }, { id: 's', x: -200, y: 0, width: 10, height: 10 }],
      edges: [{ id: 'e', from: 's', to: 's', kind: 'flow', points: [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }] }],
    }).some(({ rule }) => rule === 'edge-through-node');
    for (const shape of ['box', 'circle', 'diamond'] as const) expect(through(shape, [-50, -40], [50, 40]), shape).toBe(true);
    expect([through('box', [-50, 18], [50, 18]), through('circle', [2, 18], [50, 18]), through('diamond', [6, 18], [50, 18])]).toEqual([true, true, false]);
    expect(through('box', [-50, 21], [50, 21])).toBe(false);
  });
});

it('imports nothing, so that both files can be copied', () => {
  for (const file of ['random-bpmn.ts', 'geometry-checks.ts']) {
    expect(readFileSync(resolve(import.meta.dirname, file), 'utf-8')).not.toMatch(/^\s*import\b|\brequire\(|\bfrom '/m);
  }
});
