/**
 * validate-skill.test.mjs — okhp3-decision-model-authoring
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
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-decision-model-authoring');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('DMN') || read('SKILL.md').includes('OMG')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/dmn-modeling-rules.md',
  'scripts/validate-decision-model.mjs',
  'assets/fixtures/decision-model-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('validateDecisionModel exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-decision-model.mjs')).href);
  assert.equal(typeof mod.validateDecisionModel, 'function');
});

test('validateDecisionModel returns { valid, errors, warnings, rules_fired }', async () => {
  const { validateDecisionModel } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-decision-model.mjs')).href);
  const result = validateDecisionModel({});
  assert.equal(typeof result.valid, 'boolean');
  assert.ok(Array.isArray(result.errors));
  assert.ok(Array.isArray(result.warnings));
  assert.ok(Array.isArray(result.rules_fired));
});

test('validateDecisionModel returns invalid for empty decisions', async () => {
  const { validateDecisionModel } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-decision-model.mjs')).href);
  const result = validateDecisionModel({ decisions: [] });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(e => e.includes('DM-1')));
});

test('dmn-modeling-rules.md documents all 6 hit policies', () => {
  const content = read('references/dmn-modeling-rules.md');
  for (const p of ['Unique', 'First', 'Any', 'Collect', 'Rule Order', 'Output Order']) {
    assert.ok(content.includes(p), 'must document hit policy: ' + p);
  }
});

test('SKILL.md is status recommended-extension', () => {
  assert.ok(read('SKILL.md').includes('recommended-extension'));
});

test('the example table in SKILL.md has exactly one rule for every input, as hit policy U asks', () => {
  const rows = [...read('SKILL.md').matchAll(/^\| ([≤>][^|]*) \| (\w+) \| [^|]+ \| [^|]+ \|$/gm)].map(([, amount, level]) => ({ amount, level }));
  assert.ok(rows.length >= 4);
  const holds = (amount, value) => amount.split(' and ').every((part) => {
    const [, sign, limit] = /^([≤>]) (\d+)$/.exec(part.trim());
    return sign === '>' ? value > +limit : value <= +limit;
  });
  for (const value of [0, 1000, 1001, 10000, 10001, 15000]) {
    for (const level of ['manager', 'staff']) {
      assert.equal(rows.filter((r) => holds(r.amount, value) && (r.level === 'any' || r.level === level)).length, 1, value + ', ' + level);
    }
  }
});

test('SKILL.md lists every hit policy and input type that the script accepts', () => {
  const script = read('scripts/validate-decision-model.mjs');
  const accepted = (name) => [...script.match(new RegExp('const ' + name + ' = \\[(.*)\\]'))[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  const field = (name) => read('SKILL.md').split('\n').find((line) => line.startsWith('| `' + name + '` |'));
  for (const policy of accepted('VALID_HIT_POLICIES')) assert.ok(field('hit_policy').includes('`' + policy + '`'), policy);
  for (const type of accepted('VALID_TYPES')) assert.ok(field('inputs[]').includes(type), type);
  assert.ok(field('rules[]').includes('`rule_id`'));
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});

test('conditions that differ only in case are different values, and output: "FAIL" is accepted', async () => {
  const { validateDecisionModel } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-decision-model.mjs')).href);
  const rule = (rule_id, code, output) => ({ rule_id, conditions: { code }, output, annotation: 'x' });
  const model = (rules) => ({ process_id: 'p', decisions: [{ decision_id: 'dp-1', decision_name: 'Route', activity_id: 'act-001', hit_policy: 'U',
    inputs: [{ name: 'code', type: 'string' }], outputs: [{ name: 'route', values: ['A', 'B'] }], rules }] });
  const pns = { process_id: 'p', activity_sequence: { activities: [{ id: 'act-001' }] }, decision_points: [{ id: 'dp-1', outcomes: [{ label: 'A' }, { label: 'B' }] }] };
  assert.deepEqual(validateDecisionModel(model([rule('r1', 'US', { route: 'A' }), rule('r2', 'us', { route: 'B' }), rule('r3', 'XX', 'FAIL')]), pns).errors, []);
  assert.ok(validateDecisionModel(model([rule('r1', 'ANY', { route: 'A' }), rule('r2', 'us', { route: 'B' })]), pns).errors.some((e) => e.startsWith('DM-7')));
});
