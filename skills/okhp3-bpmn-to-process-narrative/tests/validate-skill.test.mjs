/**
 * validate-skill.test.mjs — okhp3-bpmn-to-process-narrative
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
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-bpmn-to-process-narrative');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('BPMN')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'package.json',
  'README.md',
  'license',
  'references/reversal-mapping.md',
  'scripts/reverse-bpmn-beta.mjs',
  'assets/fixtures/reversed-pns-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('SKILL.md documents the vision/OCR scope boundary', () => {
  const content = read('SKILL.md');
  assert.ok(content.toLowerCase().includes('vision'));
  assert.ok(content.toLowerCase().includes('ocr'));
  assert.ok(content.includes('process-map DSL TEXT/grammar') || content.includes('process-map` DSL TEXT/grammar') || content.toLowerCase().includes('does not do vision, image, or ocr parsing'));
});

test('SKILL.md documents narrative_provenance as an optional, non-schema-breaking field', () => {
  const content = read('SKILL.md');
  assert.ok(content.includes('narrative_provenance'));
  assert.ok(content.includes('diagram-derived'));
  assert.ok(content.toLowerCase().includes('optional'));
});

test('SKILL.md documents the V8 / pir.yaml validation-scoring limitation', () => {
  const content = read('SKILL.md');
  assert.ok(content.includes('V8'));
  assert.ok(content.includes('pir.yaml'));
  assert.ok(content.includes('okhp3-process-validation-scoring'));
  assert.ok(content.includes('okhp3-bpmn-recoverability-audit'));
});

test('SKILL.md About footer matches the four-line brand-standard verbatim', () => {
  const content = read('SKILL.md');
  assert.ok(content.includes('Built by [Jamie Hill](https://overkillhill.com)'));
  assert.ok(content.includes('MIT License -- free to use, fork, and adapt. A nod to the source is appreciated.'));
});

test('reverseBpmnBeta exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  assert.equal(typeof mod.reverseBpmnBeta, 'function');
  assert.equal(typeof mod.parseBpmnBeta, 'function');
  assert.equal(typeof mod.toYaml, 'function');
  assert.equal(typeof mod.toMarkdown, 'function');
});

test('reverseBpmnBeta round-trips a real process-map fixture into a pns.yaml-shaped object', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const source = [
    'process-map',
    'pool proc "Test Process" {',
    '  lane requester "Requester" {',
    '    start s1 "Request Submitted"',
    '    task:user t1 "Submit Request"',
    '  }',
    '  lane approver "Approver" {',
    '    task t2 "Review Request"',
    '    xor g1 "Approved?"',
    '    end e1 "Done"',
    '    end e2 "Rejected"',
    '  }',
    '  s1 --> t1',
    '  t1 --> t2',
    '  t2 --> g1',
    '  g1 --> e1: "yes"',
    '  g1 --> e2: "no"',
    '}',
  ].join('\n');

  const { pns, warnings } = mod.reverseBpmnBeta(source, { date: '2026-01-01' });

  assert.equal(pns.narrative_provenance, 'diagram-derived');
  assert.equal(pns.process_box.trigger, 'Request Submitted');
  assert.equal(pns.activity_sequence.activities.length, 2);
  assert.equal(pns.decision_points.length, 1);
  assert.equal(pns.decision_points[0].outcomes.length, 2);
  assert.deepEqual(pns.decision_points[0].unrecoverable_from_diagram, ['criteria']);
  assert.equal(pns.roles_and_raci.roles.length, 2);
  assert.equal(pns.business_rules.length, 0);
  assert.equal(pns.kpis_unrecoverable_from_diagram, true);
  assert.ok(Array.isArray(warnings));

  const yaml = mod.toYaml(pns);
  assert.ok(yaml.includes('narrative_provenance: diagram-derived'));

  const md = mod.toMarkdown(pns);
  assert.ok(md.includes('diagram-derived'));
});

test('parallel (and) gateways are not emitted as decision_points', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const source = [
    'process-map',
    'start s1 "Start"',
    'task t1 "Do A"',
    'and g1 "Split"',
    'task t2 "Do B"',
    'task t3 "Do C"',
    'end e1 "End"',
    's1 --> t1',
    't1 --> g1',
    'g1 --> t2',
    'g1 --> t3',
    't2 --> e1',
    't3 --> e1',
  ].join('\n');

  const { pns, warnings } = mod.reverseBpmnBeta(source, { date: '2026-01-01' });
  assert.equal(pns.decision_points.length, 0);
  assert.ok(warnings.some((w) => w.includes('parallel')));
});

test('fixture reversed-pns-example.yaml has narrative_provenance: diagram-derived', () => {
  const content = read('assets/fixtures/reversed-pns-example.yaml');
  assert.ok(/narrative_provenance:\s*diagram-derived/.test(content));
});

test('fixture reversed-pns-example.yaml carries all 13 canonical PNS section keys', () => {
  const content = read('assets/fixtures/reversed-pns-example.yaml');
  const requiredKeys = [
    'process_box', 'activity_sequence', 'roles_and_raci', 'business_rules',
    'decision_points', 'exception_paths', 'kpis', 'systems_and_integrations',
    'controls_and_compliance', 'open_questions', 'babok_core_concepts',
    'revision_history', 'validation',
  ];
  for (const key of requiredKeys) {
    assert.ok(new RegExp('^' + key + ':', 'm').test(content), 'missing section key: ' + key);
  }
});

test('labels that look like numbers, dates or lists stay text in the YAML', async () => {
  const { reverseBpmnBeta, toYaml } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const labels = ['001', '-', '--', '1e3', '0x1F', '.5', '.inf', '1.0', '2026-12-30', 'null', 'Review', 'a-1_b.c'];
  const source = ['process-map', ...labels.map((label, i) => 'task t' + i + ' "' + label + '"'), ...labels.slice(1).map((_, i) => 't' + i + ' --> t' + (i + 1))].join('\n');
  const yaml = toYaml(reverseBpmnBeta(source, { date: '2026-01-01' }).pns);
  const written = [...yaml.matchAll(/^\s+description: (.*)$/gm)].map(([, value]) => value).slice(0, labels.length);
  assert.deepEqual(written, labels.map((label) => (['Review', 'a-1_b.c'].includes(label) ? label : JSON.stringify(label))));
});

test('roles, compensation, call types, links and traces come through as drawn', async () => {
  const { reverseBpmnBeta, toMarkdown, toYaml } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const source = ['process-map', 'pool shop "Shop" {', 'lane a "Team C++" {', '%% pns:act-9', 'task t1 "Charge"', 'boundary:compensation b1 "Undo" on t1', 'task t2 "Refund" compensation', '}',
    'lane b "Team C#" {', '%% pns:act-9', 'task t3 "Pack"', '}', 'lane m "Manager" {', 'call:user t4 "Sign"', '}', '}', 'pool sup "Supplier" {', 'lane m "Manager" {', 'task t5 "Approve"', '}', '}',
    '%% pns:act-lost', 't1 --> t3 --> t4', 'b1 ..> t2', 'end e1 "Bell#127;"', 'click t3 href "pack.md" "How to pack"'].join('\n');
  const { pns, warnings } = reverseBpmnBeta(source, { date: '2026-01-01' });
  assert.deepEqual(pns.roles_and_raci.roles.map((r) => [r.role_id, r.role_name, r.participant]), [['role-team-c', 'Team C++', 'Shop'], ['role-shop-team-c', 'Team C#', 'Shop'],
    ['role-manager', 'Manager (Shop)', 'Shop'], ['role-supplier-manager', 'Manager (Supplier)', 'Supplier']]);
  const byName = Object.fromEntries(pns.activity_sequence.activities.map((a) => [a.description, a]));
  assert.deepEqual([byName.Charge.id, byName.Pack.id, byName.Pack.actor_role_id, byName.Approve.actor_role_id], ['act-9', 't3', 'role-shop-team-c', 'role-supplier-manager']);
  assert.equal(warnings.filter((w) => w.includes('already traces')).length, 1);
  assert.deepEqual([byName.Refund.compensation, byName.Sign.task_type, byName.Sign.note], [true, 'user', 'Runs a reusable user task that is defined elsewhere.']);
  assert.deepEqual([pns.exception_paths[0].handling, pns.exception_paths[0].interrupting], ['Undone by: Refund', null]);
  assert.deepEqual(byName.Pack.link, { href: 'pack.md', about: 'How to pack' });
  assert.ok(!JSON.stringify(pns).includes('act-lost'));
  assert.ok(toYaml(pns).includes('"Bell\\u007f"'));
  assert.match(toMarkdown(pns), /How to pack: pack\.md/);
});

test('a trace that is the id of another element is refused, and only a compensation step undoes', async () => {
  const { reverseBpmnBeta } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const { pns, warnings } = reverseBpmnBeta(['process-map', '%% pns:t2', 'task t1 "Pay"', 'task t2 "Ship"', 'boundary:compensation b1 "Undo" on t1', 'b1 ..> t2', 't1 --> t2'].join('\n'), { date: '2026-01-01' });
  assert.deepEqual(pns.activity_sequence.activities.map((a) => a.id), ['t1', 't2']);
  assert.equal(warnings.filter((w) => w.includes('is the id of another element')).length, 1);
  assert.ok(!JSON.stringify(pns).includes('Undone by'));
  const shared = reverseBpmnBeta('process-map\n%% pns:act-1\nstart s1 "Go"\n%% pns:act-1\ntask t1 "Pay"\ns1 --> t1', { date: '2026-01-01' }).pns.activity_sequence;
  assert.deepEqual([shared.activities[0].id, shared.events[0].id], ['act-1', 's1']);
});

test('every role has a name of its own, and repeats, directions and lost traces are recorded', async () => {
  const { reverseBpmnBeta } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const pool = (id, label, lane, task) => `pool ${id} "${label}" {\n${lane === null ? '' : `lane m "${lane}" {\n`}task ${task}\n${lane === null ? '' : '}\n'}}`;
  const { pns, warnings } = reverseBpmnBeta(['process-map', '%% pns:lost-1', pool('a', 'Shop', 'Manager', 't1 "A" loop'), pool('b', 'Shop', 'Manager', 't2 "B"'), pool('c', 'Bank', null, 't3 "C"'), pool('d', 'Bank', null, 't4 "D"'),
    pool('e', 'Store', 'Bank', 't5 "E"'), pool('f', 'Cafe', '', 't6 "F"'), 'note n1 "N"', '%% pns:c', 'task t7 "G"', '%% pns:lost-2', 't1 --> t7', 't7 ..> n1'].join('\n'), { date: '2026-01-01' });
  const { roles } = pns.roles_and_raci;
  assert.deepEqual(roles.map((r) => r.role_name), ['Bank', 'Bank (d)', 'Manager (Shop)', 'Manager (Shop, b)', 'Bank (Store)', 'Cafe', roles.at(-1).role_name]);
  for (const { actor_role_id } of pns.activity_sequence.activities) assert.ok(roles.some((r) => r.role_id === actor_role_id));
  assert.equal(pns.activity_sequence.activities.find((a) => a.id === 't1').repeats, 'As often as needed');
  assert.equal(pns.activity_sequence.flows.find((f) => f.to === 'n1').directed, true);
  for (const said of ['"lost-1" stands above', '"lost-2" stands above', '"c" is the id of another element']) assert.equal(warnings.filter((w) => w.includes(said)).length, 1, said);
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});

test('a gateway that joins keeps its type, so waiting for every path stays visible', async () => {
  const { reverseBpmnBeta, toMarkdown } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const code = (join) => ['process-map', 'start s', 'and split', 'task a "A"', 'task b "B"', join + ' meet', 'end e', 's --> split', 'split --> a', 'split --> b', 'a --> meet', 'b --> meet', 'meet --> e'].join('\n');
  const gateways = (join) => reverseBpmnBeta(code(join)).pns.activity_sequence.structural_gateways.map((g) => g.gateway_type + ' ' + g.behavior);
  assert.deepEqual(gateways('and'), ['parallel split', 'parallel join']);
  assert.deepEqual(gateways('xor'), ['parallel split', 'exclusive join']);
  assert.match(toMarkdown(reverseBpmnBeta(code('and')).pns), /parallel join/);
});

test('a repeat marker is kept in words, and an activity without one has no such field', async () => {
  const { reverseBpmnBeta } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const { pns } = reverseBpmnBeta('process-map\nstart s\ntask a "Eat it" loop\ntask b "Pack a box" sequential\ntask c "Wash up"\nend e\ns --> a --> b --> c --> e', { date: '2026-01-01' });
  assert.deepEqual(pns.activity_sequence.activities.map((a) => a.repeats), ['As often as needed', 'Once for each item, one after another', undefined]);
  assert.ok(!('repeats' in pns.activity_sequence.activities[2]));
});

test('a decision in another lane than the step before it names the role that decides', async () => {
  const { reverseBpmnBeta } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/reverse-bpmn-beta.mjs')).href);
  const { pns } = reverseBpmnBeta('process-map\npool p "Shop" {\nlane a "Clerk" {\nstart s\ntask t "Write quote"\nxor g2 "Sent?"\n}\nlane b "Manager" {\nxor g "Discount fine?"\ntask u "Sign it"\nend e\n}\n}\ns --> t --> g\ng --> u: "yes"\ng ==> g2: "no"\ng2 --> u: "yes"\ng2 ==> t: "no"\nu --> e', { date: '2026-01-01' });
  assert.equal(pns.decision_points.find((d) => d.id === 'g').owner_role_id, 'role-manager');
  // No step leads straight to g2, so nothing else says whose it is.
  assert.equal(pns.decision_points.find((d) => d.id === 'g2').owner_role_id, 'role-clerk');
});
