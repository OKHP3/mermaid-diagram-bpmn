/**
 * validate-skill.test.mjs — okhp3-visual-process-modeling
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
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-visual-process-modeling');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('BPMN')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/bpmn-beta-syntax.md',
  'scripts/validate-bpmn-beta.mjs',
  'scripts/normalize-bpmn-beta.mjs',
  'scripts/repair-bpmn-beta.mjs',
  'scripts/lint-process-model.mjs',
  'assets/fixtures/process-model-example.yaml',
];
for (const f of FILES) test(`exists: ${f}`, () => assert.ok(exists(f)));

test('SKILL.md documents DMN trigger rule (≥3 gateways)', () => {
  assert.ok(read('SKILL.md').includes('≥3') || read('SKILL.md').includes('>= 3') || read('SKILL.md').includes('three or more'));
});

test('SKILL.md documents the PNS representation trace convention', () => {
  const content = read('SKILL.md');
  assert.ok(content.includes('%% pns:act-001'));
  assert.ok(content.includes('reverse observation'));
  assert.ok(content.includes('not proof'));
});

test('validateBpmnBeta exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-bpmn-beta.mjs')).href);
  assert.equal(typeof mod.validateBpmnBeta, 'function');
});

test('validator accepts every element and flow the parser reads', async () => {
  const mod = await import('../scripts/validate-bpmn-beta.mjs');
  const source = [
    'bpmn-beta',
    'start s1 "Start"',
    'task t1 "Work"',
    'intermediate i1 "Waited"',
    'subprocess sp1 "Nested work"',
    'xor g1 "Which way?"',
    'task t2 "Option A"',
    'task t3 "Otherwise"',
    'end e1 "Done"',
    'note n1 "Explains the work"',
    's1 --> t1',
    't1 --> i1',
    'i1 --> sp1',
    'sp1 --> g1',
    'g1 --> t2: "A"',
    'g1 ==> t3',
    't2 --> e1',
    't3 --> e1',
    'n1 --- t1',
  ].join('\n');
  const result = mod.validateBpmnBeta(source);
  assert.deepEqual(result.errors, []);
});

test('validator still reports a second unlabeled path at an exclusive gateway', async () => {
  const mod = await import('../scripts/validate-bpmn-beta.mjs');
  const source = ['bpmn-beta', 'start s1 "S"', 'xor g1 "Q?"', 'end e1 "A"', 'end e2 "B"', 's1 --> g1', 'g1 --> e1', 'g1 ==> e2'].join('\n');
  const rules = mod.validateBpmnBeta(source).errors.map((error) => error.ruleId);
  assert.deepEqual(rules, ['VR-006']);
});

test('validator names a line that is not a statement, by its number in the file', async () => {
  const mod = await import('../scripts/validate-bpmn-beta.mjs');
  const source = [
    '%%{init: {',
    '  "theme": "dark"',
    '}}%%',
    'bpmn-beta',
    'start s1 "Invoice received"',
    'taks:user t1 "Approve payment"',
    '# pns:act-002',
    'end e1 "Paid"',
    's1 --> e1',
  ].join('\n');
  const messages = mod.validateBpmnBeta(source).errors.map((error) => error.message);
  assert.deepEqual(messages, [
    'Line 6 is not a bpmn-beta statement: taks:user t1 "Approve payment"',
    'Line 7 is not a bpmn-beta statement: # pns:act-002',
  ]);
});

for (const file of ['SKILL.md', 'references/bpmn-beta-syntax.md']) {
  test(`every bpmn-beta example in ${file} passes the validator`, async () => {
    const mod = await import('../scripts/validate-bpmn-beta.mjs');
    const examples = [...read(file).matchAll(/```bpmn-beta\r?\n([\s\S]*?)```/g)].map((match) => match[1]);
    assert.ok(examples.length > 0);
    for (const example of examples) {
      const { errors, warnings } = mod.validateBpmnBeta(example);
      assert.deepEqual({ errors, warnings }, { errors: [], warnings: [] });
    }
  });
}

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});
