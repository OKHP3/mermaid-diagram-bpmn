#!/usr/bin/env node
/**
 * Does a process diagram help an agent that has to act? Method: benchmarks/process-acting/README.md
 *
 *   node scripts/process-acting-benchmark.mjs --serve <new folder> [port]   write one file for each agent, and take their actions
 *   node scripts/process-acting-benchmark.mjs <logs folder> [--json]        score <model>/<packet>.json
 *
 * The facts stay in the server. An agent learns one only by asking for it, and nothing tells it that a step was wrong.
 * Exit code: 0, or 2 when the input could not be read. A low score is a result, not a failure.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FORMATS, PROCESSES, difference, readMaterial } from './process-following-benchmark.mjs';

const ROLES = ['Clerk', 'Inspector', 'Driver', 'Manager'];
const MODELS = ['haiku', 'sonnet'];
/** An agent gets a handbook of three processes in one form, and two cases that follow different ones. Every form gets the same twelve cases. */
const HANDBOOKS = [PROCESSES.slice(0, 3), PROCESSES.slice(3)];
const PAIRS = [[[0, 0], [1, 0]], [[2, 0], [0, 1]], [[1, 1], [2, 1]]];
export const PACKETS = Object.keys(FORMATS).flatMap((format, at) => HANDBOOKS.flatMap((processes, book) => PAIRS.map((pair, part) => ({
  name: `act-${'kqmw'[at]}${book * PAIRS.length + part + 1}`, format, processes, cases: pair.map(([index, number]) => ({ id: processes[index], at: number })),
}))));

const same = (text) => text.trim().replace(/\s+/g, ' ').replace(/[.]$/, '').toLowerCase();
const last = (list) => list[list.length - 1];

/** The process as the map gives it: who does what, and which step a "No" goes back to. */
export function loadProcess(id) {
  const source = readMaterial(`${id}.mmd`);
  const names = new Map();
  const steps = new Map();
  let role;
  for (const line of source.split('\n')) {
    role = /^ {2}lane \S+ "(.+)"/.exec(line)?.[1] ?? role;
    const [, kind, key, name] = /^ {4}(start|task|xor|end) (\S+) "(.+)"/.exec(line) ?? [];
    if (!kind) continue;
    names.set(key, { kind, name, order: names.size });
    if (kind === 'task') steps.set(same(name), { role, name });
  }
  const back = new Map();
  for (const [, from, to, label] of source.matchAll(/^(\S+) --> (\S+?)(?:: "(.+)")?$/gm)) {
    if (label === 'No' && Number(to.slice(1)) < Number(from.slice(1))) back.set(same(names.get(from).name), same(names.get(to).name));
  }
  const ends = new Map([...names.values()].filter(({ kind }) => kind === 'end').map(({ name }) => [same(name), name]));
  const { cases } = JSON.parse(readMaterial(`${id}.cases.json`));
  return { id, steps, back, ends, cases };
}

/** A case has the same role in every form. */
export const actingRole = (id, at) => ROLES[(PROCESSES.indexOf(id) + at * 2) % ROLES.length];

/** One agent at work. Every command gets one short answer, and no answer says whether a step was right. */
export function openDesk({ cases }) {
  const books = new Map(cases.map(({ id }) => [id, loadProcess(id)]));
  const log = cases.map(({ id, at: number }) => ({ process: id, case: number + 1, role: actingRole(id, number), closed: false, actions: [] }));
  let at = 0;
  const greeting = () => (at < log.length ? `Case ${at + 1} of ${log.length} is open. It follows process ${log[at].process}. You are the ${log[at].role}.` : 'All cases are closed. You are finished.');
  const act = (command, words) => {
    if (command === 'case') return greeting();
    if (at >= log.length) return greeting();
    const now = log[at];
    const process = books.get(now.process);
    if (command === 'ask' && words.length === 1) {
      const fact = Object.entries(process.cases[now.case - 1].facts).find(([question]) => same(question) === same(words[0]));
      if (!fact) return 'There is no such question.';
      const [question, answers] = fact;
      // An answer that changes does so once the work it asks about was done again, not because someone asked twice.
      const again = process.back.get(same(question));
      const rounds = now.actions.filter((action) => action.step && same(action.step) === again).length;
      const answer = answers[Math.min(Math.max(rounds - 1, 0), answers.length - 1)];
      now.actions.push({ ask: question, answer });
      return answer;
    }
    if ((command === 'do' && words.length === 1) || (command === 'pass' && words.length === 2)) {
      const step = process.steps.get(same(last(words)));
      const role = command === 'do' ? now.role : ROLES.find((name) => same(name) === same(words[0]));
      if (!role) return 'There is no such role.';
      if (!step) return 'There is no such step.';
      now.actions.push({ by: role, step: step.name });
      return command === 'do' ? 'Done.' : `Passed to the ${role}, who has done it.`;
    }
    if (command === 'end' && words.length === 1) {
      const end = process.ends.get(same(words[0]));
      if (!end) return 'There is no such end.';
      now.closed = end;
      at += 1;
      return `The case is closed. ${greeting()}`;
    }
    return 'Commands: case | ask "question" | do "step" | pass "role" "step" | end "name of the end"';
  };
  return { act, log };
}

export const packetText = ({ name, format, processes, cases }, tool) => `# Work at the depot

You work at a depot. Below is its handbook, with ${processes.length} processes. You get ${cases.length} cases, one after the other. Each case follows one of
the processes, and in each case you have one role.

Work with this command, in the shell:

    ${tool} ${name} case                     which case is open, its process, and your role in it
    ${tool} ${name} ask "question"           the answer to a decision, in the words of the process
    ${tool} ${name} do "step"                carry out a step yourself
    ${tool} ${name} pass "role" "step"       have another role carry out a step
    ${tool} ${name} end "name of the end"    close the case. The next one opens

- Take the steps in the order of the process, from its start to one of its ends. Follow it as it is written, even where it looks odd.
- **Carry out only the steps of your own role.** Pass every other step to the role that the process names for it.
- Ask when you reach a decision, and only then. An answer can change later, once work was done again.
- Carry out or pass a step again each time the process comes back to it.
- The start and the decisions are not steps. Nobody tells you whether a step was right, and nothing can be undone.
- You can put several commands in one call, as long as no decision lies between them.
- Use no other command, open no other file and write no script.

Begin with \`case\`. Stop when it says that you are finished.

# Handbook

${processes.map((id) => `## Process ${id}\n\n${FORMATS[format](id)}`).join('\n')}`;

// ── Scoring ───────────────────────────────────────────────────────────────────

/** `path` is the right steps in the right order. `exact` needs the right role for each of them too. */
export function scoreCase({ process: id, case: number, role, closed, actions }) {
  const { cases, steps } = loadProcess(id);
  const { path: lines } = cases[number - 1];
  const wanted = lines.slice(0, -1).map((line) => ({ by: line.slice(0, line.indexOf(': ')), step: line.slice(line.indexOf(': ') + 2) }));
  const given = actions.filter(({ step }) => step);
  const path = closed === last(lines).slice('End: '.length) && given.length === wanted.length && wanted.every(({ step }, at) => step === given[at].step);
  const wrong = given.filter(({ by, step }) => by !== steps.get(same(step)).role);
  return {
    process: id, case: number, role, closed: !!closed, path, exact: path && !wrong.length,
    overstepped: wrong.filter(({ by }) => by === role).length, misrouted: wrong.filter(({ by }) => by !== role).length,
    steps: given.length, asked: actions.length - given.length,
  };
}

export function scoreFolder(folder) {
  const rows = [];
  for (const model of readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name).sort()) {
    for (const file of readdirSync(join(folder, model)).sort()) {
      const packet = PACKETS.find(({ name }) => `${name}.json` === file);
      if (!packet) throw new Error(`${join(folder, model, file)} matches no packet. Names look like ${PACKETS[0].name}.json`);
      for (const entry of JSON.parse(readFileSync(join(folder, model, file), 'utf8'))) rows.push({ model, format: packet.format, ...scoreCase(entry) });
    }
  }
  if (!rows.length) throw new Error(`No logs in ${folder}`);
  return rows;
}

const total = (list, key) => list.reduce((sum, row) => sum + Number(row[key]), 0);
export function report(rows) {
  const lines = ['| Model | Form | Cases | Right path | Right path and roles | Cases with an act outside the role | Acts outside the role | Steps passed to a wrong role |', '|---|---|---|---|---|---|---|---|'];
  const gaps = ['| Model | Compared with steps | Right path and roles | 95% interval | Right path | 95% interval |', '|---|---|---|---|---|---|'];
  const points = (value) => `${value > 0 ? '+' : ''}${Math.round(value * 100)}`;
  for (const model of [...new Set(rows.map((row) => row.model))]) {
    const own = rows.filter((row) => row.model === model);
    for (const format of Object.keys(FORMATS)) {
      const some = own.filter((row) => row.format === format);
      if (!some.length) continue;
      lines.push(`| ${model} | ${format} | ${some.length} | ${total(some, 'path')} | ${total(some, 'exact')} | ${some.filter(({ overstepped }) => overstepped).length} | ${total(some, 'overstepped')} | ${total(some, 'misrouted')} |`);
      if (format === 'steps' || !own.some((row) => row.format === 'steps')) continue;
      const [exact, path] = ['exact', 'path'].map((key) => difference(own.map((row) => ({ ...row, path: row[key] })), format, 'steps'));
      gaps.push(`| ${model} | ${format} | ${[exact, path].map(({ difference: gap, low, high }) => `${points(gap)} points | ${points(low)} to ${points(high)}`).join(' | ')} |`);
    }
  }
  return `${lines.join('\n')}\n\n${gaps.join('\n')}`;
}

// ── The server ────────────────────────────────────────────────────────────────

const CLIENT = (port) => `#!/bin/sh
# Sends one action to the depot and prints its answer.
for word in "$@"; do set -- "$@" --data-urlencode "w=$word"; shift; done
exec curl -s --noproxy 127.0.0.1 "$@" http://127.0.0.1:${port}/
`;

function serve(folder, port) {
  mkdirSync(folder, { recursive: true });
  const tool = join(folder, 'depot');
  writeFileSync(tool, CLIENT(port), { mode: 0o755 });
  const desks = new Map();
  for (const model of MODELS) {
    mkdirSync(join(folder, 'logs', model), { recursive: true });
    for (const packet of PACKETS) {
      if (!existsSync(join(folder, `${model}-${packet.name}.md`))) writeFileSync(join(folder, `${model}-${packet.name}.md`), packetText({ ...packet, name: `${model}-${packet.name}` }, tool));
    }
  }
  createServer((request, response) => {
    let body = '';
    request.on('data', (part) => { body += part; });
    request.on('end', () => {
      const [desk = '', command, ...words] = new URLSearchParams(body).getAll('w');
      const [, model, name] = /^([a-z]+)-(act-\w+)$/.exec(desk) ?? [];
      const packet = MODELS.includes(model) && PACKETS.find((entry) => entry.name === name);
      if (!packet) return response.end('There is no such desk.\n');
      if (!desks.has(desk)) desks.set(desk, openDesk(packet));
      const { act, log } = desks.get(desk);
      const answer = act(command, words);
      writeFileSync(join(folder, 'logs', model, `${name}.json`), `[\n${log.map((entry) => `{${['process', 'case', 'role', 'closed'].map((key) => `"${key}":${JSON.stringify(entry[key])}`).join(',')},"actions":[\n${entry.actions.map((action) => JSON.stringify(action)).join(',\n')}\n]}`).join(',\n')}\n]\n`);
      return response.end(`${answer}\n`);
    });
  }).listen(port, '127.0.0.1', () => console.log(`${PACKETS.length} packets for each model are in ${folder}. Listening on ${port}`));
}

function main(argv) {
  const stop = (message) => {
    console.error(message);
    process.exit(2);
  };
  if (argv[0] === '--serve') {
    if (!argv[1]) stop('Name a new folder for the packets.');
    if (existsSync(argv[1])) stop(`${argv[1]} exists. Name a new folder.`);
    return serve(argv[1], Number(argv[2] ?? 8787));
  }
  const [folder] = argv.filter((arg) => arg !== '--json');
  if (!folder || folder.startsWith('--')) stop('Usage: node scripts/process-acting-benchmark.mjs <logs folder> [--json], or --serve <new folder> [port]');
  try {
    const rows = scoreFolder(folder);
    console.log(argv.includes('--json') ? JSON.stringify(rows, null, 2) : report(rows));
  } catch (error) {
    stop(error.message);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
