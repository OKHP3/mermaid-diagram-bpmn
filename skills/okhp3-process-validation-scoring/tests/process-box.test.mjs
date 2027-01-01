import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recordVerdict, runValidationSuite } from '../scripts/run-validation-suite.mjs';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';
import { toYaml } from '../scripts/write-yaml-minimal.mjs';

const actors = [
  { role_id: 'member', role_name: 'Member', type: 'initiator' },
  { role_id: 'clerk', role_name: 'Clerk', type: 'performer' },
];
const steps = ['Request a book', 'Check the account', 'Record the loan'].map((description, i) =>
  ({ id: 'step-' + i, description, actor_role_id: i ? 'clerk' : 'member' }));
const pir = {
  pir_version: '0.1', process_id: 'loan', process_name: 'Book loan', process_owner: 'clerk',
  department: 'Lending', elicitation_method: 'interview', status: 'complete', actors, steps,
  trigger: { description: 'A member requests a book', event_type: 'message' },
  inputs: [{ id: 'card', name: 'Card', source: 'Member' }],
  outputs: [{ id: 'receipt', name: 'Loan receipt', consumer: 'Member' }],
  exceptions: [{ id: 'scanner', description: 'The scanner fails', handling: 'Record the loan on paper' }],
  business_rules: [{ id: 'rule', description: 'Require a card', source: 'policy' }],
  systems: [{ name: 'Catalog' }],
  controls: [{ id: 'check', description: 'Check the card', type: 'validation', activities_covered: steps.map(s => s.id) }],
};
const box = {
  trigger: pir.trigger.description, inputs: pir.inputs, outputs: pir.outputs,
  criteria: 'The member receives a receipt', resources: 'Catalog', responsibilities: 'The clerk records the loan',
  risks: 'Lost books',
};
const pns = {
  pns_version: '0.3.0', process_id: pir.process_id, process_name: pir.process_name, process_owner: pir.process_owner,
  department: pir.department, status: 'validated', version: '1.0', apqc_pcf_mapping: '4.1.1',
  activity_sequence: { activities: steps },
  roles_and_raci: {
    roles: actors,
    raci_matrix: steps.map(s => ({ activity_id: s.id, responsible: [s.actor_role_id], accountable: 'clerk' })),
  },
  business_rules: pir.business_rules, exception_paths: pir.exceptions, controls_and_compliance: pir.controls,
  decision_points: [], systems_and_integrations: [{ system_name: 'Catalog' }],
  kpis: [{ id: 'loans', formula: 'Count receipts', data_source: 'Catalog' }],
  babok_core_concepts: {
    change: 'Record each loan in the catalog', need: 'Keep the catalog accurate',
    solution: 'Link each loan to a member', stakeholders: 'Library members and clerks',
    value: 'Reduce disputes over loans', context: 'A library with one lending desk',
  },
  open_questions: [], revision_history: [], validation: { ready_for_publication: true, ready_for_bpmn_modeling: true },
};
const bpmn = `process-map
pool library "Library" {
  start s
  task a "Request a book"
  task b "Check the account"
  task c "Record the loan"
  end e
  s --> a
  a --> b
  b --> c
  c --> e
}`;

test('a high score cannot override a V1 process box failure or retain a stale verdict', () => {
  const run = process_box => runValidationSuite({ pir, pns: { ...pns, process_box }, bpmn });
  const complete = run(box);
  assert.deepEqual(complete.errors, []);
  assert.equal(complete.report.ready_for_publication, true);
  for (const process_box of [{}, { ...box, trigger: ' ' }, { ...box, resources: null }]) {
    const { valid, report } = run(process_box);
    assert.ok(report.composite_score >= 75);
    assert.equal(valid, false);
    assert.deepEqual(report.blocking_errors, ['V1']);
    assert.equal(report.ready_for_publication, false);
    assert.equal(report.artifact_scores.pns.ready_for_bpmn_modeling, false);
    const saved = parseYaml(recordVerdict(toYaml({ ...pns, process_box }), report));
    assert.equal(saved.status, 'modeled');
    assert.equal(saved.validation.ready_for_publication, false);
    assert.equal(saved.validation.ready_for_bpmn_modeling, false);
  }
});

test('an unresolved blocking question fails the publication gate until it is resolved with an answer', () => {
  const run = (extra) => {
    const record = { ...pns, process_box: box, open_questions: [{ id: 'q-1', question: 'Who lends on Sundays?', ...extra }] };
    return { record, ...runValidationSuite({ pir, pns: record, bpmn }) };
  };
  const open = run({ must_resolve_before_publish: true });
  assert.equal(open.valid, false);
  assert.deepEqual(open.errors, ['V1: Open question "q-1" must be resolved before publication: Who lends on Sundays?']);
  assert.ok(!open.warnings.some((text) => text.includes('Open question')));
  assert.ok(open.report.composite_score >= 75);
  assert.deepEqual(open.report.blocking_errors, ['V1']);
  assert.equal(open.report.ready_for_publication, false);
  assert.equal(open.report.artifact_scores.pns.ready_for_bpmn_modeling, true);
  const saved = parseYaml(recordVerdict(toYaml(open.record), open.report));
  assert.equal(saved.status, 'modeled');
  assert.equal(saved.validation.ready_for_publication, false);
  assert.equal(run({}).report.ready_for_publication, true);
  const closed = run({ must_resolve_before_publish: true, resolved: true });
  assert.equal(closed.report.ready_for_publication, false);
  assert.match(closed.errors.join(), /resolved without an answer/);
  assert.equal(run({ must_resolve_before_publish: true, resolved: true, answer: 'The library assistant' }).report.ready_for_publication, true);
});

test('a decision that could not be compared holds the publication gate until someone confirms it', () => {
  const decision = {
    id: 'gw-1', activity_id: steps[1].id, description: 'Is the card valid?',
    outcomes: [{ label: 'Yes', next_activity: steps[2].id }, { label: 'No', next_activity: 'end' }],
  };
  const record = { ...pns, process_box: box, decision_points: [decision] };
  const run = (comparedByHand) => runValidationSuite({ pir, pns: record, bpmn, comparedByHand });
  const open = run();
  assert.deepEqual(open.errors, []);
  assert.ok(open.report.composite_score >= 75);
  assert.deepEqual(open.report.decisions_to_compare, ['gw-1']);
  assert.equal(open.report.ready_for_publication, false);
  assert.ok(open.warnings.some((text) => text.startsWith('Not ready for publication until someone compares these decisions with the diagram: gw-1.')));
  const confirmed = run(['gw-1']);
  assert.deepEqual(confirmed.report.compared_by_hand, ['gw-1']);
  assert.deepEqual(confirmed.report.decisions_to_compare, []);
  assert.equal(confirmed.report.ready_for_publication, true);

  // One confirmation never covers two decisions, and a map in place of the list hides them all.
  const again = (decision_points) => runValidationSuite({ pir, pns: { ...record, decision_points }, bpmn, comparedByHand: ['gw-1', '(no id)'] }).report;
  for (const decisions of [[decision, { ...decision }], [{ ...decision, id: undefined }], { first: decision }]) {
    assert.equal(again(decisions).ready_for_publication, false);
    assert.deepEqual(again(decisions).compared_by_hand, []);
  }
});
