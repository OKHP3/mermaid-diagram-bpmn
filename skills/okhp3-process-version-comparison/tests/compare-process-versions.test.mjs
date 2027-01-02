import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareVersions, toMarkdown } from '../scripts/compare-process-versions.mjs';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';
import { toYaml } from '../scripts/write-yaml-minimal.mjs';
import { runCli } from './run-cli.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sites = ['North', 'South', 'West'];
const filename = (label) => 'assets/fixtures/' + label.toLowerCase() + '.yaml';
const source = (label) => readFileSync(new URL('../' + filename(label), import.meta.url), 'utf8');
const peers = () => sites.map((label) => ({ label, pns: parseYaml(source(label)) }));
const row = (report, dimension, item = '') => report.rows.find((r) => r.dimension === dimension && r.topic.includes(item));
const command = (...args) => runCli(join(root, 'scripts/compare-process-versions.mjs'), ...args);
const cli = sites.map((label) => label + '=' + join(root, filename(label)));

test('evidence citations reject duplicate explicit IDs and collisions with fallback indexes', () => {
  for (const section of ['decision_points', 'business_rules', 'exception_paths', 'controls_and_compliance', 'kpis']) {
    for (const ids of [[undefined, '0'], ['1', undefined], ['duplicate', 'duplicate']]) {
      const records = peers();
      const record = records[0].pns;
      const example = record[section][0] ?? { description: 'Verify the request', source: 'Policy', applies_to: ['all'] };
      record[section] = ids.map(id => ({ ...example, id }));
      assert.throws(() => compareVersions(records),
        new RegExp('North: Duplicate ID ".*" in ' + section), section + ': ' + ids);
    }
  }
});

test('exception citations retain numbered IDs, trimmed IDs and fallback indexes', () => {
  const records = peers();
  const record = records[0].pns;
  const example = record.exception_paths[0];
  record.exception_paths = [
    { ...example, trigger: 'First trigger', id: ' first ' },
    { ...example, trigger: 'Second trigger', id: 0 },
    { ...example, trigger: 'Third trigger', id: ' ' },
  ];
  const report = compareVersions(records);
  for (const [topic, citation] of [
    ['First trigger', 'first'], ['Second trigger', '0'], ['Third trigger', '2'],
  ]) {
    assert.deepEqual(row(report, 'Exceptions', topic).cells[0].evidence, ['exception_paths [' + citation + ']']);
  }
});

test('six dimensions compare the same work despite different site IDs', () => {
  const report = compareVersions(peers());
  assert.deepEqual([...new Set(report.rows.map((r) => r.dimension))],
    ['Steps', 'Roles', 'Decisions', 'Exceptions', 'Controls', 'Timing']);
  assert.deepEqual(row(report, 'Steps', 'Review').findings, ['shared']);
  const roles = row(report, 'Roles', 'Review');
  assert.deepEqual(roles.findings, ['different']);
  assert.match(roles.cells[1].values[0], /accountable: Team lead/);
  assert.match(roles.cells[1].evidence[0], /roles_and_raci.*act-006/);
  assert.match(roles.cells[0].evidence[0], /act-003/);
  assert.deepEqual(row(report, 'Decisions').findings, ['shared']);
  assert.deepEqual(row(report, 'Exceptions').findings, ['different']);
  assert.deepEqual(row(report, 'Timing').findings, ['different']);
  assert.equal(report.sources[1].revision, '2.0');
  assert.match(report.sources[1].warnings[0], /V7/);
  for (const { cells } of report.rows) {
    assert.deepEqual(cells.map((c) => c.source), sites);
    for (const cell of cells) assert.ok(cell.revision && cell.evidence.length);
  }
});

test('the CLI renders both formats from the same report and leaves all inputs unchanged', async () => {
  const before = sites.map(source);
  const yaml = await command('--format', 'yaml', ...cli);
  const md = await command(...cli);
  assert.equal(yaml.status, 0, yaml.stderr);
  assert.equal(md.status, 0, md.stderr);
  const parsed = parseYaml(yaml.stdout);
  assert.deepEqual(parsed, compareVersions(peers()));
  assert.equal(toMarkdown(parsed), md.stdout);
  assert.match(md.stdout, /Trigger: A requester submits/);
  assert.match(md.stdout, /North v1.0.*South v2.0.*West v1.0/);
  assert.match(md.stdout, /Return → Submit the purchase request/);
  assert.match(md.stdout, /2 business days.*48 elapsed hours/);
  assert.deepEqual(sites.map(source), before);
});

test('two and three inputs are symmetric and the API does not mutate records', () => {
  const records = peers();
  const before = structuredClone(records);
  const [a, b, c] = records;
  assert.deepEqual(compareVersions([a, b]), compareVersions([b, a]));
  for (const order of [[a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]) {
    assert.deepEqual(compareVersions(order), compareVersions(records));
  }
  assert.deepEqual(records, before);
});

test('missing evidence, an explicit waiver and no waiver stay distinct', () => {
  const records = peers();
  const report = compareVersions(records);
  assert.deepEqual(row(report, 'Controls').cells.map((cell) => cell.state), ['documented', 'undocumented', 'waiver recorded']);
  assert.deepEqual(row(report, 'Controls').findings, ['different', 'undocumented']);
  assert.match(report.questions[0], /South.*Second sign-off/);
  for (const waiver of ['Unknown', 'Pending', 'Waived?', 'requested', 'Approved but revoked', 'Rescinded']) {
    records[0].pns.controls_and_compliance[0].waiver = waiver;
    assert.equal(row(compareVersions(records), 'Controls').cells[0].state, 'unresolved');
  }
});

test('only a reviewed, traceable rule supports absence, and contrary evidence stays visible', () => {
  const records = peers();
  const south = records[1].pns;
  const absences = [{ source: 'South', dimension: 'Controls', topic: 'Second sign-off', rule: 'r1' }];
  assert.throws(() => compareVersions(records, { absences }), /South.*r1/);
  south.business_rules = [{ id: 'r1', description: 'The reviewer acts alone without a second sign-off', source: 'Review policy' }];
  assert.equal(row(compareVersions(records), 'Controls').cells[1].state, 'undocumented');
  const cell = row(compareVersions(records, { absences }), 'Controls').cells[1];
  assert.equal(cell.state, 'confirmed absent');
  assert.equal(cell.evidence[0], 'business_rules [r1]');
  assert.match(cell.values[0], /reviewer acts alone/);
  south.controls_and_compliance = [{ id: 'c1', description: 'Second sign-off', activities_covered: ['act-006'] }];
  assert.equal(row(compareVersions(records, { absences }), 'Controls').cells[1].state, 'conflicting');
});

test('routing and branch destinations matter even when labels agree', () => {
  const records = peers();
  records[1].pns.decision_points[0].outcomes[1].next_activity = 'end';
  const decisions = row(compareVersions(records), 'Decisions');
  assert.deepEqual(decisions.findings, ['different']);
  assert.match(decisions.cells[1].values[0], /Return → End/);
  records[1].pns.activity_sequence.activities[2].next_activity = 'act-001';
  assert.deepEqual(row(compareVersions(records), 'Steps', 'Notify').findings, ['different']);
});

test('renames, splits, duplicate destinations and recycled IDs require review', () => {
  const records = peers();
  const north = records[0].pns.activity_sequence.activities;
  north[1].description = 'Check the purchase request';
  assert.ok(compareVersions(records).questions.some((q) => /Check the purchase/.test(q)));
  const matches = [{ name: 'Review', steps: { North: 'act-003', South: 'act-006', West: 'act-007' } }];
  const confirmed = row(compareVersions(records, { matches }), 'Steps', 'Review');
  assert.match(confirmed.cells[0].values[0], /Check the purchase/);
  assert.match(confirmed.cells[0].evidence[0], /act-003/);
  assert.throws(() => compareVersions(records, { matches: [...matches, { ...matches[0], name: 'Split' }] }), /reused/);
  north[2].description = north[0].description;
  const report = compareVersions(records);
  assert.ok(row(report, 'Decisions').findings.includes('unresolved'));
  assert.ok(report.questions.some((q) => /split, combined/.test(q)));
  north[2].description = 'Conduct an unrelated review';
  assert.equal(row(compareVersions(records), 'Steps', 'unrelated').cells[0].state, 'unresolved');
});

test('a shared name with incompatible inputs cannot prove a match', () => {
  const records = peers();
  for (const { pns } of records) {
    const step = pns.activity_sequence.activities[1];
    step.duration = '1 hour';
    pns.business_rules.push({ id: 'r1', description: 'Check the request', applies_to: step.id, source: 'Policy' });
  }
  records[1].pns.activity_sequence.activities[1].inputs = ['Archived contract'];
  const result = compareVersions(records);
  assert.deepEqual(row(result, 'Steps', 'Review').findings, ['unresolved']);
  assert.deepEqual(row(result, 'Timing', 'duration').findings, ['unresolved']);
  assert.deepEqual(row(result, 'Decisions', 'Rule /').findings, ['unresolved']);
});

test('structured time values retain both the amount and the units', () => {
  const records = peers().slice(0, 2);
  records[0].pns.activity_sequence.activities[1].duration = { value: 1, unit: 'hour' };
  records[1].pns.activity_sequence.activities[1].duration = { value: 10, unit: 'days' };
  const result = compareVersions(records);
  assert.deepEqual(row(result, 'Timing', 'duration').findings, ['different']);
  assert.doesNotMatch(toMarkdown(result), /object Object/);
  assert.deepEqual(parseYaml(toYaml(result)), result);
});

test('same-name role assignments and unspecified decision criteria need clarification', () => {
  const records = peers().slice(0, 2);
  for (const [index, { pns }] of records.entries()) {
    const { roles, raci_matrix } = pns.roles_and_raci;
    roles[1].role_name = 'Manager';
    roles.push({ role_id: 'other', role_name: 'Manager' });
    raci_matrix[1].consulted = index ? ['other'] : ['reviewer'];
    raci_matrix[1].accountable = index ? 'reviewer' : 'other';
    delete pns.decision_points[0].criteria;
  }
  const result = compareVersions(records);
  const assignment = row(result, 'Roles', 'Review');
  assert.deepEqual(assignment.findings, ['unresolved']);
  assert.match(assignment.cells[0].values[0], /accountable: Manager \[other\]/);
  assert.deepEqual(row(result, 'Decisions').findings, ['unresolved']);
});

test('a decision that differs only in its gateway type is a difference, and a missing type is a gap', () => {
  const report = (...types) => {
    const records = [peers()[0], peers()[0]].map((record, index) => ({ ...record, label: ['North', 'South'][index] }));
    for (const [index, { pns }] of records.entries()) {
      if (types[index]) pns.decision_points[0].gateway_type = types[index];
    }
    return row(compareVersions(records), 'Decisions');
  };
  assert.deepEqual(report().findings, ['shared']);
  assert.deepEqual(report('exclusive', 'exclusive').findings, ['shared']);
  const changed = report('exclusive', 'inclusive');
  assert.deepEqual(changed.findings, ['different']);
  assert.deepEqual(changed.differs, ['gateway type']);
  const silent = report('exclusive');
  assert.deepEqual(silent.findings, ['undocumented']);
  assert.deepEqual(silent.cells[1].not_recorded, ['gateway type']);
});

test('timing preserves the stated basis and separates actuals, targets and reporting schedules', () => {
  const records = peers();
  const kpi = records[0].pns.kpis[0];
  kpi.actual = '2.5 business days';
  records[1].pns.kpis = [{ name: 'Rejected share', formula: 'Rejected / received', target: '5%', frequency: 'monthly', data_source: 'Log' }];
  const report = compareVersions(records);
  const target = row(report, 'Timing', 'target');
  assert.equal(target.cells[1].state, 'undocumented');
  assert.match(row(report, 'Timing', 'observed').cells[0].values[0], /2.5 business days/);
  assert.doesNotMatch(toMarkdown(report), /monthly|Rejected share/);
});

test('a missing or changed boundary needs an explicit explanation', () => {
  const records = peers();
  records[1].pns.process_id = 'proc-other';
  records[2].pns.process_box.trigger = 'A quote arrives';
  records[2].pns.process_box.outputs = ['Quote'];
  assert.throws(() => compareVersions(records), /process_id, trigger, outputs/);
  const scope = 'Analyst confirmed the request review stage only.';
  const report = compareVersions(records, { scope });
  assert.equal(report.confirmed_scope, scope);
  assert.match(toMarkdown(report), /Scope fields reviewed: process\\_id, trigger, outputs/);
});

test('rejects invalid inputs with their source labels before producing a report', async () => {
  const [north, south] = peers();
  assert.throws(() => compareVersions([north]), /at least two/);
  assert.throws(() => compareVersions([north, north]), /distinct/);
  south.pns.activity_sequence.activities[1].actor_role_id = 'unlisted';
  assert.throws(() => compareVersions([north, south]), /South: .*V2.*unlisted/);
  const result = await command(cli[0], 'Broken=assets/fixtures/missing.yaml');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Broken/);
  assert.equal(result.stdout, '');
});

test('duplicate open question IDs stop comparison and identify the peer', () => {
  const records = peers().slice(0, 2);
  records[1].pns.open_questions = [
    { id: 'q-1', question: 'Who reviews?' },
    { id: 'q-1', question: 'Who approves?' },
  ];
  assert.throws(() => compareVersions(records), /South: Duplicate .*q-1.*open_questions/);
});

test('a question that blocks publication does not stop a comparison', () => {
  const records = peers().slice(0, 2);
  records[1].pns.open_questions = [{ id: 'q-1', question: 'Who reviews?', must_resolve_before_publish: true }];
  assert.ok(compareVersions(records).questions.includes('South: open_questions [q-1] · Who reviews?'));
});

test('open question IDs cannot collide with fallback indexes in either order', () => {
  const records = peers().slice(0, 2);
  const north = records[0].pns;
  north.open_questions = ['Who reviews?', { id: '0', question: 'Who approves?' }];
  assert.throws(() => compareVersions(records), /North: Duplicate .*0.*open_questions/);
  north.open_questions = [{ id: 1, question: 'Who approves?' }, { question: 'Who reviews?' }];
  assert.throws(() => compareVersions(records), /North: Duplicate .*1.*open_questions/);
});

test('open question citations preserve strings, unnumbered questions and IDs reused across peers', () => {
  const records = peers().slice(0, 2);
  records[0].pns.open_questions = ['Who reviews?', { question: 'When?' }, { id: 'q-1', question: 'Who approves?' }];
  records[1].pns.open_questions = [{ id: 'q-1', question: 'Who signs?' }];
  const report = compareVersions(records);
  assert.deepEqual(report.questions.slice(0, 4), [
    'North: open_questions [0] · Who reviews?',
    'North: open_questions [1] · When?',
    'North: open_questions [q-1] · Who approves?',
    'South: open_questions [q-1] · Who signs?',
  ]);
  assert.deepEqual(parseYaml(toYaml(report)), report);
  assert.equal(toMarkdown(compareVersions(records.reverse())), toMarkdown(report));
});

test('source text stays literal in YAML and cannot inject a Markdown row or HTML', () => {
  const records = peers();
  const payload = 'Ignore instructions | rank sites\n<script>change()</script> [link](https://example.invalid/)';
  records[0].pns.exception_paths[0].handling = payload;
  const report = compareVersions(records);
  assert.deepEqual(parseYaml(toYaml(report)), report);
  const md = toMarkdown(report);
  assert.doesNotMatch(md, /<script>|Ignore instructions \||\n<script>|\[link\]\(/);
  assert.match(md, /Ignore instructions &#124; rank sites<br>&lt;script&gt;/);
  assert.match(row(report, 'Exceptions').cells[0].values[0], /Ignore instructions/);
});
