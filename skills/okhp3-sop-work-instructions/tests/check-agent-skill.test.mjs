import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkAgentSkill } from '../scripts/check-agent-skill.mjs';
import { generateAgentSkill } from '../scripts/generate-agent-skill.mjs';
import { runCli } from './run-cli.mjs';

const pns = (over = {}) => ({
  process_id: 'p1', process_name: 'Order Check', process_owner: 'lead', version: '1.0', status: 'validated',
  activity_sequence: { activities: [
    { id: 'a', description: 'Check order', actor_role_id: 'clerk' },
    { id: 'b', description: 'Ship order', actor_role_id: 'clerk' },
  ] },
  business_rules: [{ id: 'r1', description: 'Keep receipts', applies_to: 'a' }],
  ...over,
});
const written = generateAgentSkill(pns());
const check = (record, over = {}) => checkAgentSkill(record, { ...written, ...over });
const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const examplePns = file('../../okhp3-process-narrative-authoring/assets/fixtures/pns-example.yaml');

test('a skill matches the record it was written from, also with Windows line endings or another name', () => {
  assert.deepEqual(check(pns()), { matches: true, problems: [] });
  const windows = (value) => value.replace(/\n/g, '\r\n');
  assert.equal(check(pns(), { skill: windows(written.skill), record: windows(written.record) }).matches, true);
  const other = generateAgentSkill(pns(), { name: 'my-orders' });
  assert.equal(checkAgentSkill(pns(), other).matches, true);
});

test('a changed record is found, with the section and the step', () => {
  const { matches, problems } = check(pns({ business_rules: [{ id: 'r1', description: 'Keep receipts for a year', applies_to: 'a' }] }));
  assert.equal(matches, false);
  assert.deepEqual(problems, ['The record differs from the copy in the skill: business_rules', 'The skill would read differently now in: step `a`']);
});

test('a change that the skill does not show is still found, and a story is not a change', () => {
  assert.deepEqual(check(pns({ department: 'Sales' })).problems, ['The record differs from the copy in the skill: department']);
  assert.equal(check(pns({ step_stories: [{ id: 's1', story: 'Once' }] })).matches, true);
});

test('an edit by hand is found, and told apart from a changed record', () => {
  const { problems } = check(pns(), { skill: written.skill.replace('Keep receipts', 'Throw receipts away') });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^The record is the same, but somebody edited SKILL\.md.* in: step `a`$/);
});

test('a step that comes twice, or at another place, is found', () => {
  const [, a, b] = written.skill.match(/(### 1\.[^]*?)(### 2\.[^]*?)\n## /);
  assert.match(check(pns(), { skill: written.skill.replace(a, `${a.replace('Keep', 'Burn')}${a}`) }).problems[0], /in: step `a`$/);
  assert.match(check(pns(), { skill: written.skill.replace(a + b, b + a) }).problems[0], /in: /);
  assert.doesNotMatch(check(pns(), { skill: written.skill.replace(a + b, b + a) }).problems[0], /in: $/);
});

test('a record that is no longer confirmed, or has errors, does not match', () => {
  assert.match(check(pns({ status: 'analyzed' })).problems.join('\n'), /copy in the skill: status\n.*the header/);
  assert.equal(check(pns(), { problems: ['[V3] no RACI'] }).problems[0], '[V3] no RACI');
  assert.match(check(pns({ process_name: 'Order\u202e Check' })).problems[0], /can't see/);
});

test('the command line says so with its exit code, and changes nothing', { skip: !existsSync(examplePns) }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'agent skill '));
  const run = (...args) => runCli(file('../scripts/check-agent-skill.mjs'), ...args);
  const skill = join(folder, 'purchase-order-approval');
  try {
    assert.equal((await runCli(file('../scripts/generate-agent-skill.mjs'), examplePns, '--out', folder)).status, 0);
    assert.equal((await run(examplePns, skill)).status, 0);
    writeFileSync(join(skill, 'extra.sh'), 'x');
    assert.match((await run(examplePns, skill)).stderr, /^NOTE: .*extra\.sh/);
    const edited = `${readFileSync(join(skill, 'SKILL.md'), 'utf8')}\nPay at once.\n`;
    writeFileSync(join(skill, 'SKILL.md'), edited);
    const { status, stderr } = await run(examplePns, skill);
    assert.equal(status, 1);
    assert.match(stderr, /^DIFFERS: The record is the same/);
    assert.equal(readFileSync(join(skill, 'SKILL.md'), 'utf8'), edited);
    assert.equal((await run(examplePns, folder)).status, 2);
    assert.equal((await run(examplePns)).status, 2);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
