/**
 * validate-skill.test.mjs — okhp3-process-narrative-authoring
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
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-process-narrative-authoring');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('ISO 9001')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/pns-schema.md',
  'scripts/validate-pns.mjs',
  'scripts/score-pns-quality.mjs',
  'assets/fixtures/pns-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('pns-schema.md documents 13 required sections', () => {
  const content = read('references/pns-schema.md');
  assert.ok(content.includes('13 Required'), '13 Required Sections must be documented');
});

test('pns-schema.md documents 9-state lifecycle', () => {
  const content = read('references/pns-schema.md');
  assert.ok(content.includes('9 States'), 'PNS lifecycle states must be documented');
});

test('validatePns exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-pns.mjs')).href);
  assert.equal(typeof mod.validatePns, 'function');
});

test('scorePnsQuality exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/score-pns-quality.mjs')).href);
  assert.equal(typeof mod.scorePnsQuality, 'function');
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});

test('only a waiver with a reason switches the V7 coverage check off', async () => {
  const { validatePns } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-pns.mjs')).href);
  const uncovered = (waiver) => validatePns({
    activity_sequence: { activities: [{ id: 'act-001', description: 'Ship' }] },
    controls_and_compliance: [{ id: 'c1', activities_covered: [], waiver }],
  }).warnings.some((w) => w.includes('not covered by any control'));
  for (const none of [undefined, null, '', 'none', 'None.', 'N/A', 'TBD', 'None needed', 'pending', 'not required', 'TBC', '-', 'not recorded', false, true]) assert.equal(uncovered(none), true, String(none));
  for (const reason of ['One person runs this process', 'Not applicable: one person runs it', 'Pending orders are checked daily']) assert.equal(uncovered(reason), false, reason);
});

test('text that only says a fact is missing is not an answer', async () => {
  const { isPlaceholder, validatePns } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-pns.mjs')).href);
  for (const gap of ['Not recorded in the notes', 'Unknown', 'TBD', 'Not yet decided: ask finance', 'To be confirmed by the owner', 'Not specified during the interview', 'Not documented for this process.']) assert.equal(isPlaceholder(gap), true, gap);
  for (const fact of ['Unknown vendors are paid without a check', 'Not available rooms are booked twice', 'Unknown: suppliers can be paid twice, because no check exists', 'Not available in the evening, so orders wait until morning', 'Unknown-vendor payments', 'Staff wait for an answer', undefined]) assert.equal(isPlaceholder(fact), false, String(fact));
  const concepts = Object.fromEntries(['change', 'need', 'solution', 'stakeholders', 'value', 'context'].map((f) => [f, 'Not recorded in the notes']));
  const has = (pns, text) => { const { errors, warnings } = validatePns(pns); return [...errors, ...warnings].some((m) => m.includes(text)); };
  assert.ok(has({ babok_core_concepts: concepts }, 'found 0'));
  const question = (more) => ({ open_questions: [{ id: 'q1', must_resolve_before_publish: true, resolved: true, ...more }] });
  assert.ok(has(question(), 'resolved without an answer'));
  assert.ok(!has(question({ answer: 'The deputy approves (Finance Manager)' }), 'resolved without an answer'));
});
