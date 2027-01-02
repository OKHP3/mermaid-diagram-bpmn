/**
 * validate-skill.test.mjs — okhp3-raci-governance-matrix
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
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-raci-governance-matrix');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('ISO 9001') || read('SKILL.md').includes('PMI')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/raci-design-rules.md',
  'scripts/generate-raci.mjs',
  'assets/fixtures/raci-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('generateRaci exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-raci.mjs')).href);
  assert.equal(typeof mod.generateRaci, 'function');
});

test('raci-design-rules.md defines R A C I cells', () => {
  const content = read('references/raci-design-rules.md');
  for (const cell of ['Responsible', 'Accountable', 'Consulted', 'Informed']) {
    assert.ok(content.includes(cell), 'must define RACI cell: ' + cell);
  }
});

test('raci-design-rules.md states exactly-one-A rule', () => {
  assert.ok(read('references/raci-design-rules.md').includes('exactly one'));
});

test('in both examples only the process owner is Responsible and Accountable for one activity', async () => {
  const [, head, ...rows] = read('SKILL.md').match(/^\| (?:Activity|act-\d+).*\|$/gm).map((row) => row.split('|').slice(1, -1).map((c) => c.trim())).reduce((all, row) => [...all, row], [null]);
  const both = new Set();
  for (const row of rows) {
    assert.equal(row.filter((c) => /\bA\b/.test(c)).length, 1, row[0] + ' has one A');
    assert.ok(row.some((c) => /\bR\b/.test(c)), row[0] + ' has an R');
    row.forEach((c, i) => { if (/R\W*A/.test(c)) both.add(head[i]); });
  }
  assert.deepEqual([...both], ['Finance Manager']);

  const { loadDocument } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/parse-yaml-minimal.mjs')).href);
  const raci = await loadDocument(join(SKILL_ROOT, 'assets/fixtures/raci-example.yaml'));
  assert.ok(raci.matrix.length);
  for (const row of raci.matrix) if (row.responsible.includes(row.accountable)) assert.equal(row.accountable, raci.process_owner, row.activity_id);
});

test('a role that is Responsible and Accountable but not the process owner gets a warning', async () => {
  const { generateRaci } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-raci.mjs')).href);
  const warnings = (process_owner, accountable) => {
    const result = generateRaci({
      process_id: 'p', process_owner,
      roles_and_raci: { roles: [{ role_id: 'r1', role_name: 'Clerk' }, { role_id: 'r2', role_name: 'Manager' }], raci_matrix: [{ activity_id: 'act-001', responsible: ['r1'], accountable }] },
      activity_sequence: { activities: [{ id: 'act-001', description: 'Do it' }] },
    });
    assert.equal(result.valid, true);
    return result.warnings;
  };
  assert.deepEqual(warnings('r2', 'r2'), []);
  assert.deepEqual(warnings('r1', 'r1'), []);
  assert.deepEqual(warnings('Clerk', 'r1'), []);
  assert.match(warnings('r2', 'r1').join(), /act-001.*not the process owner/);
  assert.match(warnings(null, 'r1').join(), /process_owner is not recorded.*act-001/);
  assert.match(warnings('Someone else', 'r1').join(), /"Someone else" is not in.*act-001/);
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});
