/**
 * validate-skill.test.mjs — okhp3-elicitation-interviews
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = join(__dir, '..');

function read(rel) { return readFileSync(join(SKILL_ROOT, rel), 'utf-8'); }
function exists(rel) { return existsSync(join(SKILL_ROOT, rel)); }

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fm = {};
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    const val = line.slice(colon + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !key.startsWith('#') && !key.startsWith('-')) fm[key] = val;
  }
  return fm;
}

test('SKILL.md exists', () => assert.ok(exists('SKILL.md')));
test('name matches directory', () => {
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-elicitation-interviews');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('BABOK')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/babok-elicitation-techniques.md',
  'scripts/generate-question-plan.mjs',
  'assets/fixtures/question-plan-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('the interview and open questions worksheets preserve a disputed question across roles', async () => {
  const { generateQuestionPlan } = await import('../scripts/generate-question-plan.mjs');
  const { parseYaml } = await import('../scripts/parse-yaml-minimal.mjs');
  const { toYaml } = await import('../scripts/write-yaml-minimal.mjs');
  const interview = 'references/process-capture-interview-prompt.md';
  const questions = 'references/ambiguity-open-questions-template.md';
  for (const path of [interview, questions]) {
    assert.ok(read('SKILL.md').includes('](' + path + ')'));
    assert.match(read(path), /Fictional example . Return R17/);
  }
  const question = read(questions).match(/^> (Q1 .*\?)$/m)?.[1];
  assert.match(question, /disputed.*14:05.*14:17/);
  const pir = {
    process_id: 'proc-return',
    actors: [
      { role_id: 'role-desk', role_name: 'Returns desk', type: 'initiator' },
      { role_id: 'role-bench', role_name: 'Inspection bench', type: 'performer' },
    ],
    open_questions: [question],
  };
  for (const { role_id: roleId } of pir.actors) {
    const { plan } = generateQuestionPlan(parseYaml(toYaml(pir)), { roleId });
    const followUp = plan.questions.filter(item => item.type === 'follow-up');
    assert.deepEqual(followUp.map(item => item.question), [question]);
    assert.equal(followUp[0].source_field, 'open_questions[0]');
  }
});

test('generateQuestionPlan exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-question-plan.mjs')).href);
  assert.equal(typeof mod.generateQuestionPlan, 'function');
});

test('generateQuestionPlan returns { valid, errors, warnings, plan }', async () => {
  const { generateQuestionPlan } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-question-plan.mjs')).href);
  const result = generateQuestionPlan({ process_id: 'test', actors: [], steps: [], exceptions: [], business_rules: [] });
  assert.equal(typeof result.valid, 'boolean');
  assert.ok(Array.isArray(result.errors));
  assert.ok(Array.isArray(result.warnings));
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});

test('missing outputs are asked about', async () => {
  const { generateQuestionPlan } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-question-plan.mjs')).href);
  const asked = (pir) => generateQuestionPlan(pir).plan.questions.some((q) => q.section === 'outputs');
  assert.equal(asked({ process_id: 'p' }), true);
  assert.equal(asked({ process_id: 'p', outputs: [{ id: 'o', name: 'Parcel' }] }), false);
});
