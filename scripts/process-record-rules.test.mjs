// Cases for the rules that keep a faulty process record from being published.
// The rules live in several skills. A skill's own tests mostly use records that pass,
// so a rule could stop working without a failing test. Each case here breaks one rule.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PNS_STATES, checkPnsStatusTransition } from './check-pns-status-transition.mjs';
import { validatePns } from '../skills/okhp3-process-narrative-authoring/scripts/validate-pns.mjs';
import { scorePnsQuality } from '../skills/okhp3-process-narrative-authoring/scripts/score-pns-quality.mjs';
import { parseYaml } from '../skills/okhp3-process-narrative-authoring/scripts/parse-yaml-minimal.mjs';
import { validatePir } from '../skills/okhp3-process-intake-and-scope/scripts/validate-pir.mjs';
import { runValidationSuite } from '../skills/okhp3-process-validation-scoring/scripts/run-validation-suite.mjs';
import { fileHash } from '../skills/okhp3-process-validation-scoring/scripts/file-hash.mjs';
import { toYaml } from '../skills/okhp3-process-validation-scoring/scripts/write-yaml-minimal.mjs';
import { buildPublicationBundle } from '../skills/okhp3-publication-handoff-packaging/scripts/build-publication-bundle.mjs';

const SECTIONS = ['process_box', 'activity_sequence', 'roles_and_raci', 'business_rules', 'decision_points', 'exception_paths',
  'kpis', 'systems_and_integrations', 'controls_and_compliance', 'open_questions', 'revision_history', 'validation'];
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
  // Two clones, so that damage to one record leaves the other whole.
  return { pir: structuredClone(pir), pns: structuredClone(pns), bpmn };
}

test('the complete set is ready, so each case below fails for its own reason', () => {
  const { pir, pns, bpmn } = readySet();
  assert.deepEqual(validatePir(pir).errors, []);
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
const firstStep = (pns) => pns.activity_sequence.activities[0];
/** A decision that is complete, so each case can take one part away. */
function addDecision(pns, change) {
  const decision = {
    id: 'dec-1', question: 'Is the account clear?', activity_id: 'act-002',
    outcomes: [{ label: 'Yes', next_activity: 'act-003' }, { label: 'No', next_activity: 'end' }],
  };
  pns.decision_points = [decision];
  change(decision);
}

test('a complete decision is accepted', () => {
  const { pns } = readySet();
  addDecision(pns, () => {});
  assert.deepEqual(validatePns(pns).errors, []);
});

for (const [name, rule, finding, damage] of [
  ...['pns_version', 'process_id', 'process_name', 'process_owner', 'department', 'status', 'version'].map((field) =>
    [`a record with no ${field}`, 'V1', new RegExp(`Missing required field: ${field}$`), (pns) => { delete pns[field]; }]),
  ...SECTIONS.map((section) =>
    [`a record with no ${section} section`, 'V1', new RegExp(`Missing required section: ${section}$`), (pns) => { delete pns[section]; }]),
  ['a status that is not a lifecycle state', 'V1', /status must be one of/, (pns) => { pns.status = 'approved'; }],
  ['core concepts that are mostly blank', 'V1', /requires at least 4 of 6 fields/, (pns) => { Object.assign(pns.babok_core_concepts, { change: '', need: 'Too short', value: 'Not recorded' }); }],
  ['only two steps', 'V1', /needs at least 3 entries, found 2/, (pns) => { pns.activity_sequence.activities.pop(); pns.roles_and_raci.raci_matrix.pop(); pns.controls_and_compliance[0].activities_covered.pop(); }],
  ['no roles', 'V1', /roles_and_raci.roles is empty/, (pns) => { pns.roles_and_raci.roles = []; }],
  ['one step id used twice', 'V2', /Activity id "act-001" is used more than once/, (pns) => { pns.activity_sequence.activities.push({ ...firstStep(pns) }); }],
  ['one role id used twice', 'V2', /Role id "clerk" is used more than once/, (pns) => { pns.roles_and_raci.roles.push({ ...clerk }); }],
  ['a step with no id', 'V2', /An activity has no id/, (pns) => { pns.activity_sequence.activities.push({ description: 'Return the card', actor_role_id: 'clerk' }); }],
  ['a step with no description', 'V2', /is missing a description/, (pns) => { firstStep(pns).description = ''; }],
  ['a step described in one word', 'V2', /description is too short/, (pns) => { firstStep(pns).description = 'Ask'; }],
  ['a step with no role', 'V2', /is missing actor_role_id/, (pns) => { firstStep(pns).actor_role_id = ''; }],
  ['a step whose role is not defined', 'V2', /actor_role_id "nobody" is not defined/, (pns) => { firstStep(pns).actor_role_id = 'nobody'; }],
  ['a step that uses the word for the end as its id', 'V2', /cannot be an activity id/, (pns) => {
    firstStep(pns).id = 'end'; firstRow(pns).activity_id = 'end'; pns.controls_and_compliance[0].activities_covered[0] = 'end';
  }],
  ['a business rule with no source', 'V2', /missing a source citation/, (pns) => { delete pns.business_rules[0].source; }],
  ['a control for a step that does not exist', 'V2', /refers to unknown activity "act-099"/, (pns) => { pns.controls_and_compliance[0].activities_covered.push('act-099'); }],
  ...['responsible', 'accountable', 'consulted', 'informed'].map((key) =>
    [`an unknown ${key} role`, 'V3', /names unknown role "nobody"/, (pns) => { firstRow(pns)[key] = key === 'accountable' ? 'nobody' : ['nobody']; }]),
  ['an empty RACI matrix', 'V3', /raci_matrix is empty/, (pns) => { pns.roles_and_raci.raci_matrix = []; }],
  ['two RACI entries for one step', 'V3', /more than one RACI entry/, (pns) => { pns.roles_and_raci.raci_matrix.push({ ...firstRow(pns) }); }],
  ['two accountable roles in a list', 'V3', /more than one Accountable role/, (pns) => { firstRow(pns).accountable = ['member', 'clerk']; }],
  ['two accountable roles in one text', 'V3', /more than one Accountable role/, (pns) => { firstRow(pns).accountable = 'member, clerk'; }],
  ['no accountable role', 'V3', /missing an Accountable role/, (pns) => { firstRow(pns).accountable = ''; }],
  ['no responsible role', 'V3', /has no Responsible role/, (pns) => { firstRow(pns).responsible = []; }],
  ['a step with no RACI entry', 'V3', /has no RACI entry/, (pns) => { pns.roles_and_raci.raci_matrix.pop(); }],
  ['a RACI entry for a step that does not exist', 'V3', /refers to unknown activity/, (pns) => { firstRow(pns).activity_id = 'act-099'; }],
  ['a role that no step names', 'V3', /does not appear in any RACI entry/, (pns) => { pns.roles_and_raci.roles.push({ role_id: 'auditor', role_name: 'Auditor', type: 'approver' }); }],
  ['a measure with no formula', 'V5', /is missing a formula/, (pns) => { pns.kpis[0].formula = ''; }],
  ['a measure with no data source', 'V5', /is missing a data_source/, (pns) => { delete pns.kpis[0].data_source; }],
  ['a decision in a record with no exceptions', 'V6', /decision points but no exception paths/, (pns) => { addDecision(pns, () => {}); pns.exception_paths = []; }],
  ['a decision with one answer', 'V6', /must have at least 2 outcomes, found 1/, (pns) => addDecision(pns, (decision) => decision.outcomes.pop())],
  ['an answer that leads to an unknown step', 'V6', /references unknown activity "act-099"/, (pns) => addDecision(pns, (decision) => { decision.outcomes[0].next_activity = 'act-099'; })],
  ['an answer that leads nowhere', 'V6', /does not say where it goes/, (pns) => addDecision(pns, (decision) => { delete decision.outcomes[0].next_activity; })],
  ['a step followed by an unknown step', 'V6', /next_activity refers to unknown activity "act-099"/, (pns) => { firstStep(pns).next_activity = 'act-099'; }],
  ['an exception whose owner is not defined', 'V6', /owner_role_id "nobody" is not defined/, (pns) => { pns.exception_paths[0].owner_role_id = 'nobody'; }],
  ['an exception with no handling', 'V6', /is missing a handling procedure/, (pns) => { pns.exception_paths[0].handling = ''; }],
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

test('something that is not a record is refused', () => {
  for (const value of [null, undefined, 'a text']) {
    assert.match(validatePns(value).errors.join(), /not a valid object/);
    assert.match(scorePnsQuality(value).errors.join(), /not a valid object/);
  }
});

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
  ['a diagram whose steps are not connected', 'V9', { bpmn: readySet().bpmn.split('\n').filter((line) => !line.includes('-->')).join('\n') }],
  ['the diagram of another process', 'V9', { bpmn: readySet().bpmn.replaceAll(/task (\w+) "[^"]+"/g, 'task $1 "Water the plants $1"') }],
  ['a diagram with a line that cannot be read', 'V9', { bpmn: `${readySet().bpmn}\ntaks x "Typo"` }],
]) {
  test(`the validation suite is not ready with ${name}`, () => {
    const { valid, report } = runValidationSuite({ ...readySet(), ...change });
    assert.equal(valid, false);
    assert.ok(report.blocking_errors.includes(rule), report.blocking_errors.join());
    assert.equal(report.ready_for_publication, false);
  });
}

test('a valid record that says almost nothing is not ready', () => {
  const { pir, pns, bpmn } = readySet();
  for (const section of ['exception_paths', 'business_rules', 'systems_and_integrations', 'controls_and_compliance', 'kpis']) pns[section] = [];
  Object.assign(pns.babok_core_concepts, { change: '', need: '' });
  assert.deepEqual(validatePns(pns).errors, []);
  assert.equal(scorePnsQuality(pns).ready_for_publication, false);
  const { report } = runValidationSuite({ pir, pns, bpmn });
  assert.deepEqual(report.blocking_errors, []);
  assert.equal(report.ready_for_publication, false);
});

test('a thin intake record is named with its score', () => {
  const { errors } = runValidationSuite({ ...readySet(), pir: { process_id: 'loan' } });
  assert.ok(errors.some((text) => /^V8: PIR completeness score is \d+; it must be/.test(text)), errors.join('\n'));
});

test('a diagram with only its first line is named as empty', () => {
  assert.match(runValidationSuite({ ...readySet(), bpmn: 'process-map\n' }).errors.join('\n'), /V9: process-map diagram has no elements/);
});

const blank = (...keys) => (record) => { const last = keys.pop(); delete keys.reduce((at, key) => at[key], record)[last]; };
const put = (value, ...keys) => (record) => { const last = keys.pop(); keys.reduce((at, key) => at[key], record)[last] = value; };
for (const [finding, damage] of [
  ...['pir_version', 'process_id', 'process_name', 'process_owner', 'department', 'elicitation_method', 'status'].map((field) =>
    [`Missing required field: ${field}`, blank(field)]),
  ['Invalid elicitation_method "guess"', put('guess', 'elicitation_method')],
  ['Invalid status "ready"', put('ready', 'status')],
  ['Missing required section: trigger', blank('trigger')],
  ['Missing required field: trigger.description', blank('trigger', 'description')],
  ['Missing required field: trigger.event_type', blank('trigger', 'event_type')],
  ['Invalid trigger.event_type "surprise"', put('surprise', 'trigger', 'event_type')],
  ...['actors', 'inputs', 'outputs', 'steps'].map((list) => [`${list} array is required`, put([], list)]),
  ['actors must have at least 2 entries', (pir) => pir.actors.pop()],
  ['actors must include at least one actor with type: initiator', put('performer', 'actors', 0, 'type')],
  ['actors must include at least one actor with type: performer or approver', put('initiator', 'actors', 1, 'type')],
  ['missing required field role_id', blank('actors', 0, 'role_id')],
  ['duplicate role_id "member"', put('member', 'actors', 1, 'role_id')],
  ['missing required field role_name', blank('actors', 0, 'role_name')],
  ['missing required field type', (pir) => pir.actors.push({ role_id: 'auditor', role_name: 'Auditor' })],
  ['invalid type "helper"', (pir) => pir.actors.push({ role_id: 'auditor', role_name: 'Auditor', type: 'helper' })],
  ['steps must have at least 3 entries', (pir) => pir.steps.pop()],
  ...[['inputs', 'id'], ['inputs', 'name'], ['outputs', 'id'], ['outputs', 'name'], ['steps', 'id'], ['steps', 'description'], ['steps', 'actor_role_id'],
    ['exceptions', 'id'], ['exceptions', 'description'], ['business_rules', 'id'], ['business_rules', 'description'], ['systems', 'name'],
    ['controls', 'id'], ['controls', 'type'], ['controls', 'description']].map(([list, field]) =>
    [`${list}[0]: missing required field ${field}`, blank(list, 0, field)]),
  ['controls[0]: invalid type "hope"', put('hope', 'controls', 0, 'type')],
]) {
  test(`an intake record is refused with: ${finding}`, () => {
    const { pir } = readySet();
    damage(pir);
    const { valid, errors } = validatePir(pir);
    assert.equal(valid, false);
    assert.ok(errors.some((text) => text.includes(finding)), errors.join('\n'));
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

for (const [name, finding, damage] of [
  ['a file changed after it was validated', /^BUNDLE-6: Changed since validation: bpmn-beta\.mmd/, (folder) => writeFileSync(join(folder, 'bpmn-beta.mmd'), 'process-map\n  start s\n')],
  ['the report names no file it checked', /^BUNDLE-6: Not recorded/, (folder) => writeFileSync(join(folder, 'validation-report.yaml'), 'ready_for_publication: true\n')],
  ['the report cannot be read', /^BUNDLE-6: validation-report\.yaml cannot be read/, (folder) => appendFileSync(join(folder, 'validation-report.yaml'), 'not yaml\n')],
  ['a file is empty', /^BUNDLE-2: Empty files: notes\.md/, (folder) => writeFileSync(join(folder, 'notes.md'), ' \n')],
  ['an approval was refused', /^BUNDLE-4: .*rejected/, (folder) => writeFileSync(join(folder, 'APPROVALS.yaml'), 'approvals:\n  - role: Process Owner\n    status: rejected\n')],
  ['the approvals cannot be read', /^BUNDLE-4: .*cannot be read/, (folder) => writeFileSync(join(folder, 'APPROVALS.yaml'), 'approvals: [\n')],
  ['there is no validation report', /^BUNDLE-1: validation-report\.yaml is missing/, (folder) => rmSync(join(folder, 'validation-report.yaml'))],
  ...['pir.yaml', 'pns.yaml', 'bpmn-beta.mmd', 'sop.md', 'validation-report.yaml'].map((file) =>
    [`${file} is missing`, new RegExp(`^BUNDLE-2: Missing required artifacts: ${file}$`), (folder) => rmSync(join(folder, file))]),
]) {
  test(`packaging stops when ${name}`, () => {
    const { folder } = bundle();
    damage(folder);
    const { valid, errors } = buildPublicationBundle(folder);
    assert.equal(valid, false);
    assert.ok(errors.some((text) => finding.test(text)), errors.join('\n'));
  });
}

test('packaging needs a folder that exists', () => {
  assert.match(buildPublicationBundle('').errors.join(), /dir must be provided/);
  assert.match(buildPublicationBundle(join(tmpdir(), 'no-such-process')).errors.join(), /does not exist/);
});

test('the packaging command refuses files about different processes, and writes nothing', () => {
  const { folder } = bundle();
  const report = join(folder, 'validation-report.yaml');
  writeFileSync(report, `process_id: another\n${readFileSync(report, 'utf8')}`);
  const script = new URL('../skills/okhp3-publication-handoff-packaging/scripts/build-publication-bundle.mjs', import.meta.url);
  const run = spawnSync(process.execPath, [fileURLToPath(script), '--dir', folder], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /BUNDLE-5: .*name different processes: loan, another/);
  assert.equal(existsSync(join(folder, 'MANIFEST.yaml')), false);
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
