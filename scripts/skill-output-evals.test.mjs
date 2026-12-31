/** Run: node --test scripts/skill-output-evals.test.mjs, or pnpm run eval:test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECS, filled, scoreOutput } from './score-output-completeness.mjs';
import { runSkillScript } from './src/run-skill-script.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = (path) => readFileSync(join(root, path), 'utf8');
const { fixtures } = JSON.parse(read('evals/skill-outputs/manifest.json'));
const CORE = read('app/src/data/skills-registry.ts').match(/(?<=^    id: ")okhp3-[^"]+(?=",$)/gm);
const node = (...args) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 60_000 });

test('the registry lists 15 core skills', () => assert.equal(new Set(CORE).size, 15));

test('every core skill has a passing and a failing evaluation, and rules for its output', () => {
  for (const skill of CORE) {
    for (const expected of ['pass', 'fail']) {
      assert.ok(fixtures.some((fixture) => fixture.skill === skill && fixture.expected === expected), `${skill} has no ${expected} fixture`);
    }
    assert.ok(Object.values(SPECS).some((spec) => spec.skill === skill), `${skill} has no completeness rules`);
  }
});

test('the whole evaluation suite passes', () => {
  const { status, stdout } = node('scripts/run-eval-suite.mjs');
  assert.equal(status, 0, stdout);
});

test('a failing case needs the finding it names, not just any complaint', async () => {
  const fixture = fixtures.find(({ expected }) => expected === 'fail');
  await assert.rejects(runSkillScript(root, { ...fixture, finding: 'something else' }), /"something else" was not reported/);
});

test('a replacement that matches nothing is an error, so a case cannot test an unchanged file', async () => {
  const fixture = fixtures.find(({ expected }) => expected === 'fail');
  const inputs = [{ file: fixture.inputs[0].file, set: { 'no.such.field': 'x' } }];
  await assert.rejects(runSkillScript(root, { ...fixture, inputs }), /Nothing to replace at "no.such.field"/);
});

test('placeholders count as empty, and false and zero count as answers', () => {
  for (const value of ['', ' ', 'TBD', 'not recorded', 'Not yet approved', 'n/a', null, undefined, [], ['TBD'], {}]) assert.equal(filled(value), false, JSON.stringify(value));
  for (const value of [false, 0, 'Finance', ['TBD', 'x']]) assert.equal(filled(value), true, JSON.stringify(value));
});

test('each output loses points for what it leaves out, and says what', () => {
  const sipoc = '| Suppliers | Inputs | Process Steps | Outputs | Customers |\n|---|---|---|---|---|\n| Vendor | Quote | Review | Order | Requester |\n';
  assert.deepEqual(scoreOutput('sipoc.md', sipoc), { file: 'sipoc.md', skill: 'okhp3-sipoc-generation', score: 100, missing: [] });
  assert.deepEqual(scoreOutput('sipoc.md', sipoc.replace('Vendor', 'TBD')).missing, ['Suppliers']);

  const raci = '| Activity | Clerk | Manager |\n|---|---|---|\n| Review | R | **A** |\n';
  assert.equal(scoreOutput('raci.md', raci).score, 100);
  assert.deepEqual(scoreOutput('raci.md', raci.replace('| R |', '| A |')).missing, ['Review Responsible', 'Review Accountable']);

  assert.deepEqual(scoreOutput('measures-register.yaml', { process_id: 'p', generated_from: 'pns.yaml', kpis: [{ kpi_id: 'k1' }] }).missing,
    ['name', 'category', 'formula', 'data_source', 'target', 'frequency', 'owner_role_id', 'activities_measured'].map((name) => `kpis[0].${name}`));

  const map = 'process-map\naccTitle: A\naccDescr: B\nstart s1 "In"\nend e1 "Out"\ns1 --> e1\n';
  assert.equal(scoreOutput('bpmn-beta.mmd', map).score, 100);
  assert.deepEqual(scoreOutput('bpmn-beta.mmd', map.replace('accDescr: B\n', '')).missing, ['accDescr']);
});

test('the intake and narrative scorers keep their weights and name the short sections', () => {
  for (const [name, path] of [['pir.yaml', 'skills/okhp3-process-intake-and-scope/assets/fixtures/intake-purchase-approval.yaml'],
    ['pns.yaml', 'skills/okhp3-process-narrative-authoring/assets/fixtures/pns-example.yaml']]) {
    const full = scoreOutput(name, read(path));
    const bare = scoreOutput(name, 'process_id: p\n');
    assert.ok(full.score > bare.score);
    assert.ok(bare.missing.length > 1 && bare.missing.every((line) => /^\S.* \(\d+\/\d+\)$/.test(line)), bare.missing.join(', '));
  }
});

test('the command reports files, fails under --min, and refuses what it does not know', () => {
  const folder = mkdtempSync(join(tmpdir(), 'completeness-'));
  const script = 'scripts/score-output-completeness.mjs';
  assert.equal(node(script, folder).status, 2, 'a folder without a known file');
  writeFileSync(join(folder, 'raci.md'), '| Activity | Clerk |\n|---|---|\n| Review | R |\n');
  assert.match(node(script, folder).stdout, /75 .*raci\.md[\s\S]*missing: Review Accountable/);
  assert.equal(node(script, folder).status, 0);
  assert.equal(node(script, folder, '--min', '76').status, 1);
  assert.equal(node(script, folder, '--min', 'lots').status, 2);
  assert.equal(node(script).status, 2);
  writeFileSync(join(folder, 'notes.md'), 'x');
  assert.match(node(script, join(folder, 'notes.md')).stderr, /No completeness rules for "notes.md"/);
});
