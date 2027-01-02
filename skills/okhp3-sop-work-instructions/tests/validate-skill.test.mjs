/**
 * validate-skill.test.mjs — okhp3-sop-work-instructions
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
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-sop-work-instructions');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('ISO 9001')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/sop-structure-rules.md',
  'scripts/generate-sop.mjs',
  'assets/fixtures/sop-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('generateSop exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-sop.mjs')).href);
  assert.equal(typeof mod.generateSop, 'function');
});

test('generateSop returns { valid, errors, warnings, sop } where sop is a string', async () => {
  const { generateSop } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-sop.mjs')).href);
  const result = generateSop({ process_id: 'test', process_name: 'Test', status: 'approved' });
  assert.equal(typeof result.valid, 'boolean');
  assert.ok(Array.isArray(result.errors));
  assert.equal(typeof result.sop, 'string');
  assert.ok(result.sop.length > 0, 'sop output must not be empty string');
});

test('generateSop includes H1 heading with process name', async () => {
  const { generateSop } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-sop.mjs')).href);
  const result = generateSop({ process_id: 'test', process_name: 'My Test Process', status: 'approved' });
  assert.ok(result.sop.includes('My Test Process'), 'SOP must include process name in H1');
});

test('an SOP lists only the questions that are still open', async () => {
  const { generateSop } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-sop.mjs')).href);
  const open_questions = [{ id: 'q1', question: 'Who covers holidays?' }, { id: 'q2', question: 'Which form?', resolved: true }, { id: 'q3', question: 'Which day?', resolved: 'yes' }];
  assert.match(generateSop({ open_questions }).sop, /holidays/);
  assert.doesNotMatch(generateSop({ open_questions }).sop, /Which/);
  assert.doesNotMatch(generateSop({ open_questions: open_questions.slice(1) }).sop, /Open Questions/);
});

test('sop-structure-rules.md documents all required SOP sections', () => {
  const content = read('references/sop-structure-rules.md');
  assert.ok(content.includes('Purpose'));
  assert.ok(content.includes('Scope'));
  assert.ok(content.includes('Responsibilities'));
  assert.ok(content.includes('Exception'));
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});

test('an SOP starts as a draft, and a Responsible role gets the step in its work instructions', async () => {
  const { generateSop, generateWorkInstructions } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-sop.mjs')).href);
  const pns = {
    process_id: 'proc-x', process_name: 'X', process_box: { inputs: ['Order', { name: 'Label' }] },
    activity_sequence: { activities: [{ id: 'a', description: 'Pack the order', actor_role_id: 'clerk' }] },
    roles_and_raci: {
      roles: [{ role_id: 'clerk', role_name: 'Clerk' }, { role_id: 'helper', role_name: 'Helper' }, { role_id: 'boss', role_name: 'Boss' }],
      raci_matrix: [{ activity_id: 'a', responsible: ['clerk', 'helper'], accountable: 'boss' }],
    },
  };
  assert.match(generateSop(pns).sop, /ORG-SOP-proc-x-v0\.1/);
  assert.match(generateSop(pns).sop, /Inputs:\*\* Order, Label/);
  const text = generateWorkInstructions(pns);
  assert.match(text, /## Helper\n\n### Step 1 \(Pack the order\)/);
  assert.doesNotMatch(text, /## Boss/);
});
