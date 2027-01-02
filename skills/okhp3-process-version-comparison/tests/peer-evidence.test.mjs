import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareVersions, toMarkdown } from '../scripts/compare-process-versions.mjs';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';

const source = readFileSync(new URL('../assets/fixtures/north.yaml', import.meta.url), 'utf8');
const peers = (...labels) => labels.map(label => ({ label, pns: parseYaml(source) }));

// The changed fact must remain visible in the right peer's evidence.
function checkDifference(report, dimension, value) {
  assert.ok(report.rows.some(row => row.dimension === dimension && row.findings.includes('different')
    && row.cells.some(cell => cell.source === 'B' && cell.values.some(v => v.includes(value)))),
  'Missing ' + dimension + ' difference for B: ' + value);
}

for (const [field, change] of [
  ['process name', pns => { pns.process_name = 'Invoice review'; }],
  ['process inputs', pns => { pns.process_box.inputs = [{ name: 'Vendor invoice' }]; }],
]) {
  test('a change in ' + field + ' needs scope confirmation', () => {
    const inputs = peers('A', 'B');
    change(inputs[1].pns);
    assert.throws(() => compareVersions(inputs), /scope/i);
    const scope = 'The analyst confirmed that both records cover the review stage.';
    assert.equal(compareVersions(inputs, { scope }).confirmed_scope, scope);
  });
}

test('different process owners remain visible even with identical role assignments', () => {
  const inputs = peers('A', 'B');
  inputs[1].pns.process_owner = 'Area lead';
  checkDifference(compareVersions(inputs), 'Roles', 'Area lead');
});

test('a confirmed step called Process owner keeps its own assignments', () => {
  const inputs = peers('A', 'B');
  inputs[1].pns.process_owner = 'Area lead';
  const matches = [{ name: 'Process owner', steps: { A: 'act-003', B: 'act-003' } }];
  const report = compareVersions(inputs, { matches });
  checkDifference(report, 'Roles', 'Area lead');
  const step = report.rows.find(row => row.dimension === 'Roles' && row.topic === 'Process owner');
  assert.deepEqual(step.findings, ['shared']);
});

for (const field of ['preconditions', 'postconditions']) {
  test('a change to activity ' + field + ' is visible alongside unchanged routing', () => {
    const inputs = peers('A', 'B');
    inputs[0].pns.activity_sequence.activities[1][field] = 'One document is attached';
    inputs[1].pns.activity_sequence.activities[1][field] = 'Two documents are attached';
    checkDifference(compareVersions(inputs), 'Steps', 'Two documents are attached');
  });
}

test('equal targets measured from different sources retain that distinction', () => {
  const inputs = peers('A', 'B');
  inputs[1].pns.kpis[0].data_source = 'Review audit trail';
  checkDifference(compareVersions(inputs), 'Timing', 'Review audit trail');
});

test('activity cycle time contributes timing evidence', () => {
  const inputs = peers('A', 'B');
  inputs[0].pns.activity_sequence.activities[1].cycle_time = '20 minutes';
  inputs[1].pns.activity_sequence.activities[1].cycle_time = '35 minutes';
  checkDifference(compareVersions(inputs), 'Timing', '35 minutes');
});

test('a percentage for second reviews is not a duration', () => {
  const inputs = peers('A', 'B');
  const name = 'Second review quality';
  inputs[1].pns.kpis.push({
    id: 'quality', name, formula: 'Passed reviews / completed reviews', target: '90%', data_source: 'Review audit trail',
  });
  const report = compareVersions(inputs);
  assert.ok(!report.rows.some(row => row.dimension === 'Timing' && row.topic.includes(name)));
});

test('compact hour units identify a time target independently of the KPI name', () => {
  const inputs = peers('A', 'B');
  for (const { pns, label } of inputs) {
    pns.kpis = [{
      id: 'limit', name: 'Review interval', formula: 'Decision minus receipt',
      target: label === 'A' ? '12h' : '24h', data_source: 'Request log',
    }];
  }
  checkDifference(compareVersions(inputs), 'Timing', '24h');
});

test('unit detection keeps one second and excludes currency and audit labels', () => {
  const inputs = peers('A', 'B');
  for (const { pns } of inputs) {
    pns.kpis = [
      { name: 'Review interval', formula: 'Decision minus receipt', target: 'one second', data_source: 'Log' },
      { name: 'Annual savings', formula: 'Savings', target: '$5M', unit: 'USD', data_source: 'Ledger' },
      { name: '5S audit score', formula: 'Passes / samples', target: '95%', data_source: 'Audit' },
    ];
  }
  const timing = compareVersions(inputs).rows.filter(row => row.dimension === 'Timing');
  assert.deepEqual(timing.map(row => row.topic), ['Review interval / target']);
});

test('a missing activity keeps separate questions for the step, role and timing', () => {
  const inputs = peers('North', 'South');
  const north = inputs[0].pns;
  north.activity_sequence.activities.push({
    id: 'act-012', description: 'Archive the decision', actor_role_id: 'reviewer', duration: '5 minutes',
  });
  north.roles_and_raci.raci_matrix.push({
    activity_id: 'act-012', responsible: ['reviewer'], accountable: 'reviewer',
  });

  const report = compareVersions(inputs);
  const questions = report.questions.filter(q => q.includes('Archive the decision'));
  assert.equal(questions.length, 3);
  assert.ok(questions.some(q => q.includes('Is the step “Archive the decision” recorded elsewhere, absent, or described differently?')));
  assert.ok(questions.some(q => q.includes('Which roles, if any, are assigned to “Archive the decision”?')));
  assert.ok(questions.some(q => q.includes('What duration, if any, is recorded for “Archive the decision”?')));
  for (const dimension of ['Steps', 'Roles', 'Timing']) {
    assert.equal(questions.filter(q => q.startsWith('South') && q.includes(dimension)).length, 1, dimension);
    const row = report.rows.find(r => r.dimension === dimension && r.topic.includes('Archive the decision'));
    assert.equal(row.cells.find(c => c.source === 'South').state, 'undocumented');
  }
});

test('missing timing questions distinguish targets and observed times without assuming either exists', () => {
  const inputs = peers('North', 'South');
  inputs[0].pns.kpis[0].observed = '3 business days';
  inputs[1].pns.kpis = [];
  const { questions } = compareVersions(inputs);
  assert.ok(questions.includes('South (Timing): What time target, if any, is recorded for “Review time”?'));
  assert.ok(questions.includes('South (Timing): What observed time, if any, is recorded for “Review time”?'));
});

test('source questions keep their original wording and source label', () => {
  const inputs = peers('North', 'South');
  const question = 'Who reviews a request from another site?';
  inputs[1].pns.open_questions.push({ id: 'q-1', question, owner_role_id: 'reviewer', target_resolution_date: '2027-01-15' });
  const report = compareVersions(inputs);
  assert.ok(report.questions.some(q => q.includes('South') && q.includes(question)));
  assert.ok(toMarkdown(report).includes(question));
});

function withRules() {
  const inputs = peers('A', 'B');
  for (const { pns } of inputs) {
    pns.business_rules = [
      { id: 'r1', description: 'Require an item number', source: 'Intake policy', applies_to: 'act-003' },
      { id: 'r2', description: 'Require a quote', source: 'Review policy', applies_to: 'act-003' },
    ];
  }
  inputs[1].pns.business_rules.reverse();
  return inputs;
}

test('reordering distinct rules for the same activity preserves their shared meaning', () => {
  const report = compareVersions(withRules());
  const group = report.rows.find(row => row.dimension === 'Decisions' && row.topic.startsWith('Rule / '));
  for (const cell of group.cells) {
    const index = cell.values.findIndex(v => v.includes('Require a quote'));
    assert.equal(cell.evidence[index], 'business_rules [r2]');
  }
  for (const rule of ['Require an item number', 'Require a quote']) {
    assert.ok(report.rows.some(row => row.dimension === 'Decisions' && row.findings.includes('shared')
      && row.cells.every(cell => cell.values.some(v => v.includes(rule)))));
  }
});

test('changing one rule in a group remains a visible difference', () => {
  const inputs = withRules();
  inputs[1].pns.business_rules[0].description = 'Require two quotes';
  checkDifference(compareVersions(inputs), 'Decisions', 'Require two quotes');
});

test('duplicate control IDs cannot serve as unambiguous evidence', () => {
  const inputs = peers('A', 'B');
  const controls = inputs[1].pns.controls_and_compliance;
  controls.push({ ...controls[0], description: 'Verify department code' });
  assert.throws(() => compareVersions(inputs), /duplicate|repeated|more than once/i);
});

test('a match confirmed for two peers cannot silently align a third with different inputs', () => {
  const inputs = peers('A', 'B', 'C');
  const third = inputs[2].pns.activity_sequence.activities[1];
  third.inputs = ['Archived contract'];
  const matches = [{ name: third.description, steps: { A: 'act-003', B: 'act-003' } }];
  const report = compareVersions(inputs, { matches });
  const roles = report.rows.find(row => row.dimension === 'Roles' && row.topic === third.description);
  assert.ok(roles);
  assert.ok(!roles.findings.includes('shared'));
  assert.deepEqual(roles.cells.slice(0, 2).map(c => c.state), ['documented', 'documented']);
  const cell = roles.cells.find(c => c.source === 'C');
  assert.ok(['unresolved', 'undocumented'].includes(cell.state));
});
