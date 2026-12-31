/** Run: node --test scripts/generation-benchmark.test.mjs, or pnpm run eval:test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROMPTS, diagramIn, promptText, scoreAnswer } from './score-generation-benchmark.mjs';
import { readBpmnBeta } from '../skills/okhp3-visual-process-modeling/scripts/bpmn-beta-reader.mjs';

const home = fileURLToPath(new URL('../benchmarks/process-map-generation/', import.meta.url));
const reference = (id) => readFileSync(join(home, 'reference', `${id}.mmd`), 'utf8');
const prompt = (id) => PROMPTS.find((entry) => entry.id === id);
const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('score-generation-benchmark.mjs', import.meta.url)), ...args], { encoding: 'utf8', timeout: 30_000 });
/** The problems after one change to the reference answer. */
const after = (id, from, to) => {
  const text = reference(id);
  assert.ok(text.includes(from), `${id} has no ${from}`);
  return scoreAnswer(prompt(id), text.replace(from, to));
};

test('every prompt has a reference answer that scores 100', () => {
  assert.equal(readdirSync(join(home, 'reference')).length, PROMPTS.length);
  for (const entry of PROMPTS) assert.deepEqual(scoreAnswer(entry, reference(entry.id)), { readable: true, correct: true, score: 100, problems: [] }, entry.id);
});

test('every name that is scored is in the prompt, in quotes', () => {
  for (const { id, text, nodes, flows, messages = [], pools = [] } of PROMPTS) {
    const names = [...nodes.flatMap(([name, , place]) => [name, place]), ...flows.map(([, , label]) => label), ...messages.map(([, , label]) => label), ...pools];
    for (const name of names.filter(Boolean)) assert.ok(text.includes(`"${name}"`), `${id}: "${name}"`);
    for (const [from, to] of [...flows, ...messages]) for (const end of [from, to]) assert.ok(nodes.some(([name]) => name === end), `${id}: ${end}`);
  }
});

test('the syntax in the instructions is valid', () => {
  const card = /```text\n([\s\S]*?)```/.exec(promptText(PROMPTS[0]))[1];
  const lines = card.split('\n').map((line) => line.replace(/ {2,}[a-z][^"]*$/, ''));
  // t2 stands for any other step, so the card doesn't declare it.
  const wrong = readBpmnBeta(lines.join('\n')).issues.filter(({ severity, element }) => severity === 'error' && element !== 't2');
  assert.deepEqual(wrong, []);
});

test('a wrong answer loses points for what is wrong', () => {
  assert.deepEqual(after('03-decision', 'g1 --> t2: "yes"', 'g1 --> t2').problems, ['no flow "Covered?" to "Pay claim" with "yes"']);
  assert.deepEqual(after('05-parallel', 'and g2', 'xor g2').problems.length, 3);
  assert.deepEqual(after('08-deadline', 'boundary:timer b1 "3 days" on t1', 'intermediate:timer b1 "3 days"').problems.slice(0, 2),
    ['"3 days" is intermediate:timer, not boundary:timer', '"3 days" is not on the border of "Approve invoice"']);
  assert.deepEqual(after('09-first-event', 'event-gateway g1', 'xor g1').problems.length, 2);
  assert.deepEqual(after('01-sequence', 'end e1', 'task t9 "Celebrate"\nend e1').problems, ['"Celebrate" was not asked for']);
  assert.match(after('07-messages', 't1 ~~> s2: "Sample"\n', '').problems.join(), /no message "Sample"/);
  assert.match(after('06-lanes', 'lane l2 "Manager"', 'lane l2 "Boss"').problems.join(), /"Review request" is not in "Manager"/);
});

test('harmless differences cost nothing', () => {
  assert.equal(after('01-sequence', 'task t1', 'task:user t1').score, 100);
  assert.equal(after('01-sequence', 's1 --> t1 --> t2', 's1 --> t1\nt1 --> t2').score, 100);
  // A split without a gateway means the same in BPMN. A join does not.
  assert.equal(after('05-parallel', 'g1 --> t1 --> g2', 's1 --> t1 --> g2').score, 100);
});

test('text that cannot be read is never correct', () => {
  const result = after('01-sequence', 'task t1', 'taks t1');
  assert.equal(result.readable, false);
  assert.equal(result.correct, false);
  assert.ok(result.score < 100);
  assert.deepEqual(scoreAnswer(prompt('01-sequence'), 'I cannot draw that.').correct, false);
});

test('the diagram is found in an answer with words around it', () => {
  assert.equal(diagramIn('Here:\n```json\n{}\n```\nand\n```mermaid\nprocess-map\nstart s1\n```\nDone'), 'process-map\nstart s1\n');
  assert.equal(diagramIn('process-map\nstart s1'), 'process-map\nstart s1');
});

test('the command writes the prompts, scores a folder, and names what is unanswered', () => {
  const folder = mkdtempSync(join(tmpdir(), 'benchmark-'));
  assert.equal(run('--prompts', join(folder, 'prompts')).status, 0);
  assert.equal(readdirSync(join(folder, 'prompts')).length, PROMPTS.length);
  assert.equal(run('--prompts', join(folder, 'prompts')).status, 2, 'an existing folder is kept');
  const answers = join(folder, 'some-model');
  mkdirSync(answers);
  assert.equal(run(answers).status, 2, 'no answers');
  writeFileSync(join(answers, '01-sequence-1.md'), `\`\`\`\n${reference('01-sequence')}\`\`\`\n`);
  writeFileSync(join(answers, '01-sequence-2.md'), 'No.');
  const { stdout, status } = run(answers);
  assert.equal(status, 0);
  assert.match(stdout, /\| some-model \| 2 \| 1 \| 1 \| 50 \|/);
  assert.match(stdout, /no answer to: 02-task-types/);
  writeFileSync(join(answers, 'other-1.md'), 'x');
  assert.match(run(answers).stderr, /matches no prompt/);
});
