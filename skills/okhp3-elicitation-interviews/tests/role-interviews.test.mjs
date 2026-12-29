import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generateQuestionPlan } from '../scripts/generate-question-plan.mjs';
import { loadFile, parseYaml } from '../scripts/parse-yaml-minimal.mjs';

const fixture = fileURLToPath(new URL('../assets/fixtures/interview-pir.yaml', import.meta.url));
const script = fileURLToPath(new URL('../scripts/generate-question-plan.mjs', import.meta.url));
const pir = await loadFile(fixture);
const run = (...args) => spawnSync(process.execPath, [script, fixture, ...args], { encoding: 'utf8' });

test('without a target the existing gap plan stays focused on unresolved questions', () => {
  const { plan } = generateQuestionPlan(pir);
  assert.equal(plan.question_count, 2);
  assert.equal('target_role' in plan, false);
  assert.deepEqual(plan.questions.map(q => q.question), [pir.open_questions[0], pir.open_questions[1].question]);
  const complete = generateQuestionPlan({ ...pir, open_questions: [] });
  assert.equal(complete.plan.question_count, 0);
  assert.match(complete.warnings[0], /PIR appears complete/);
});

for (const [type, focus, probe] of [
  ['initiator', /start/, /information/],
  ['performer', /work you actually did/, /repeat/],
  ['reviewer', /check/, /evidence/],
  ['approver', /authority/, /rule/],
  ['notified', /learn the outcome/, /update/],
  ['system', /operator/, /failed/],
]) {
  test(`${type} interviews use the recorded responsibility and only that actor's steps`, () => {
    const actor = pir.actors.find(a => a.type === type);
    const roleId = actor.role_id;
    const { valid, plan } = generateQuestionPlan(pir, { roleId });
    assert.equal(valid, true);
    assert.equal(plan.target_role, actor.role_name);
    assert.equal(plan.target_role_id, roleId);
    assert.equal(plan.target_type, type);
    assert.equal(plan.question_count, plan.questions.length);
    assert.equal(new Set(plan.questions.map(q => q.id)).size, plan.questions.length);
    const [first] = plan.questions;
    assert.match(first.question, focus);
    assert.match(first.probe, probe);
    assert.equal(first.source_field, `actors[${pir.actors.indexOf(actor)}]`);
    const steps = pir.steps.filter(s => s.actor_role_id === roleId);
    const linked = plan.questions.filter(q => q.step_id);
    assert.deepEqual(linked.map(q => q.step_id), steps.map(s => s.id));
    assert.deepEqual(linked.map(q => q.step_description), steps.map(s => s.description));
    const pending = plan.questions.filter(q => q.type === 'follow-up');
    assert.deepEqual(pending.map(q => q.question), [pir.open_questions[0], pir.open_questions[1].question]);
    assert.equal(pending[1].open_question_id, 'oq-coverage');
    assert.equal(pending[0].source_field, 'open_questions[0]');
  });
}

test('each target gets one optional evidence question without renumbering the plan', () => {
  const focus = {
    process_owner: /outcome.*reached/,
    initiator: /trigger.*first action/,
    performer: /started work/,
    reviewer: /version.*checked/,
    approver: /authority.*at the time/,
    notified: /first saw.*update/,
    system: /retry.*same case/,
  };
  const before = structuredClone(pir);
  for (const [type, topic] of Object.entries(focus)) {
    const actor = pir.actors.find(a => a.type === type);
    const options = type === 'process_owner' ? { owner: true } : { roleId: actor.role_id };
    const { plan } = generateQuestionPlan(pir, options);
    const [role, ...rest] = plan.questions;
    const [original, optional, ...extra] = role.probe.split(' Optional follow-up: ');
    assert.match(original, /\?$/);
    assert.match(optional, topic);
    assert.match(optional, /^[^?]+\?$/);
    assert.equal(extra.length, 0);
    assert.ok(rest.every(q => !q.probe.includes('Optional follow-up:')));
    const steps = actor ? pir.steps.filter(s => s.actor_role_id === actor.role_id) : [];
    assert.equal(plan.question_count, 1 + steps.length + pir.open_questions.length);
    assert.deepEqual(plan.questions.map(q => q.id),
      Array.from({ length: plan.question_count }, (_, i) => `q-${String(i + 1).padStart(3, '0')}`));
  }
  assert.deepEqual(pir, before);
});

test('two approvers with the same title cannot inherit one another’s steps', () => {
  const second = { ...pir.actors.find(a => a.type === 'approver'), role_id: 'role-backup' };
  const copy = { ...pir, actors: [...pir.actors, second], exceptions: [] };
  const before = structuredClone(copy);
  const { plan } = generateQuestionPlan(copy, { roleId: second.role_id });
  assert.equal(plan.questions.some(q => q.step_id), false);
  assert.ok(plan.questions.some(q => q.section === 'exceptions'));
  assert.deepEqual(copy, before);
});

test('owner mode follows process_owner even if an actor has the same name', () => {
  const { plan } = generateQuestionPlan(pir, { owner: true });
  assert.equal(plan.target_role, pir.process_owner);
  assert.equal(plan.target_type, 'process_owner');
  assert.equal('target_role_id' in plan, false);
  assert.equal(plan.questions[0].source_field, 'process_owner');
  assert.match(plan.questions[0].question, /accountable/);
  assert.equal(plan.questions.some(q => q.step_id), false);
});

test('unknown, duplicate or malformed targets never fall back to a general interview', () => {
  const roleId = pir.actors[0].role_id;
  for (const [record, options] of [
    [pir, { roleId: ' ' }],
    [pir, { roleId: 'role-unknown' }],
    [pir, { roleId: pir.actors[0].role_name }],
    [pir, { roleId, owner: true }],
    [{ ...pir, actors: [...pir.actors, pir.actors[0]] }, { roleId }],
    [{ ...pir, actors: [{ role_id: roleId, type: 'constructor' }] }, { roleId }],
    [{ ...pir, process_owner: '' }, { owner: true }],
  ]) {
    const result = generateQuestionPlan(record, options);
    assert.equal(result.valid, false);
    assert.equal(result.plan, null);
    assert.ok(result.errors.length);
  }
});

test('role and owner CLI plans round-trip as YAML and include the original open questions', () => {
  for (const [args, options] of [
    [['--role', 'role-lead'], { roleId: 'role-lead' }],
    [['--owner'], { owner: true }],
  ]) {
    const { status, stderr, stdout } = run(...args);
    assert.equal(status, 0, stderr);
    assert.deepEqual(parseYaml(stdout), generateQuestionPlan(pir, options).plan);
  }
});

test('the CLI rejects missing, conflicting, misspelled and unknown role arguments', () => {
  for (const args of [['--role'], ['--role', 'role-host', '--owner'], ['--rol'], ['--role', 'missing']]) {
    const { status, stderr, stdout } = run(...args);
    assert.notEqual(status, 0);
    assert.match(stderr, /Usage|role_id/);
    assert.equal(stdout, '');
  }
});
