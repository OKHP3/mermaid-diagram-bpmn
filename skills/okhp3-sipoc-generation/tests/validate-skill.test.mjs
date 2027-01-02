/**
 * validate-skill.test.mjs — okhp3-sipoc-generation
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
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-sipoc-generation');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('Six Sigma') || read('SKILL.md').includes('BPM CBOK')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/sipoc-design-rules.md',
  'scripts/generate-sipoc.mjs',
  'assets/fixtures/sipoc-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('generateSipoc exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-sipoc.mjs')).href);
  assert.equal(typeof mod.generateSipoc, 'function');
});

test('sipoc-design-rules.md defines all 5 SIPOC columns', () => {
  const content = read('references/sipoc-design-rules.md');
  for (const col of ['Suppliers', 'Inputs', 'Process', 'Outputs', 'Customers']) {
    assert.ok(content.includes(col), 'must define SIPOC column: ' + col);
  }
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});

test('the Process column has the stages, not the steps inside them', async () => {
  const { generateSipoc } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-sipoc.mjs')).href);
  const activities = [
    { id: 'act-001', description: 'Take the order' },
    { id: 'act-002', description: 'Check credit' },
    { id: 'act-003', description: 'Compare with the credit limit', part_of: 'act-002' },
    { id: 'act-004', description: 'Ship the order', part_of: '' },
  ];
  const { process } = generateSipoc({ activity_sequence: { activities } }).sipoc;
  assert.deepEqual(process.map(({ step, id }) => [step, id]), [[1, 'act-001'], [2, 'act-002'], [3, 'act-004']]);
});

test('the quality checks warn and still give a table', async () => {
  const { generateSipoc } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-sipoc.mjs')).href);
  const { valid, warnings } = generateSipoc({
    process_box: { inputs: [{ name: 'Order' }], outputs: [{ name: 'Parcel', consumer: ' ' }] },
    activity_sequence: { activities: [{ id: 'act-001', description: 'Ship' }] },
  });
  assert.equal(valid, true);
  for (const text of ['inputs[0] has no source', 'outputs[0] has no consumer', '1 of the 3 activities']) assert.ok(warnings.some((w) => w.includes(text)), text);
  const plain = generateSipoc({ process_box: { inputs: ['Order'] }, activity_sequence: { activities: [{ id: 'a', description: 'Ship' }] } });
  assert.deepEqual(plain.sipoc.inputs, ['Order']);
  assert.ok(!plain.warnings.some((w) => w.includes('has no name')));
});
