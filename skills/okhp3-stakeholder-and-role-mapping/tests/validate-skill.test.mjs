/**
 * validate-skill.test.mjs — okhp3-stakeholder-and-role-mapping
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
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-stakeholder-and-role-mapping');
});
test('bp_skill_version present', () => {
  assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version);
});
test('standards_refs non-empty', () => {
  assert.ok(read('SKILL.md').includes('BABOK'));
});
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/stakeholder-identification-rules.md',
  'scripts/generate-stakeholder-register.mjs',
  'assets/fixtures/stakeholder-register-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('generateStakeholderRegister exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-stakeholder-register.mjs')).href);
  assert.equal(typeof mod.generateStakeholderRegister, 'function');
});

test('interest and influence nobody gave are written as not recorded', async () => {
  const { generateStakeholderRegister } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-stakeholder-register.mjs')).href);
  const actor = { role_id: 'r1', role_name: 'Clerk', type: 'performer' };
  const { register } = generateStakeholderRegister({ process_id: 'p', actors: [actor, { ...actor, role_id: 'r2', interest: 'fewer errors', influence: 'low' }] });
  assert.deepEqual(register.stakeholders.map((s) => [s.interest, s.influence]), [['not recorded', 'not recorded'], ['fewer errors', 'low']]);
});

test('an unknown type or influence is reported, not turned into a strategy', async () => {
  const { generateStakeholderRegister } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-stakeholder-register.mjs')).href);
  const run = (...actors) => generateStakeholderRegister({ process_id: 'p', actors: actors.map((a, i) => ({ role_id: 'r' + i, role_name: 'Role ' + i, ...a })) });
  const odd = run({ type: 'initiator' }, { type: 'supplier', influence: 'huge' }, { type: 'approver' });
  assert.match(odd.register.stakeholders[1].engagement_strategy, /^Not determined/);
  assert.equal(odd.warnings.length, 2);
  assert.match(odd.warnings.join(), /unknown type "supplier".*influence "huge"/);
  assert.match(run({ type: 'initiator' }, { type: 'performer' }).warnings.join(), /nobody has the Consult strategy/);
  assert.deepEqual(run({ type: 'initiator' }, { type: 'reviewer' }).warnings, []);
});

test('the example register uses the same keys as the script, and says why each role is where it is on the grid', async () => {
  const { loadDocument } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/parse-yaml-minimal.mjs')).href);
  const { generateStakeholderRegister } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-stakeholder-register.mjs')).href);
  const example = await loadDocument(join(SKILL_ROOT, 'assets/fixtures/stakeholder-register-example.yaml'));
  const { register } = generateStakeholderRegister({ process_id: 'p', actors: [{ role_id: 'r', role_name: 'R', type: 'initiator' }] });
  assert.deepEqual(Object.keys(example).sort(), Object.keys(register).sort());
  const grid = { high: { low: 'Keep Satisfied', high: 'Manage Closely' }, low: { low: 'Monitor', high: 'Keep Informed' } };
  for (const s of example.stakeholders) {
    const [, interest] = /Interest: (high|low)/.exec(s.notes);
    const influence = s.influence === 'medium' ? /Influence: closer to (high|low)/.exec(s.notes)[1] : s.influence;
    assert.equal(s.grid_position, grid[influence][interest], s.name);
  }
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});

test('a process owner who is not an actor gets a warning', async () => {
  const { generateStakeholderRegister } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/generate-stakeholder-register.mjs')).href);
  const warned = (owner) => generateStakeholderRegister({ process_id: 'p', process_owner: owner, actors: [{ role_id: 'role-clerk', role_name: 'Clerk', type: 'performer' }] })
    .warnings.some((w) => w.includes('process owner'));
  assert.equal(warned('Library Manager'), true);
  for (const owner of ['Clerk', 'role-clerk', undefined]) assert.equal(warned(owner), false, String(owner));
});
