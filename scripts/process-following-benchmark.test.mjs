/** Run: node --test scripts/process-following-benchmark.test.mjs, or pnpm run eval:test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PACKETS, PROCESSES, asFlowchart, asMap, casesIn, difference, makeProcess, packetText, scoreCase, scoreFolder, scorePacket } from './process-following-benchmark.mjs';
import { readBpmnBeta } from '../skills/okhp3-visual-process-modeling/scripts/bpmn-beta-reader.mjs';

const home = fileURLToPath(new URL('../benchmarks/process-following/', import.meta.url));
const read = (name) => readFileSync(`${home}material/${name}`, 'utf8');
const casesOf = (id) => JSON.parse(read(`${id}.cases.json`));

/** Follows a case with nothing but [place, role, kind, name] and [from, to, outcome], as read from one form. */
function follow(places, ways, facts) {
  const visits = {};
  const path = [];
  let [id] = places.find(([, , kind]) => kind === 'start');
  for (let moves = 0; moves < 1000; moves += 1) {
    const [, role, kind, name] = places.find((place) => place[0] === id);
    if (kind === 'end') return [...path, `End: ${name}`];
    if (kind === 'task') path.push(`${role}: ${name}`);
    let answer = '';
    if (kind === 'decision') {
      visits[id] = (visits[id] ?? 0) + 1;
      answer = facts[name][visits[id] - 1] ?? facts[name].at(-1);
    }
    const next = ways.filter(([from, , outcome]) => from === id && outcome === answer);
    assert.equal(next.length, 1, `${name}: ${answer}`);
    id = next[0][1];
  }
  throw new Error('no end');
}

const fromMap = (text) => {
  const { nodes, flows, lanes, issues } = readBpmnBeta(text);
  assert.deepEqual(issues.filter(({ severity }) => severity === 'error'), []);
  const kind = (node) => (node.kind === 'gateway' ? 'decision' : node.kind === 'event' ? node.position : node.kind);
  return [nodes.map((node) => [node.id, lanes.find(({ id }) => id === node.laneId).label, kind(node), node.label]), flows.map(({ source, target, label }) => [source, target, label ?? ''])];
};

const fromFlowchart = (text) => {
  const places = [];
  const ways = [];
  let role;
  for (const line of text.split('\n')) {
    const lane = /^ {2}subgraph \w+ \["(.+)"\]$/.exec(line);
    const place = /^ {4}(\w+)(\(\[|\[|\{)"(.+)"/.exec(line);
    const way = /^ {2}(\w+) -->(?:\|(\w+)\|)? (\w+)$/.exec(line);
    if (lane) role = lane[1];
    else if (place) places.push([place[1], role, { s: 'start', t: 'task', g: 'decision', e: 'end' }[place[1][0]], place[3]]);
    else if (way) ways.push([way[1], way[3], way[2] ?? '']);
  }
  return [places, ways];
};

const fromSteps = (text) => {
  const places = [];
  const ways = [];
  let role;
  let open;
  for (const line of text.split('\n')) {
    const heading = /^(\w+):$/.exec(line);
    if (heading) role = heading[1];
    const found = /^(\d+)\. (.+)$/.exec(line);
    if (!found) continue;
    const [, number, words] = found;
    if (open) ways.push([open, number, '']);
    open = undefined;
    const event = /^(Start|End): (.+)\.$/.exec(words);
    const ask = /^Decide: (.+?\?) (.+)$/.exec(words);
    if (ask) {
      places.push([number, role, 'decision', ask[1]]);
      for (const [, outcome, to] of ask[2].matchAll(/(\w+): go (?:back )?to step (\d+)\./g)) ways.push([number, to, outcome]);
    } else {
      const [, name, to] = /^(.+?)\.(?: Go (?:back )?to step (\d+)\.)?$/.exec(words);
      places.push(event ? [number, role, event[1].toLowerCase(), event[2]] : [number, role, 'task', name]);
      if (to) ways.push([number, to, '']);
      else if (event?.[1] !== 'End') open = number;
    }
  }
  return [places, ways];
};

test('every form leads to the same path, role by role', () => {
  for (const id of PROCESSES) {
    const forms = { map: fromMap(read(`${id}.mmd`)), flowchart: fromFlowchart(read(`${id}.flowchart.mmd`)), steps: fromSteps(read(`${id}.steps.txt`)) };
    for (const [form, [places, ways]] of Object.entries(forms)) {
      casesOf(id).cases.forEach(({ facts, path }, at) => assert.deepEqual(follow(places, ways, facts), path, `${id} case ${at + 1}, ${form}`));
    }
  }
});

test('the seed makes the stored process again', () => {
  for (const id of PROCESSES) {
    const { seed, cases } = casesOf(id);
    const process = makeProcess(id, seed);
    assert.equal(asMap(process), read(`${id}.mmd`));
    assert.equal(asFlowchart(process), read(`${id}.flowchart.mmd`));
    assert.deepEqual(process.cases, cases);
  }
});

test('a packet holds one form, and neither its form nor the right paths', () => {
  for (const packet of PACKETS) {
    const text = packetText(packet);
    assert.equal(text.includes('process-map'), ['map', 'both'].includes(packet.format));
    assert.equal(text.includes('flowchart LR'), packet.format === 'flowchart');
    assert.equal(text.includes('1. Start:'), ['steps', 'both'].includes(packet.format));
    for (const id of packet.processes) for (const { path } of casesOf(id).cases) assert.ok(!text.includes(path.slice(0, 3).join('\n')));
  }
});

const right = (packet) => packet.processes.map((id) => casesOf(id).cases.map(({ path }, at) => `## ${id} case ${at + 1}\n${path.join('\n')}`).join('\n\n')).join('\n\n');

test('right answers score full marks, also when they are indented, numbered or in bold', () => {
  for (const packet of PACKETS) {
    for (const change of [(text) => text, (text) => text.replace(/^/gm, '    '), (text) => text.replace(/^(?!#)(?=\S)/gm, '- '), (text) => text.replace(/^(\w+):/gm, '**$1**:'),
      (text) => text.replace(/^(?!#)(?=\S)/gm, '  1. '), (text) => text.replace(/^(\w+): /gm, '$1:'), (text) => text.replace(/^## (.+)$/gm, '**$1:**')]) {
      assert.ok(scorePacket(packet, change(right(packet))).every(({ path, exact, before }) => path && exact && before === 1), packet.name);
    }
  }
});

test('a wrong role, a missing step, an extra step and a missing case are found', () => {
  const path = ['A: one', 'B: two', 'End: done'];
  assert.deepEqual(scoreCase(path, ['A: one', 'A: two', 'End: done']), { exact: false, path: true, before: 1 });
  assert.deepEqual(scoreCase(path, ['A: one', 'End: done']), { exact: false, path: false, before: 1 / 3 });
  assert.deepEqual(scoreCase(path, ['A: one', 'B: two', 'End: done', 'A: three']), { exact: false, path: false, before: 1 });
  assert.equal(scoreCase(path, ['A: one', 'B: two', 'B: done']).path, false);
  const answer = right(PACKETS[0]).replace(/^## p1 case 2$/m, '## something else');
  assert.equal(casesIn(answer).size, 11);
  assert.deepEqual(scorePacket(PACKETS[0], answer).filter(({ answered }) => !answered).map(({ process, case: at }) => `${process}/${at}`), ['p1/2']);
});

test('"p0", copied from the sample, counts only where one process is asked for', () => {
  const as = (packet) => scorePacket(packet, right(packet).replace(/^## p\d/gm, '## p0'));
  const single = PACKETS.find(({ processes }) => processes.length === 1);
  assert.ok(as(single).every(({ exact }) => exact));
  assert.ok(as(PACKETS[0]).every(({ answered }) => !answered));
});

test('a difference is counted by process', () => {
  const rows = PROCESSES.flatMap((process) => [['map', true], ['steps', false]].map(([format, path]) => ({ process, format, path })));
  assert.deepEqual(difference(rows, 'map', 'steps', 100), { difference: 1, low: 1, high: 1 });
});

test('the stored answers can be scored', { skip: !existsSync(`${home}answers`) }, () => {
  for (const round of readdirSync(`${home}answers`)) assert.equal(scoreFolder(`${home}answers/${round}`).filter(({ answered }) => !answered).length, 0, round);
});
