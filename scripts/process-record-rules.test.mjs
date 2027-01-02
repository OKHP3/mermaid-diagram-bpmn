// One case for each rule that keeps a faulty process record from being published.
// The rules live in several skills. A skill's own tests mostly use records that pass,
// so a rule could stop working without a failing test. Each case here breaks one rule.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { PNS_STATES, checkPnsStatusTransition } from './check-pns-status-transition.mjs';
import { validatePns } from '../skills/okhp3-process-narrative-authoring/scripts/validate-pns.mjs';
import { scorePnsQuality } from '../skills/okhp3-process-narrative-authoring/scripts/score-pns-quality.mjs';
import { parseYaml } from '../skills/okhp3-process-narrative-authoring/scripts/parse-yaml-minimal.mjs';
import { runValidationSuite } from '../skills/okhp3-process-validation-scoring/scripts/run-validation-suite.mjs';
import { fileHash } from '../skills/okhp3-process-validation-scoring/scripts/file-hash.mjs';
import { toYaml } from '../skills/okhp3-process-validation-scoring/scripts/write-yaml-minimal.mjs';
import { buildPublicationBundle } from '../skills/okhp3-publication-handoff-packaging/scripts/build-publication-bundle.mjs';

const member = { role_id: 'member', role_name: 'Member', type: 'initiator' };
const clerk = { role_id: 'clerk', role_name: 'Clerk', type: 'performer' };
const steps = ['Request a book', 'Check the account', 'Record the loan'].map((description, i) =>
  ({ id: `act-00${i + 1}`, description, actor_role_id: i ? 'clerk' : 'member' }));

/** A complete intake record, process record and diagram of one small library loan. */
function readySet() {
  const shared = {
    process_id: 'loan', process_name: 'Book loan', process_owner: 'clerk', department: 'Lending',
  };
  const inputs = [{ id: 'card', name: 'Card', source: 'Member' }];
  const outputs = [{ id: 'receipt', name: 'Loan receipt', consumer: 'Member' }];
  const exceptions = [{ id: 'scanner', description: 'The scanner fails', handling: 'Record the loan on paper' }];
  const rules = [{ id: 'rule', description: 'Require a card', source: 'Lending policy' }];
  const controls = [{ id: 'check', description: 'Check the card', type: 'validation', activities_covered: steps.map((s) => s.id) }];
  const pir = {
    ...shared, pir_version: '0.1', elicitation_method: 'interview', status: 'complete', actors: [member, clerk], steps,
    trigger: { description: 'A member requests a book', event_type: 'message' }, inputs, outputs, exceptions,
    business_rules: rules, systems: [{ name: 'Catalog' }], controls,
  };
  const pns = {
    ...shared, pns_version: '0.3.0', status: 'validated', version: '1.0', apqc_pcf_mapping: '4.1.1',
    process_box: {
      trigger: 'A member requests a book', inputs, outputs, criteria: 'The member receives a receipt',
      resources: 'Catalog', responsibilities: 'The clerk records the loan', risks: 'Lost books',
    },
    babok_core_concepts: {
      change: 'Record each loan in the catalog', need: 'Keep the catalog accurate',
      solution: 'Link each loan to a member', stakeholders: 'Library members and clerks',
      value: 'Reduce disputes over loans', context: 'A library with one lending desk',
    },
    activity_sequence: { activities: steps },
    roles_and_raci: {
      roles: [member, clerk],
      raci_matrix: steps.map((s) => ({ activity_id: s.id, responsible: [s.actor_role_id], accountable: 'clerk' })),
    },
    business_rules: rules, decision_points: [], exception_paths: exceptions,
    kpis: [{ id: 'loans', formula: 'Count receipts', data_source: 'Catalog' }],
    systems_and_integrations: [{ system_name: 'Catalog' }], controls_and_compliance: controls,
    open_questions: [], revision_history: [], validation: { ready_for_publication: true },
  };
  const bpmn = ['process-map', 'pool library "Library" {', '  start s',
    ...steps.map((s) => `  task ${s.id.replace('-', '')} "${s.description}"`),
    '  end e', '  s --> act001', '  act001 --> act002', '  act002 --> act003', '  act003 --> e', '}'].join('\n');
  return structuredClone({ pir, pns, bpmn });
}

test('the complete set is ready, so each case below fails for its own reason', () => {
  const { pir, pns, bpmn } = readySet();
  assert.deepEqual(validatePns(pns).errors, []);
  assert.equal(scorePnsQuality(pns).ready_for_publication, true);
  const suite = runValidationSuite({ pir, pns, bpmn });
  assert.deepEqual(suite.errors, []);
  assert.equal(suite.report.ready_for_publication, true);
});

/** Complete enough to pass the intake score, so only the rule itself can stop it. */
function oneStepWithoutActor() {
  const { pir } = readySet();
  delete pir.steps[0].actor_role_id;
  return pir;
}

const firstRow = (pns) => pns.roles_and_raci.raci_matrix[0];
for (const [name, rule, finding, damage] of [
  ['a status that is not a lifecycle state', 'V1', /status must be one of/, (pns) => { pns.status = 'approved'; }],
  ['a section that is missing', 'V1', /Missing required section: kpis/, (pns) => { delete pns.kpis; }],
  ['a step whose role is not defined', 'V2', /actor_role_id "nobody" is not defined/, (pns) => { pns.activity_sequence.activities[0].actor_role_id = 'nobody'; }],
  ['a business rule with no source', 'V2', /missing a source citation/, (pns) => { delete pns.business_rules[0].source; }],
  ['an unknown responsible role', 'V3', /names unknown role "nobody"/, (pns) => { firstRow(pns).responsible = ['nobody']; }],
  ['an unknown consulted role', 'V3', /names unknown role "nobody"/, (pns) => { firstRow(pns).consulted = ['nobody']; }],
  ['two RACI entries for one step', 'V3', /more than one RACI entry/, (pns) => { pns.roles_and_raci.raci_matrix.push({ ...firstRow(pns) }); }],
  ['two accountable roles in a list', 'V3', /more than one Accountable role/, (pns) => { firstRow(pns).accountable = ['member', 'clerk']; }],
  ['two accountable roles in one text', 'V3', /more than one Accountable role/, (pns) => { firstRow(pns).accountable = 'member, clerk'; }],
  ['no accountable role', 'V3', /missing an Accountable role/, (pns) => { firstRow(pns).accountable = ''; }],
  ['no responsible role', 'V3', /has no Responsible role/, (pns) => { firstRow(pns).responsible = []; }],
  ['a step with no RACI entry', 'V3', /has no RACI entry/, (pns) => { pns.roles_and_raci.raci_matrix.pop(); }],
  ['a RACI entry for a step that does not exist', 'V3', /refers to unknown activity/, (pns) => { firstRow(pns).activity_id = 'act-099'; }],
]) {
  test(`${name} keeps the record from being published`, () => {
    const { pir, pns, bpmn } = readySet();
    damage(pns);
    const { valid, errors } = validatePns(pns);
    assert.equal(valid, false);
    assert.ok(errors.some((text) => text.startsWith(`[${rule}]`) && finding.test(text)), errors.join('\n'));
    assert.equal(scorePnsQuality(pns).ready_for_publication, false, 'the quality score');
    const { report } = runValidationSuite({ pir, pns, bpmn });
    assert.ok(report.blocking_errors.includes(rule), 'the validation suite');
    assert.equal(report.ready_for_publication, false, 'the validation suite');
  });
}

test('a score written in the file is not trusted', () => {
  const { pir, pns, bpmn } = readySet();
  firstRow(pns).responsible = [];
  pns.validation = { pns_quality_score: 100, ready_for_publication: true };
  assert.equal(scorePnsQuality(pns).ready_for_publication, false);
  assert.equal(runValidationSuite({ pir, pns, bpmn }).report.ready_for_publication, false);
});

for (const [name, rule, change] of [
  ['no process record', 'V1', { pns: undefined }],
  ['an empty intake record that claims to be ready', 'V8', { pir: { validation: { completeness_score: 100, ready_for_narrative: true } } }],
  ['an intake step that names no role', 'V8', { pir: oneStepWithoutActor() }],
  ['the intake record of another process', 'V8', { pir: { ...readySet().pir, process_id: 'return' } }],
  ['no diagram', 'V9', { bpmn: undefined }],
  ['a diagram with a line that cannot be read', 'V9', { bpmn: `${readySet().bpmn}\ntaks x "Typo"` }],
]) {
  test(`the validation suite is not ready with ${name}`, () => {
    const { valid, report } = runValidationSuite({ ...readySet(), ...change });
    assert.equal(valid, false);
    assert.ok(report.blocking_errors.includes(rule), report.blocking_errors.join());
    assert.equal(report.ready_for_publication, false);
  });
}

const folders = [];
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** A folder that the packaging skill accepts, with its validation report replaced when `report` is given. */
function bundle(report) {
  const folder = mkdtempSync(join(tmpdir(), 'process-rules-'));
  folders.push(folder);
  const { pir, pns, bpmn } = readySet();
  const files = { 'pir.yaml': toYaml(pir), 'pns.yaml': toYaml(pns), 'bpmn-beta.mmd': bpmn, 'sop.md': '# Lend a book\n' };
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
  const hashes = ['input_hashes:', `  pir: ${fileHash(files['pir.yaml'])}`, `  pns: ${fileHash(files['pns.yaml'])}`, `  bpmn: ${fileHash(bpmn)}`, ''].join('\n');
  writeFileSync(join(folder, 'validation-report.yaml'), `${report ?? 'ready_for_publication: true'}\n${hashes}`);
  return { folder, result: buildPublicationBundle(folder) };
}

test('a ready set can be packaged, and the package never claims an approval', () => {
  const { result } = bundle();
  assert.deepEqual(result.errors, []);
  assert.equal(result.valid, true);
  const { approvals } = result.approvals;
  assert.ok(approvals.length > 0);
  for (const approval of approvals) {
    assert.equal(approval.status, 'pending');
    assert.equal(approval.approval_date, '');
  }
});

for (const report of ['composite_score: 100', 'ready_for_publication: false', '# ready_for_publication: true', 'note: "ready_for_publication: true"',
  'ready_for_publication: true, except step 2', 'previous:\n  ready_for_publication: true']) {
  test(`packaging stops when the report only says ${JSON.stringify(report)}`, () => {
    const { result } = bundle(report);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((text) => text.startsWith('BUNDLE-1')), result.errors.join('\n'));
  });
}

test('packaging stops when a file changed after it was validated', () => {
  const { folder } = bundle();
  writeFileSync(join(folder, 'bpmn-beta.mmd'), 'process-map\n  start s\n');
  const { valid, errors } = buildPublicationBundle(folder);
  assert.equal(valid, false);
  assert.ok(errors.some((text) => /^BUNDLE-6: Changed since validation: bpmn-beta\.mmd/.test(text)), errors.join('\n'));
});

test('the validator, the status checker, the site and the template name the same states', () => {
  const { pns } = readySet();
  pns.status = 'no such state';
  const [, accepted] = validatePns(pns).errors.join('\n').match(/status must be one of: (.+), got/);
  assert.deepEqual(accepted.split(', '), PNS_STATES);
  const site = readFileSync(new URL('../app/src/data/skills-registry.ts', import.meta.url), 'utf8');
  const lifecycle = site.slice(site.indexOf('export const PNS_LIFECYCLE'), site.indexOf('export const PNS_SECTIONS'));
  assert.deepEqual([...lifecycle.matchAll(/status: "([^"]+)"/g)].map((match) => match[1]), PNS_STATES);
  const template = readFileSync(new URL('../app/scripts/pns-template.mjs', import.meta.url), 'utf8');
  const comment = template.slice(template.indexOf('\nstatus:')).match(/^\nstatus:.*(?:\n\s+#.*)*/)[0];
  assert.deepEqual(PNS_STATES.filter((state) => !comment.includes(state)), []);
});

test('a status moves one state at a time, and only a published process is retired', () => {
  const moves = (from, to) => checkPnsStatusTransition(from, to).valid;
  PNS_STATES.slice(1).forEach((state, i) => assert.equal(moves(PNS_STATES[i], state), true, `${PNS_STATES[i]} to ${state}`));
  assert.equal(moves('draft-intake', 'elicited'), false);
  assert.equal(moves('packaged', 'deprecated'), false);
  assert.equal(moves('deprecated', 'published'), false);
  assert.equal(moves('published', 'approved'), false);
});

test('a version number stays text and an inline list stays a list', () => {
  assert.deepEqual(parseYaml('pns_version: "0.1"\nresponsible: [member, "Clerk, lead"]\nempty: []\n'),
    { pns_version: '0.1', responsible: ['member', 'Clerk, lead'], empty: [] });
});
