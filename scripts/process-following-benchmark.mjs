#!/usr/bin/env node
/**
 * Does a process diagram help an agent follow a process? Method: benchmarks/process-following/README.md
 *
 *   node scripts/process-following-benchmark.mjs --make                     write the processes again from their seeds
 *   node scripts/process-following-benchmark.mjs --packets <new folder>     write one file for each agent, for both rounds
 *   node scripts/process-following-benchmark.mjs <answers folder> [--json]  score <model>/<packet>.md
 *
 * --make needs the built plugin, which writes the numbered steps. The rest uses only this repository's files.
 * Exit code: 0, or 2 when the input could not be read. A low score is a result, not a failure.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const home = fileURLToPath(new URL('../benchmarks/process-following/', import.meta.url));
/** Trials use processes from other seeds, in a folder of their own. */
const material = process.env.BENCHMARK_MATERIAL ?? join(home, 'material');
export const readMaterial = (name) => readFileSync(join(material, name), 'utf8');
const read = readMaterial;

/** What an agent is given. The same process each time, written by a script, never by hand. */
export const FORMATS = {
  steps: (id) => read(`${id}.steps.txt`),
  map: (id) => fenced(read(`${id}.mmd`)),
  flowchart: (id) => fenced(read(`${id}.flowchart.mmd`)),
  both: (id) => `${read(`${id}.steps.txt`)}\n${fenced(read(`${id}.mmd`))}`,
};
const fenced = (text) => `\`\`\`mermaid\n${text.trimEnd()}\n\`\`\`\n`;

export const PROCESSES = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
const SIZE = 100;
const CASES = 4;
/** No agent sees a process twice. Round 1: one format and half of the processes. Round 2: one format and one process. */
const ROUND_1 = [PROCESSES.slice(0, 3), PROCESSES.slice(3)];
const ROUND_2 = PROCESSES.map((id) => [id]);
const packets = (name, parts) => Object.keys(FORMATS).flatMap((format, at) => parts.map((processes, part) => ({ name: `${name}-${'kqmw'[at]}${part + 1}`, format, processes })));
export const PACKETS = [...packets('packet', ROUND_1), ...packets('single', ROUND_2)];

// ── Making a process ──────────────────────────────────────────────────────────

/** Mulberry32: the same seed gives the same process on every computer. */
export function random(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    below: (n) => Math.floor(next() * n),
    shuffle: (list) => list.map((item) => [next(), item]).sort(([a], [b]) => a - b).map(([, item]) => item),
  };
}

const ROLES = ['Clerk', 'Inspector', 'Driver', 'Manager'];
const VERBS = ['Weigh', 'Label', 'Scan', 'Photograph', 'Move', 'Count', 'Wrap', 'Log'];
const COLORS = ['blue', 'green', 'red', 'white'];
const THINGS = ['crate', 'pallet', 'drum', 'parcel', 'sack'];
const STATES = ['sealed', 'dry', 'registered', 'paid for', 'complete', 'insured'];

/** Names say nothing about the order, so an agent can't guess a step from what usually happens. */
export function makeProcess(id, seed) {
  const chance = random(seed);
  const names = chance.shuffle(VERBS.flatMap((verb) => COLORS.flatMap((color) => THINGS.map((thing) => `${verb} the ${color} ${thing}`))));
  const questions = chance.shuffle(COLORS.flatMap((color) => THINGS.flatMap((thing) => STATES.map((state) => `Is the ${color} ${thing} ${state}?`))));
  const nodes = [];
  const flows = [];
  let role = 0;
  const add = (kind, name) => {
    const node = { id: `${{ start: 's', task: 't', decision: 'g', end: 'e' }[kind]}${nodes.length + 1}`, kind, name, role: ROLES[role] };
    nodes.push(node);
    return node;
  };
  /** `open` holds the ends that wait for the next step: [node, outcome]. */
  const join_ = (open, node) => {
    for (const [from, label] of open) flows.push({ from: from.id, to: node.id, label });
    return node;
  };
  const task = (open) => {
    if (chance.below(3) === 0) role = (role + 1 + chance.below(ROLES.length - 1)) % ROLES.length;
    return [[join_(open, add('task', names.pop()))]];
  };
  const decision = (open) => join_(open, add('decision', questions.pop()));
  const block = (open, depth) => {
    const kind = chance.below(depth > 2 ? 1 : 6);
    if (kind < 2) return task(open);
    if (kind === 2) { // work that is repeated until it is right
      const first = task(open);
      const ready = block(first, depth + 1);
      const ask = decision(ready);
      flows.push({ from: ask.id, to: first[0][0].id, label: 'No' });
      return [[ask, 'Yes']];
    }
    const ask = decision(task(open));
    const yes = block([[ask, 'Yes']], depth + 1);
    if (kind === 3) return [...yes, [ask, 'No']]; // a step that can be skipped
    if (kind === 4) { // a way out
      const last = task([[ask, 'No']]);
      join_(last, add('end', `Closed early ${nodes.filter((node) => node.kind === 'end').length + 1}`));
      return yes;
    }
    return [...yes, ...block([[ask, 'No']], depth + 1)];
  };
  let open = [[add('start', 'Delivery announced')]];
  open = task(open);
  while (nodes.filter(({ kind }) => kind === 'task').length < SIZE) open = block(open, 0);
  open = task(open);
  join_(open, add('end', 'Delivery closed'));

  const loops = new Set(flows.filter(({ from, to }) => nodes.findIndex((node) => node.id === to) < nodes.findIndex((node) => node.id === from)).map(({ from }) => from));
  const asked = nodes.filter(({ kind }) => kind === 'decision');
  const cases = [];
  for (let tries = 0; cases.length < CASES; tries += 1) {
    if (tries > 500) throw new Error(`${id}: no ${CASES} different cases`);
    const facts = Object.fromEntries(asked.map((node) => [node.name, loops.has(node.id) ? (chance.below(2) ? ['No', 'Yes'] : ['Yes']) : [chance.below(4) ? 'Yes' : 'No']]));
    const path = walk({ nodes, flows }, facts);
    if (path.length < SIZE / 2 || cases.some((other) => other.path.join() === path.join())) continue;
    cases.push({ facts: Object.fromEntries(chance.shuffle(Object.entries(facts))), path });
  }
  return { id, seed, nodes, flows, cases };
}

/** The steps of one case, as "Role: step". A fact with two answers gives the first one once, and the second from then on. */
export function walk({ nodes, flows }, facts) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const seen = new Map();
  const path = [];
  let at = nodes.find(({ kind }) => kind === 'start');
  for (let moves = 0; at.kind !== 'end'; moves += 1) {
    if (moves > 500) throw new Error('The case never ends');
    let out = flows.filter(({ from }) => from === at.id);
    if (at.kind === 'decision') {
      const visit = seen.get(at.id) ?? 0;
      seen.set(at.id, visit + 1);
      const answers = facts[at.name];
      out = out.filter(({ label }) => label === answers[Math.min(visit, answers.length - 1)]);
    }
    if (out.length !== 1) throw new Error(`${at.id} has ${out.length} ways on`);
    if (at.kind === 'task') path.push(`${at.role}: ${at.name}`);
    at = byId.get(out[0].to);
  }
  return [...path, `End: ${at.name}`];
}

const quoted = (text) => `"${text}"`;
const MAP = { start: 'start', task: 'task', decision: 'xor', end: 'end' };
export function asMap({ nodes, flows }) {
  const lanes = ROLES.map((role, at) => [`  lane l${at + 1} ${quoted(role)} {`, ...nodes.filter((node) => node.role === role).map(({ id, kind, name }) => `    ${MAP[kind]} ${id} ${quoted(name)}`), '  }'].join('\n'));
  return `process-map\naccTitle: Delivery\naccDescr: What happens to a delivery.\n\npool p1 "Depot" {\n${lanes.join('\n')}\n}\n${
    flows.map(({ from, to, label }) => `${from} --> ${to}${label ? `: ${quoted(label)}` : ''}`).join('\n')}\n`;
}
export function asFlowchart({ nodes, flows }) {
  const shape = { start: (name) => `(["${name}"])`, task: (name) => `["${name}"]`, decision: (name) => `{"${name}"}`, end: (name) => `(["${name}"])` };
  const lanes = ROLES.map((role, at) => [`  subgraph l${at + 1} ["${role}"]`, ...nodes.filter((node) => node.role === role).map(({ id, kind, name }) => `    ${id}${shape[kind](name)}`), '  end'].join('\n'));
  return `flowchart LR\n  accTitle: Delivery\n  accDescr: What happens to a delivery.\n${lanes.join('\n')}\n${
    flows.map(({ from, to, label }) => `  ${from} -->${label ? `|${label}|` : ''} ${to}`).join('\n')}\n`;
}

// ── What an agent gets ────────────────────────────────────────────────────────

const instructions = (many) => `# Follow ${many ? 'three processes' : 'a process'}

Below ${many ? 'are three processes, each' : 'is one process,'} with four cases. For each case, list every step that is carried out, in order,
with the role that carries it out. Follow the process as it is written, even where it looks odd.

- Write one step on a line, as \`Role: step\`, with the words of the process. Repeat a step each time it is carried out again.
- Leave out the start and the decisions.
- Finish with a line \`End: name of the end\`.
- The facts of a case answer the decisions. Some facts are never needed.
- Work it out by reading. Don't write or run code.

Answer in this form, with nothing between the blocks:

    ## p0 case 1
    Role: first step
    Role: second step
    End: name of the end
`;
const factText = (name, answers) => `- ${name} ${answers.length === 1 ? answers[0] : `${answers[0]} the first time. ${answers[1]} every time after that`}.`;
export const packetText = ({ format, processes }) => `${instructions(processes.length > 1)}\n${processes.map((id) => {
  const { cases } = JSON.parse(read(`${id}.cases.json`));
  return `# Process ${id}\n\n${FORMATS[format](id)}\n${cases.map(({ facts }, at) => `## Facts for ${id} case ${at + 1}\n\n${Object.entries(facts).map((fact) => factText(...fact)).join('\n')}\n`).join('\n')}`;
}).join('\n')}`;

// ── Scoring ───────────────────────────────────────────────────────────────────

const clean = (line) => line.replace(/[`*]/g, '').replace(/^(?:[\s>-]+|\d+[.)]\s+)+/, '').replace(/:\s*/, ': ').replace(/\s+/g, ' ').replace(/[\s.]+$/, '').toLowerCase();
/** The line without its role. The end keeps its word, so that a step with the same name can't stand in for it. */
const step = (line) => (line.startsWith('end: ') ? line : line.slice(line.indexOf(': ') + 2));

/** How much of the right path comes before the first mistake, and whether there is one. */
export function scoreCase(path, answer) {
  const wanted = path.map(clean);
  const given = answer.map(clean);
  const matches = (a, b) => wanted.length === given.length && wanted.every((line, at) => a(line) === b(given[at]));
  let right = 0;
  while (right < wanted.length && given[right] !== undefined && step(wanted[right]) === step(given[right])) right += 1;
  return { exact: matches((line) => line, (line) => line), path: matches(step, step), before: right / wanted.length };
}

export function casesIn(answer) {
  const found = new Map();
  let lines;
  for (const line of answer.split(/\r?\n/)) {
    const head = /^\s*(?:#+|\*\*)\s*(p\d+) case (\d+)\s*:?\s*(?:\*\*)?\s*:?\s*$/i.exec(line);
    if (head) found.set(`${head[1].toLowerCase()}/${head[2]}`, lines = []);
    else if (lines && line.trim() && !/^\s*(`{3,}|~{3,}|-{3,})/.test(line)) lines.push(line);
  }
  return found;
}

export function scorePacket(packet, answer) {
  const given = casesIn(answer);
  return packet.processes.flatMap((id) => JSON.parse(read(`${id}.cases.json`)).cases.map(({ path }, at) => {
    // One agent copied "p0" from the sample in the instructions. With one process in the packet, that is clear enough.
    const lines = given.get(`${id}/${at + 1}`) ?? (packet.processes.length === 1 ? given.get(`p0/${at + 1}`) : undefined);
    return { process: id, case: at + 1, answered: !!lines, ...scoreCase(path, lines ?? []) };
  }));
}

/** One row for each case of each answer file. Every model folder holds <packet>-<try>.md files. */
export function scoreFolder(folder) {
  const rows = [];
  for (const model of readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name).sort()) {
    for (const file of readdirSync(join(folder, model)).sort()) {
      const [, name, attempt] = /^((?:packet|single)-\w+)-(\d+)\.md$/.exec(file) ?? [];
      const packet = PACKETS.find((entry) => entry.name === name);
      if (!packet) throw new Error(`${join(folder, model, file)} matches no packet. Names look like ${PACKETS[0].name}-1.md`);
      for (const row of scorePacket(packet, readFileSync(join(folder, model, file), 'utf8'))) rows.push({ model, format: packet.format, try: Number(attempt), ...row });
    }
  }
  if (!rows.length) throw new Error(`No answers in ${folder}`);
  return rows;
}

const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
export function summary(rows) {
  return [...new Set(rows.map(({ model }) => model))].flatMap((model) => Object.keys(FORMATS).flatMap((format) => {
    const own = rows.filter((row) => row.model === model && row.format === format);
    if (!own.length) return [];
    return [{ model, format, cases: own.length, path: own.filter((row) => row.path).length, exact: own.filter((row) => row.exact).length, before: mean(own.map(({ before }) => before)) }];
  }));
}

/**
 * The difference between two formats in the share of right paths, with a 95% interval.
 * Cases of one process are alike, so whole processes are drawn again, not single cases.
 */
export function difference(rows, a, b, draws = 10_000) {
  const shares = PROCESSES.map((process) => [a, b].map((format) => rows.filter((row) => row.process === process && row.format === format).map(({ path }) => Number(path))))
    .filter(([first, second]) => first.length && second.length).map(([first, second]) => mean(first) - mean(second));
  const chance = random(1);
  const means = Array.from({ length: draws }, () => mean(shares.map(() => shares[chance.below(shares.length)]))).sort((x, y) => x - y);
  return { difference: mean(shares), low: means[Math.floor(draws * 0.025)], high: means[Math.ceil(draws * 0.975) - 1] };
}

async function make() {
  const { bpmnSteps, stepsText } = await import(pathToFileURL(fileURLToPath(new URL('../lib/bpmn-plugin/dist/steps.mjs', import.meta.url))).href);
  mkdirSync(material, { recursive: true });
  PROCESSES.forEach((id, at) => {
    const process = makeProcess(id, 2027 + at);
    writeFileSync(join(material, `${id}.mmd`), asMap(process));
    writeFileSync(join(material, `${id}.flowchart.mmd`), asFlowchart(process));
    writeFileSync(join(material, `${id}.steps.txt`), `${stepsText(bpmnSteps(asMap(process))).trimEnd()}\n`);
    writeFileSync(join(material, `${id}.cases.json`), `${JSON.stringify({ seed: process.seed, cases: process.cases }, null, 2)}\n`);
  });
}

const percent = (value) => `${(value * 100).toFixed(0)}%`;
async function main(argv) {
  const stop = (message) => {
    console.error(message);
    process.exit(2);
  };
  if (argv[0] === '--make') return make();
  if (argv[0] === '--packets') {
    const folder = argv[1];
    if (!folder) stop('Name a new folder for the packets.');
    if (existsSync(folder)) stop(`${folder} exists. Name a new folder.`);
    mkdirSync(folder, { recursive: true });
    for (const packet of PACKETS) writeFileSync(join(folder, `${packet.name}.md`), packetText(packet));
    return console.log(`${PACKETS.length} packets are in ${folder}`);
  }
  const [folder] = argv.filter((arg) => arg !== '--json');
  if (!folder || folder.startsWith('--')) stop('Usage: node scripts/process-following-benchmark.mjs <answers folder> [--json], --packets <new folder>, or --make');
  let rows;
  try {
    rows = scoreFolder(folder);
  } catch (error) {
    stop(error.message);
  }
  if (argv.includes('--json')) return console.log(JSON.stringify(rows, null, 2));
  console.log('| Model | Format | Cases | Right path | Right path and roles | Right before the first mistake |\n|---|---|---|---|---|---|');
  for (const { model, format, cases, path, exact, before } of summary(rows)) console.log(`| ${model} | ${format} | ${cases} | ${path} (${percent(path / cases)}) | ${exact} | ${percent(before)} |`);
  console.log('\n| Model | Compared with steps | Difference in right paths | 95% interval |\n|---|---|---|---|');
  for (const model of [...new Set(rows.map((row) => row.model))]) {
    for (const format of Object.keys(FORMATS).filter((name) => name !== 'steps')) {
      const own = rows.filter((row) => row.model === model);
      if (!own.some((row) => row.format === format) || !own.some((row) => row.format === 'steps')) continue;
      const { difference: gap, low, high } = difference(own, format, 'steps');
      const points = (value) => `${value > 0 ? '+' : ''}${Math.round(value * 100)}`;
      console.log(`| ${model} | ${format} | ${points(gap)} points | ${points(low)} to ${points(high)} |`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
