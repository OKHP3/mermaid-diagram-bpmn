import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { mock } from 'node:test';
import { cli } from '../scripts/release-test.mjs';

function call(...args) {
  const log = mock.method(console, 'log', () => {});
  const error = mock.method(console, 'error', () => {});
  const text = (method) => method.mock.calls.map(({ arguments: [line] }) => `${line}\n`).join('');
  try { return { status: cli(args), stdout: text(log), stderr: text(error) }; } finally { log.mock.restore(); error.mock.restore(); }
}
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const save = (file, value) => writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));

const CASES = {
  'skill-one': [{
    id: 'first-case', prompt: 'Add these up', files: { 'data/list.txt': '1 2' }, ground_truth: '3',
    expectations: [{ id: 'total', kind: 'quality', text: 'Says 3.' }, { id: 'format', kind: 'contract', text: 'Uses a table.' }],
  }],
};

function setup(t, { cases = CASES, plan = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'release-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const skill = join(root, 'skill-one');
  mkdirSync(join(skill, 'evals'), { recursive: true });
  save(join(skill, 'SKILL.md'), '---\nname: skill-one\nmetadata:\n  version: "1.2.3"\n---\nAdd.\n');
  save(join(skill, 'evals', 'evals.json'), '{"secret": true}');
  save(join(root, 'cases.json'), cases);
  save(join(root, 'plan.json'), { models: ['large', 'small'], runs: 1, skills: ['skill-one'], cases: 'cases.json', ...plan });
  const out = join(root, 'out');
  return { root, out, skill, prepare: () => call('prepare', '--plan', join(root, 'plan.json'), '--out', out) };
}

function answer(out) {
  for (const task of json(join(out, 'private', 'tasks.json'))) {
    for (const folder of task.folders) save(join(folder, 'reply.md'), `${task.model} ${task.with_skill}`);
  }
}

// The reply names its setup, so the test can grade it: only the small model fails
// "total" with the skill, and nobody meets "format" without it.
function grade(out, change = () => {}) {
  const folder = join(out, 'grade', 'skill-one');
  const [item] = json(join(folder, 'cases.json'));
  const grades = { [item.id]: {}, bad_expectations: [{ case: item.id, id: 'format', why: 'Not asked for.' }] };
  for (const label of item.labels) {
    const [model, withSkill] = readFileSync(join(folder, item.id, label, 'reply.md'), 'utf8').split(' ');
    grades[item.id][label] = {
      total: { passed: !(model === 'small' && withSkill === 'true'), evidence: 'seen' },
      format: { passed: withSkill === 'true', evidence: 'seen' }, other: [],
    };
  }
  change(grades, item);
  save(join(folder, 'grades.json'), grades);
}

test('a complete test reports quality, contract and what the skill made worse', (t) => {
  const { out, prepare } = setup(t);
  assert.equal(prepare().status, 0);
  const tasks = json(join(out, 'private', 'tasks.json'));
  assert.equal(tasks.length, 4);
  assert.ok(tasks.every((task) => task.with_skill === (task.skill_to_read !== null)));
  assert.ok(existsSync(join(tasks[0].folders[0], 'data', 'list.txt')));
  assert.ok(existsSync(join(out, 'EXECUTOR.md')));
  assert.ok(!existsSync(join(out, 'skills', 'skill-one', 'evals')), 'agents must not get the test cases');
  answer(out);
  const blinded = call('blind', out);
  assert.equal(blinded.status, 0, blinded.stderr);
  assert.ok(existsSync(join(out, 'grade', 'GRADER.md')));
  assert.doesNotMatch(readFileSync(join(out, 'grade', 'skill-one', 'cases.json'), 'utf8'), /large|small|with_skill|contract/);
  assert.equal(readFileSync(join(out, 'grade', 'skill-one', 'first-case', 'given', 'data', 'list.txt'), 'utf8'), '1 2');
  grade(out);
  const result = call('tally', out);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\| large, with skill \| 1 of 1 \| 1 of 1 \| 2 of 2 \| 2 \|/);
  assert.match(result.stdout, /\| small, with skill \| 0 of 1 \| 1 of 1 \| 1 of 2 \| 1 \|/);
  assert.match(result.stdout, /first-case \/ total \(quality\), small: 0 of 1 with, 1 of 1 without/);
  assert.match(result.stdout, /graders questioned: 1\./);
  const saved = json(join(out, 'results.json'));
  assert.equal(saved.skills[0].version, '1.2.3');
  assert.equal(saved.worse_with_skill.length, 1);
  assert.equal(saved.runs.length, 4);
});

test('blind stops when a reply is missing or empty', (t) => {
  const { out, prepare } = setup(t);
  prepare();
  answer(out);
  save(join(json(join(out, 'private', 'tasks.json'))[0].folders[0], 'reply.md'), ' \n');
  const result = call('blind', out);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /1 of 4 replies are missing or empty/);
  assert.ok(!existsSync(join(out, 'grade')));
});

for (const [name, change, message] of [
  ['a missing label', (grades, item) => { delete grades[item.id][item.labels[0]]; }, /not graded/],
  ['a verdict that is not true or false', (grades, item) => { grades[item.id][item.labels[0]].total.passed = 'true'; }, /must be true or false/],
  ['a verdict without evidence', (grades, item) => { grades[item.id][item.labels[0]].total.evidence = ''; }, /no evidence/],
  ['a grade for an unknown expectation', (grades, item) => { grades[item.id][item.labels[0]].totl = { passed: true, evidence: 'x' }; }, /no such expectation/],
  ['faults that are not a list', (grades, item) => { grades[item.id][item.labels[0]].other = 'harmful step'; }, /"other" must be a list/],
  ['missing questions', (grades) => { delete grades.bad_expectations; }, /"bad_expectations" must be a list/],
  ['a grade for an unknown case', (grades) => { grades.nope = {}; }, /no such case/],
  ['a question about an unknown expectation', (grades) => { grades.bad_expectations[0].id = 'nope'; }, /does not exist/],
]) {
  test(`tally stops at ${name}`, (t) => {
    const { out, prepare } = setup(t);
    prepare();
    answer(out);
    call('blind', out);
    grade(out, change);
    const result = call('tally', out);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
    assert.ok(!existsSync(join(out, 'results.json')));
  });
}

test('changed expectations or a changed skill end the test', (t) => {
  for (const file of ['private/cases.json', 'skills/skill-one/SKILL.md']) {
    const { out, prepare } = setup(t);
    prepare();
    answer(out);
    save(join(out, file), `${readFileSync(join(out, file), 'utf8')} `);
    const result = call('blind', out);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /changed after prepare/);
  }
});

test('prepare refuses unsafe or unclear input and writes nothing', (t) => {
  const edit = (change) => { const copy = structuredClone(CASES); change(copy['skill-one'][0], copy); return copy; };
  for (const [options, message] of [
    ...['../outside.txt', './reply.md', '/etc/x', 'a//b', '..\\x', 'C:/x', 'reply.md.', 'con', ''].map((path) => [
      { cases: edit((item) => { item.files = { [path]: 'x' }; }) }, /not a plain relative path/]),
    [{ cases: edit((item) => { item.files = { 'Scratch/a.txt': 'x' }; }) }, /cannot be in Scratch/],
    [{ cases: edit((item) => { item.files = { a: 'x', 'a/b': 'y' }; }) }, /as a file and as a folder/],
    [{ cases: edit((item) => { item.expectations[0] = null; }) }, /must be an object/],
    [{ cases: edit((item) => { item.files = { 'reply.md': 'x' }; }) }, /cannot be named/],
    [{ cases: edit((item) => { item.id = '../x'; }) }, /must be lowercase/],
    [{ cases: edit((item) => { item.expectations[0].kind = 'nice'; }) }, /quality or contract/],
    [{ cases: edit((item) => { item.expectations[1].id = 'total'; }) }, /used twice/],
    [{ cases: edit((item, all) => { all['skill-two'] = all['skill-one']; }) }, /does not list/],
    [{ cases: {} }, /has no cases/],
    [{ plan: { runs: 0 } }, /whole number/],
    [{ plan: { skills: ['nowhere'] } }, /no SKILL\.md/],
  ]) {
    const { out, prepare } = setup(t, options);
    const result = prepare();
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, message);
    assert.ok(!existsSync(out));
  }
});

test('prepare never writes into an existing folder, and refuses links in a skill', (t) => {
  const first = setup(t);
  mkdirSync(first.out);
  assert.match(first.prepare().stderr, /already exists/);
  assert.deepEqual(readdirSync(first.out), []);
  const second = setup(t);
  symlinkSync(join(second.root, 'plan.json'), join(second.skill, 'link.json'));
  assert.match(second.prepare().stderr, /symbolic link/);
});

test('prepare copies the files of a linked skill, without its test cases', (t) => {
  const { root, out, skill, prepare } = setup(t, { plan: { skills: ['links/skill-one'] } });
  mkdirSync(join(root, 'links'));
  symlinkSync(skill, join(root, 'links', 'skill-one'), 'dir');
  const result = prepare();
  assert.equal(result.status, 0, result.stderr);
  assert.ok(lstatSync(join(out, 'skills', 'skill-one')).isDirectory());
  assert.ok(!existsSync(join(out, 'skills', 'skill-one', 'evals')));
});

test('prepare refuses a folder inside a repository', (t) => {
  const { root, out, prepare } = setup(t);
  mkdirSync(join(root, '.git'));
  assert.match(prepare().stderr, /inside the Git repository/);
  assert.ok(!existsSync(out));
});

test('a case named scratch is graded, and a link in a reply leaves nothing behind', (t) => {
  const cases = structuredClone(CASES);
  cases['skill-one'][0].id = 'scratch';
  const { root, out, prepare } = setup(t, { cases });
  assert.equal(prepare().status, 0);
  answer(out);
  const link = join(json(join(out, 'private', 'tasks.json'))[0].folders[0], 'link.txt');
  symlinkSync(join(root, 'plan.json'), link);
  assert.match(call('blind', out).stderr, /symbolic link/);
  assert.ok(!existsSync(join(out, 'grade')));
  rmSync(link);
  assert.equal(call('blind', out).status, 0);
  const [item] = json(join(out, 'grade', 'skill-one', 'cases.json'));
  for (const label of item.labels) assert.ok(existsSync(join(out, 'grade', 'skill-one', 'scratch', label, 'reply.md')));
});

test('choice counts a missing skill and a needless one as wrong', (t) => {
  const { root } = setup(t);
  save(join(root, 'm.json'), [
    { id: 'q1', query: 'a', primary: ['x'], acceptable: ['core'] },
    { id: 'q2', query: 'b', primary: [], acceptable: [] },
    { id: 'q3', query: 'c', primary: ['x'] },
  ]);
  save(join(root, 'a.json'), { good: { q1: ['x', 'core'], q2: [], q3: ['x'] }, bad: { q1: ['core'], q2: ['x'], q3: ['x'] } });
  const result = call('choice', '--messages', join(root, 'm.json'), '--answers', join(root, 'a.json'));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\| good \| 3 of 3 \| none \| none \|/);
  assert.match(result.stdout, /\| bad \| 1 of 3 \| q1 \| q2 \|/);
  save(join(root, 'a.json'), { extra: { q1: [], q2: [], q3: [], q9: [] } });
  assert.match(call('choice', '--messages', join(root, 'm.json'), '--answers', join(root, 'a.json')).stderr, /unknown messages: q9/);
  save(join(root, 'a.json'), { partial: { q1: ['x'] } });
  assert.match(call('choice', '--messages', join(root, 'm.json'), '--answers', join(root, 'a.json')).stderr, /no answer for q2, q3/);
});

test('wrong usage prints help and exits 2', () => {
  for (const args of [[], ['prepare'], ['tally'], ['choice', '--messages'], ['nope']]) assert.equal(call(...args).status, 2);
  assert.equal(call('--help').status, 0);
});
