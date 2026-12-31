import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareVersions, toMarkdown } from '../scripts/compare-process-versions.mjs';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';
import { toYaml } from '../scripts/write-yaml-minimal.mjs';

const source = readFileSync(new URL('../assets/fixtures/north.yaml', import.meta.url), 'utf8');
const scope = 'Both records cover one request, from submission to notice.';

// Two people who never saw each other's record: other words, other roles, and
// step IDs that both start at act-001 because every new record does.
function authors() {
  const [one, two] = [parseYaml(source), parseYaml(source)];
  const renumber = (pns, ids) => {
    const map = new Map(pns.activity_sequence.activities.map((a, i) => [a.id, ids[i]]));
    for (const a of pns.activity_sequence.activities) a.id = map.get(a.id);
    for (const r of pns.roles_and_raci.raci_matrix) r.activity_id = map.get(r.activity_id);
    for (const d of pns.decision_points) {
      d.activity_id = map.get(d.activity_id);
      for (const o of d.outcomes) o.next_activity = map.get(o.next_activity);
    }
    for (const c of pns.controls_and_compliance) c.activities_covered = c.activities_covered.map((id) => map.get(id));
  };
  renumber(one, ['act-001', 'act-002', 'act-003']);
  renumber(two, ['act-001', 'act-002', 'act-003']);
  const steps = two.activity_sequence.activities;
  steps[0].description = 'Send in the purchase form';
  steps[1].description = 'Check the form against the budget';
  steps[2].description = 'Tell the buyer the result';
  two.roles_and_raci.roles[0].role_name = 'Buyer';
  two.process_box.trigger = 'A buyer sends in a form';
  two.controls_and_compliance[0].description = 'A second person signs';
  two.exception_paths[0].trigger = 'No quote attached';
  return [{ label: 'One', pns: one }, { label: 'Two', pns: two }];
}
const row = (report, dimension, topic) => report.rows.find((r) => r.dimension === dimension && r.topic === topic);

test('IDs from separate records do not turn every step into a suspected rename', () => {
  const report = compareVersions(authors(), { scope });
  const steps = report.rows.filter((r) => r.dimension === 'Steps');
  assert.equal(steps.length, 6);
  for (const { findings } of steps) assert.deepEqual(findings, ['undocumented']);
  assert.ok(!report.questions.some((q) => q.includes('renamed, split')));
});

test('a step worded alike in both records aligns although its ID names another step in the peer', () => {
  const records = authors();
  const [first, , third] = records[1].pns.activity_sequence.activities;
  first.description = 'Notify the requester';
  third.description = 'File the finished form';
  assert.equal(row(compareVersions(records, { scope }), 'Steps', 'Notify the requester').cells[1].state, 'documented');
});

test('a reused ID still needs review where two records share a numbering', () => {
  const peer = parseYaml(source);
  peer.activity_sequence.activities[2].description = 'Archive the request';
  const report = compareVersions([{ label: 'v1', pns: parseYaml(source) }, { label: 'v2', pns: peer }]);
  assert.equal(row(report, 'Steps', 'Archive the request').cells[1].state, 'unresolved');
});

test('a revision that rewords most of its steps still has them checked for renames', () => {
  const peer = parseYaml(source);
  for (const [i, step] of peer.activity_sequence.activities.entries()) if (i) step.description = `Newly worded step ${i}`;
  const report = compareVersions([{ label: 'v1', pns: parseYaml(source) }, { label: 'v2', pns: peer }]);
  for (const i of [1, 2]) assert.equal(row(report, 'Steps', `Newly worded step ${i}`).cells[1].state, 'unresolved');
});

test('pairs with equal IDs do not make the other IDs of separate records a clue', () => {
  const matches = [1, 2].map((n) => ({ name: `Step ${n}`, steps: { One: `act-00${n}`, Two: `act-00${n}` } }));
  const report = compareVersions(authors(), { scope, matches });
  assert.deepEqual(row(report, 'Steps', 'Tell the buyer the result').findings, ['undocumented']);
});

test('a step that names its inputs in one record only is the same step with a gap', () => {
  const peer = parseYaml(source);
  delete peer.activity_sequence.activities[1].inputs;
  const report = compareVersions([{ label: 'v1', pns: parseYaml(source) }, { label: 'v2', pns: peer }]);
  const step = row(report, 'Steps', 'Review the purchase request');
  assert.deepEqual([step.findings, step.cells[1].not_recorded], [['undocumented'], ['inputs']]);
  assert.ok(!report.questions.some((q) => q.includes('renamed, split')));
});

test('a marked gap in an exception, rule, control or measure is asked about, in one record or both', () => {
  const change = (pns) => {
    pns.roles_and_raci.roles.push({ role_id: 'nobody', role_name: 'Not recorded', external: true });
    pns.exception_paths[0].owner_role_id = 'nobody';
    pns.business_rules[0].source = 'Not recorded';
    pns.controls_and_compliance[0].type = 'TBD';
    pns.kpis[0].formula = 'Unknown';
    return pns;
  };
  const base = () => {
    const pns = parseYaml(source);
    pns.business_rules = [{ id: 'rule-001', description: 'Two quotes above the limit', source: 'Policy 7', applies_to: 'act-003' }];
    return pns;
  };
  for (const first of [base(), change(base())]) {
    const report = compareVersions([{ label: 'v1', pns: first }, { label: 'v2', pns: change(base()) }]);
    for (const [dimension, topic, part] of [['Exceptions', 'Quote missing', 'owner'], ['Decisions', 'Rule / Review the purchase request', 'cited source'],
      ['Controls', 'Second sign-off', 'type'], ['Timing', 'Review time / target', 'formula']]) {
      const { findings, cells } = row(report, dimension, topic);
      assert.deepEqual([findings, cells[1].not_recorded], [['undocumented'], [part]], topic);
    }
  }
});

test('a gap that both records mark is an open question, never a shared fact', () => {
  const records = authors();
  for (const { pns } of records) {
    pns.process_owner = 'Not recorded';
    pns.roles_and_raci.roles.push({ role_id: 'unknown', role_name: 'Not recorded' });
    for (const entry of pns.roles_and_raci.raci_matrix) entry.accountable = 'unknown';
  }
  const report = compareVersions(records, { scope, matches: [
    { name: 'Review', steps: { One: 'act-002', Two: 'act-002' } },
  ] });
  assert.deepEqual(row(report, 'Roles', 'Process owner').findings, ['undocumented']);
  const review = row(report, 'Roles', 'Review');
  assert.deepEqual(review.findings, ['undocumented']);
  assert.deepEqual(review.agrees, ['actor', 'responsible']);
  // The time target is shared. The review step, its roles and its decision agree in part.
  assert.match(toMarkdown(report), /Shared rows: 1\. Rows that agree in part: 3\./);
  for (const cell of review.cells) assert.deepEqual(cell.not_recorded, ['accountable']);
  for (const label of ['One', 'Two']) {
    const asked = report.questions.filter((q) => q.startsWith(`${label} (Roles)`) && q.includes('who is accountable'));
    assert.equal(asked.length, 1, 'one question for the gap, not one for each step');
    assert.match(asked[0], /Review/);
  }
});

test('a marked gap in one record is not a difference from the other', () => {
  const records = authors();
  const { pns } = records[1];
  pns.roles_and_raci.roles.push({ role_id: 'unknown', role_name: 'Not recorded' });
  pns.roles_and_raci.raci_matrix[1].accountable = 'unknown';
  const report = compareVersions(records, { scope, matches: [{ name: 'Review', steps: { One: 'act-002', Two: 'act-002' } }] });
  assert.deepEqual(row(report, 'Roles', 'Review').findings, ['undocumented']);
  assert.deepEqual(row(report, 'Roles', 'Review').cells.map((c) => c.not_recorded), [undefined, ['accountable']]);
});

test('silence on one part of a matched step is not reported as a difference', () => {
  const records = authors();
  records[0].pns.activity_sequence.activities[1].outputs = ['Decision'];
  const report = compareVersions(records, { scope, matches: [{ name: 'Review', steps: { One: 'act-002', Two: 'act-002' } }] });
  const review = row(report, 'Steps', 'Review');
  assert.deepEqual(review.findings, ['different', 'undocumented']);
  assert.ok(review.differs.includes('wording') && !review.differs.includes('outputs'));
  assert.deepEqual(review.cells[1].not_recorded, ['outputs']);
  assert.ok(report.questions.includes('Two (Steps): Is anything recorded about outputs for “Review”?'));
});

test('a row names the parts that differ, so an extra step shows as a change of route only', () => {
  const two = parseYaml(source);
  two.activity_sequence.activities.splice(2, 0, { id: 'act-008', description: 'Log the decision', actor_role_id: 'reviewer' });
  two.roles_and_raci.raci_matrix.push({ activity_id: 'act-008', responsible: ['reviewer'], accountable: 'reviewer' });
  two.activity_sequence.activities[0].next_activity = 'act-008';
  const report = compareVersions([{ label: 'v1', pns: parseYaml(source) }, { label: 'v2', pns: two }]);
  const submit = row(report, 'Steps', 'Submit the purchase request');
  assert.deepEqual(submit.differs, ['next step']);
  assert.match(toMarkdown(report), /same \(position, wording\), different \(next step\)/);
});

test('a system used at a step is part of the comparison', () => {
  const records = [1, 2].map((n) => ({ label: `v${n}`, pns: parseYaml(source) }));
  records.forEach(({ pns }, i) => { pns.activity_sequence.activities[1].systems = [i ? 'Spreadsheet' : 'Request portal']; });
  assert.deepEqual(row(compareVersions(records), 'Steps', 'Review the purchase request').differs, ['systems']);
});

test('a different trigger, resource or risk gets a row, and equal ones get none', () => {
  const records = authors();
  records[1].pns.process_box.resources = 'A shared spreadsheet';
  records[1].pns.process_box.risks = 'Not recorded';
  const report = compareVersions(records, { scope });
  const process = report.rows.filter((r) => r.dimension === 'Process');
  assert.deepEqual(process.map((r) => [r.topic, ...r.findings]),
    [['Resources', 'different'], ['Risks', 'undocumented'], ['Trigger', 'different']]);
  assert.deepEqual(row(report, 'Process', 'Trigger').cells[1].evidence, ['process_box.trigger']);
  const same = [1, 2].map((n) => ({ label: `v${n}`, pns: parseYaml(source) }));
  assert.ok(!compareVersions(same).rows.some((r) => r.dimension === 'Process'));
});

test('roles, controls, exceptions, decisions and measures can be confirmed as one item', () => {
  const records = authors();
  const ids = (key, field = 'id') => Object.fromEntries(records.map(({ label, pns }) => [label, pns[key][0][field]]));
  const matches = [
    { name: 'Submit', steps: { One: 'act-001', Two: 'act-001' } },
    { name: 'Review', steps: { One: 'act-002', Two: 'act-002' } },
    { name: 'Notify', steps: { One: 'act-003', Two: 'act-003' } },
    { name: 'Person who asks', roles: { One: 'author', Two: 'author' } },
    { name: 'Second signature', controls: ids('controls_and_compliance') },
    { name: 'Quote is missing', exceptions: ids('exception_paths') },
    { name: 'Approval', decisions: ids('decision_points') },
    { name: 'Time to decide', measures: ids('kpis') },
  ];
  const report = compareVersions(records, { scope, matches });
  assert.deepEqual(row(report, 'Roles', 'Submit').findings, ['shared']);
  assert.deepEqual(row(report, 'Controls', 'Second signature').differs, ['wording']);
  assert.deepEqual(row(report, 'Exceptions', 'Quote is missing').differs, ['trigger']);
  assert.deepEqual(row(report, 'Decisions', 'Approval').findings, ['shared']);
  assert.deepEqual(row(report, 'Timing', 'Time to decide / target').findings, ['shared']);
  assert.ok(!report.rows.some((r) => r.cells.some((c) => c.state === 'undocumented')));
  const md = toMarkdown(report);
  assert.match(md, /Role \*\*Person who asks\*\*: One \\\[author\\\] Requester; Two \\\[author\\\] Buyer/);
  assert.deepEqual(parseYaml(toYaml(report)), report);
});

test('a match for other items follows the same rules as a match for steps', () => {
  const records = authors();
  const roles = { One: 'author', Two: 'author' };
  const compare = (matches) => () => compareVersions(records, { scope, matches });
  assert.throws(compare([{ name: 'A', roles }, { name: 'B', roles }]), /Unknown or reused role in match: One \/ author/);
  assert.throws(compare([{ name: 'A', roles: { One: 'author', Two: 'nobody' } }]), /Two \/ nobody/);
  assert.throws(compare([{ name: 'A', roles: { One: 'author', Three: 'author' } }]), /Unknown source.*Three/);
  assert.throws(compare([{ name: 'A', role: roles }]), /one of these: steps, roles/);
  assert.throws(compare([{ name: 'A', roles, steps: { One: 'act-001', Two: 'act-001' } }]), /one of these: steps, roles/);
  const third = { label: 'Three', pns: parseYaml(source) };
  third.pns.controls_and_compliance[0].description = 'Signature';
  const report = compareVersions([...records, third], { scope, matches: [
    { name: 'Signature', controls: { One: 'ctrl-003', Two: 'ctrl-003' } },
  ] });
  assert.deepEqual(row(report, 'Controls', 'Signature').cells.map((c) => c.state), ['documented', 'unresolved', 'documented']);
});

test('an empty entry in a review file is refused with the format, not a crash', () => {
  assert.throws(() => compareVersions(authors(), { scope, matches: [null] }), /Give each match a name and one of these/);
});

test('one outcome with no known destination leaves the other steps comparable', () => {
  const records = authors();
  const [, { pns }] = records;
  delete pns.decision_points[0].outcomes[1].next_activity;
  pns.decision_points[0].outcomes[1].next_step = 'Not recorded';
  const report = compareVersions(records, { scope });
  assert.equal(row(report, 'Steps', 'Send in the purchase form').cells[1].state, 'documented');
  const decision = report.rows.find((r) => r.dimension === 'Decisions' && r.cells[1].values[0]);
  assert.equal(decision.cells[1].state, 'unresolved');
  assert.match(decision.cells[1].values[0], /Return → Not recorded/);
});

test('an exception with no owner asks who handles it and is not a contradiction', () => {
  const records = [1, 2].map((n) => ({ label: `v${n}`, pns: parseYaml(source) }));
  delete records[1].pns.exception_paths[0].owner_role_id;
  const report = compareVersions(records);
  assert.deepEqual(row(report, 'Exceptions', 'Quote missing').findings, ['undocumented']);
  assert.ok(report.questions.includes('v2 (Exceptions): Is anything recorded about who handles it for “Quote missing”?'));
});

test('the report names what it did not compare', () => {
  const records = authors();
  records[0].pns.systems_and_integrations = [{ system_name: 'Portal' }];
  records[0].pns.kpis.push({ id: 'kpi-9', name: 'Share returned', formula: 'Returned / received', target: '5%', data_source: 'Log' });
  records[0].pns.activity_sequence.activities[2].part_of = 'act-002';
  const report = compareVersions(records, { scope });
  assert.deepEqual(report.sources[0].not_compared, ['systems_and_integrations',
    'activity_sequence.activities.part_of [act-003]', 'kpis without a time measure [kpi-9]']);
  assert.deepEqual(report.sources[1].not_compared, []);
  assert.match(toMarkdown(report), /Recorded but not compared: systems/);
});

test('a stop on the boundary says how to confirm it', () => {
  assert.throws(() => compareVersions(authors()), /Check trigger\..*--scope/);
});
