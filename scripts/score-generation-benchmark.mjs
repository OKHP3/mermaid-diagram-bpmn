#!/usr/bin/env node
/**
 * How well does a language model write process-map? Method: benchmarks/process-map-generation/README.md
 *
 *   node scripts/score-generation-benchmark.mjs --prompts <new folder>     write the ten prompts, one file each
 *   node scripts/score-generation-benchmark.mjs <answers folder>... [--json]
 *
 * An answers folder holds the unedited answers of one model, one file for each try: 03-decision-1.md, 03-decision-2.md ...
 * Exit code: 0, or 2 when the input could not be read. A low score is a result, not a failure.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readBpmnBeta } from '../skills/okhp3-visual-process-modeling/scripts/bpmn-beta-reader.mjs';

const home = fileURLToPath(new URL('../benchmarks/process-map-generation/', import.meta.url));
export const PROMPTS = JSON.parse(readFileSync(join(home, 'prompts.json'), 'utf8')).prompts;

/** What a model gets: the same instructions each time, then the description. */
export const promptText = (prompt) => `${readFileSync(join(home, 'instructions.md'), 'utf8').trimEnd()}\n\n${prompt.text}\n`;

/** The diagram in an answer: the first code block with the header, or the whole answer when nothing is fenced. */
export function diagramIn(answer) {
  const blocks = [...answer.matchAll(/^ {0,3}(`{3,}|~{3,})[^\n]*\n([\s\S]*?)^ {0,3}\1\s*$/gm)].map(([, , text]) => text);
  return blocks.find((text) => /^\s*(process-map|bpmn-beta)\b/m.test(text)) ?? blocks[0] ?? answer;
}

const same = (a, b) => String(a ?? '').replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase() === b.toLowerCase();

const kindOf = (node) => {
  if (node.kind === 'gateway') return node.subtype;
  const kind = node.kind === 'event' ? (node.boundary ? 'boundary' : node.position) : node.kind;
  return node.subtype ? `${kind}:${node.subtype}` : kind;
};
/** A task that says more than the description asked for is still right. */
const kindFits = (found, wanted) => found === wanted || (['task', 'start', 'end'].includes(wanted) && found.startsWith(`${wanted}:`));

/**
 * @returns {{ readable: boolean, correct: boolean, score: number, problems: string[] }}
 */
export function scoreAnswer(prompt, answer) {
  const { nodes, flows, pools, lanes, issues } = readBpmnBeta(diagramIn(answer));
  const errors = issues.filter(({ severity }) => severity === 'error');
  const checks = [];
  const check = (ok, problem) => checks.push([ok, problem]);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const byName = new Map();
  for (const [name] of prompt.nodes) byName.set(name, nodes.find((node) => same(node.label, name)));
  const expected = new Set([...byName.values()].filter(Boolean).map(({ id }) => id));

  for (const [name, kind, place, host] of prompt.nodes) {
    const node = byName.get(name);
    check(!!node, `"${name}" is missing`);
    check(!!node && kindFits(kindOf(node), kind), `"${name}" is ${node ? kindOf(node) : 'missing'}, not ${kind}`);
    if (place) {
      const holders = node ? [pools.find(({ id }) => id === node.poolId), lanes.find(({ id, poolId }) => id === node.laneId && poolId === node.poolId), byId.get(node.parentId)] : [];
      check(holders.some((holder) => same(holder?.label, place)), `"${name}" is not in "${place}"`);
    }
    if (host) check(!!node && same(byId.get(node.attachedTo)?.label, host), `"${name}" is not on the border of "${host}"`);
  }
  for (const name of prompt.pools ?? []) check(pools.some(({ label }) => same(label, name)), `participant "${name}" is missing`);

  /** Every way from one named element to another with nothing but gateways between them. */
  const ways = (from, to) => {
    const found = [];
    const walk = (at, labels, gateways, seen) => {
      for (const flow of flows) {
        if (flow.source !== at || flow.kind === 'message' || flow.kind === 'association') continue;
        const next = { labels: [...labels, flow.label], gateways };
        if (flow.target === to) found.push(next);
        else if (byId.get(flow.target)?.kind === 'gateway' && !expected.has(flow.target) && !seen.has(flow.target)) {
          walk(flow.target, next.labels, [...gateways, byId.get(flow.target).subtype], new Set([...seen, flow.target]));
        }
      }
    };
    if (from && to) walk(from, [], [], new Set([from]));
    return found;
  };
  for (const [from, to, label, through] of prompt.flows) {
    const all = ways(byName.get(from)?.id, byName.get(to)?.id);
    const fits = all.filter(({ labels, gateways }) => (!label || labels.some((text) => same(text, label)))
      && (!through || (through === 'and or none' ? gateways.every((kind) => kind === 'and') : gateways.includes(through))));
    check(fits.length > 0, `no flow "${from}" to "${to}"${label ? ` with "${label}"` : ''}${through ? ` through ${through}` : ''}`);
  }
  for (const [from, to, label] of prompt.messages ?? []) {
    check(flows.some((flow) => flow.kind === 'message' && flow.source === byName.get(from)?.id && flow.target === byName.get(to)?.id && same(flow.label, label)),
      `no message "${label}" from "${from}" to "${to}"`);
  }
  for (const node of nodes) {
    if (!expected.has(node.id) && node.kind !== 'gateway') check(false, `"${node.label ?? node.id}" was not asked for`);
  }

  const good = checks.filter(([ok]) => ok).length;
  const problems = [...errors.map(({ line, message }) => `line ${line}: ${message}`), ...checks.filter(([ok]) => !ok).map(([, problem]) => problem)];
  return { readable: errors.length === 0, correct: problems.length === 0, score: Math.floor((good / checks.length) * 100), problems };
}

/** The result of one model over all its answers. A prompt without an answer is listed, never counted as zero. */
export function scoreFolder(folder) {
  const files = readdirSync(folder).filter((name) => /-\d+\.(md|txt|mmd)$/.test(name)).sort();
  const answers = files.map((file) => {
    const prompt = PROMPTS.find(({ id }) => file.replace(/-\d+\.\w+$/, '') === id);
    if (!prompt) throw new Error(`${join(folder, file)} matches no prompt. Names look like ${PROMPTS[0].id}-1.md`);
    return { file, prompt: prompt.id, ...scoreAnswer(prompt, readFileSync(join(folder, file), 'utf8')) };
  });
  if (!answers.length) throw new Error(`No answers in ${folder}. Names look like ${PROMPTS[0].id}-1.md`);
  const count = (key) => answers.filter((answer) => answer[key]).length;
  return {
    model: basename(folder),
    answers: answers.length,
    readable: count('readable'),
    correct: count('correct'),
    score: Math.floor(answers.reduce((sum, { score }) => sum + score, 0) / answers.length),
    unanswered: PROMPTS.map(({ id }) => id).filter((id) => !answers.some(({ prompt }) => prompt === id)),
    details: answers,
  };
}

function main(argv) {
  const stop = (message) => {
    console.error(message);
    process.exit(2);
  };
  if (argv[0] === '--prompts') {
    const folder = argv[1];
    if (!folder) stop('Name a new folder for the prompts.');
    if (existsSync(folder)) stop(`${folder} exists. Name a new folder.`);
    mkdirSync(folder, { recursive: true });
    for (const prompt of PROMPTS) writeFileSync(join(folder, `${prompt.id}.txt`), promptText(prompt));
    console.log(`${PROMPTS.length} prompts are in ${folder}`);
    return;
  }
  const folders = argv.filter((arg) => arg !== '--json');
  if (!folders.length || folders.some((arg) => arg.startsWith('--'))) stop('Usage: node scripts/score-generation-benchmark.mjs <answers folder>... [--json], or --prompts <new folder>');
  let results;
  try {
    results = folders.map(scoreFolder);
  } catch (error) {
    stop(error.message);
  }
  if (argv.includes('--json')) return console.log(JSON.stringify(results, null, 2));
  console.log('| Model | Answers | Readable | Fully correct | Mean score |\n|---|---|---|---|---|');
  for (const { model, answers, readable, correct, score } of results) console.log(`| ${model} | ${answers} | ${readable} | ${correct} | ${score} |`);
  for (const { model, unanswered, details } of results) {
    if (unanswered.length) console.log(`\n${model} has no answer to: ${unanswered.join(', ')}`);
    for (const { file, score, problems } of details) if (problems.length) console.log(`\n${model}/${file} (${score})\n${problems.map((line) => `  ${line}`).join('\n')}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
