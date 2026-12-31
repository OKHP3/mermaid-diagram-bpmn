/**
 * work-instructions.test.mjs: the link from work instructions back to the SOP and the process record.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSop, generateWorkInstructions, sopDocumentId } from '../scripts/generate-sop.mjs';
import { checkWorkInstructions } from '../scripts/check-work-instructions.mjs';

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
const pns = {
  process_id: 'proc-badge', process_name: 'Visitor Badge', status: 'validated',
  roles_and_raci: { roles: [{ role_id: 'host', role_name: 'Host' }, { role_id: 'desk', role_name: 'Front Desk' }] },
  activity_sequence: { activities: [
    { id: 'act-001', description: 'Register the visitor', actor_role_id: 'host' },
    { id: 'act-002', description: 'Print the badge', actor_role_id: 'desk' },
  ] },
};
const good = generateWorkInstructions(pns);
const errorsOf = (text, record = pns) => checkWorkInstructions(text, record).errors.join('\n');

test('generated work instructions name the SOP, the process and the step', () => {
  assert.ok(good.includes(`[${sopDocumentId(pns)}](sop.md)`));
  assert.ok(good.includes('| Process ID | proc-badge |'));
  assert.ok(good.includes('- **Procedure step:** act-002'));
  assert.ok(generateSop(pns).sop.includes(sopDocumentId(pns)), 'the SOP carries the ID that the link names');
  assert.deepEqual(checkWorkInstructions(good, pns).errors, []);
  assert.deepEqual(checkWorkInstructions(good, pns).warnings, []);
});

test('a header written by hand as lines is read too, with an organization prefix and CRLF', () => {
  const lines = good.replace(/\| Field[\s\S]*?proc-badge \|\n/, '**Parent procedure:** [ACME-SOP-proc-badge-v2.0](../sop.md)\n**Process ID:** proc-badge\n');
  assert.ok(!lines.includes('| Field'));
  assert.equal(errorsOf(lines.replace(/\n/g, '\r\n')), '');
});

test('each lost or wrong link is an error', () => {
  assert.match(errorsOf(good.replace(/\| Parent procedure.*\n/, '')), /no "Parent procedure"/);
  assert.match(errorsOf(good.replace('](sop.md)', ']')), /no "Parent procedure"/);
  assert.match(errorsOf(good.replace('[SOP-proc-badge-', '[SOP-proc-other-')), /not an SOP of proc-badge/);
  assert.match(errorsOf(good.replace(/\| Process ID.*\n/, '')), /no "Process ID"/);
  assert.match(errorsOf(good.replace('| proc-badge |', '| proc-other |')), /names process "proc-other"/);
  assert.match(errorsOf(good.replace('- **Procedure step:** act-002\n', '')), /does not say which step/);
  assert.match(errorsOf(good.replace('step:** act-002', 'step:** act-009')), /act-009, which is not a step/);
  assert.match(errorsOf(good, { ...pns, process_id: '' }), /no process_id/);
});

test('a step that no role owns is reported, not dropped in silence', () => {
  const record = structuredClone(pns);
  record.activity_sequence.activities[1].actor_role_id = 'nobody';
  const result = checkWorkInstructions(generateWorkInstructions(record), record);
  assert.equal(result.valid, true);
  assert.match(result.warnings.join(), /act-002 has no work instructions/);
});

test('an edit that hides a lost link does not pass', () => {
  for (const heading of ['### 2. Print', '### **Step 2**: Print', '### step 2: Print', '### Print the badge']) {
    const edited = good.replace(/### Step 2.*\n- \*\*Procedure step:\*\* act-002/, heading);
    assert.ok(edited.includes(heading));
    assert.match(errorsOf(edited), /act-002 has no instructions under "Front Desk"/, heading);
  }
  assert.match(errorsOf(good.replace(/### Step 2[\s\S]*/, '')), /act-002 has no instructions/, 'a step deleted');
  assert.match(errorsOf(good.replace('step:** act-002', 'step:** act-001')), /which is step 1/);
  assert.match(errorsOf(good.replace('[SOP-proc-badge-v', '[SOP-proc-badge-returns-v')), /not an SOP of proc-badge/);
  assert.match(errorsOf(good.replace('(sop.md)', '(#top)')), /inside this file/);
  const longer = structuredClone(pns);
  longer.activity_sequence.activities.splice(1, 0, { id: 'act-003', description: 'Call the host', actor_role_id: 'host' });
  assert.match(errorsOf(good, longer), /act-002, which is step 3/, 'the record changed');
  const broken = structuredClone(pns);
  broken.activity_sequence.activities[1].id = 'act-001';
  assert.match(errorsOf(generateWorkInstructions(broken), broken), /Two steps in the record/);
  delete broken.activity_sequence.activities[1].id;
  assert.match(errorsOf(good, broken), /has no id/);
  assert.match(checkWorkInstructions(good, pns, generateSop(pns).sop.replace('act-002', '')).errors.join(), /Generate the SOP again/);
});

test('a changed role heading does not hide a lost or misplaced step', () => {
  for (const heading of ['## Front desk', '## **Front Desk**', '## Front Desk (desk)']) {
    const edited = good.replace('## Front Desk', heading);
    assert.deepEqual(checkWorkInstructions(edited, pns).warnings, [], heading);
    assert.equal(errorsOf(edited), '', heading);
    assert.match(errorsOf(edited.replace(/### Step 2[\s\S]*/, '')), /act-002 has no instructions/, heading);
  }
  assert.match(errorsOf(good.replace('## Front Desk\n', '')), /stands under "Host", who does not perform act-002/);
  assert.match(checkWorkInstructions(good.replace('## Front Desk', '## Reception'), pns).warnings.join(), /"Reception", which is not a role/);
});

test('roles with overlapping names are told apart', () => {
  for (const [a, b] of [['Manager', 'Manager (Finance)'], ['Manager (Finance)', 'Manager'], ['Manager', 'Manager'], ['Desk', 'host']]) {
    const record = { ...pns, roles_and_raci: { roles: [{ role_id: 'host', role_name: a }, { role_id: 'desk', role_name: b }] } };
    assert.equal(errorsOf(generateWorkInstructions(record), record), '', `${a}, ${b}`);
  }
});

test('a code block or a comment is not a heading', () => {
  for (const extra of ['```bash\n# print it\n```', '<!--\n### Step 9 old\n-->']) assert.equal(errorsOf(good.replace('### Step 2', `${extra}\n\n### Step 2`)), '');
});

test('generating again does not erase what somebody wrote', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wi-'));
  try {
    writeFileSync(join(dir, 'pns.yaml'), 'process_id: p\nactivity_sequence:\n  activities:\n    - id: a\n      description: Go\n');
    const file = join(dir, 'wi.md');
    const run = () => spawnSync(process.execPath, [join(SCRIPTS, 'generate-sop.mjs'), join(dir, 'pns.yaml'), '--work-instructions', file], { encoding: 'utf8' });
    const generated = run();
    assert.equal(generated.status, 0);
    assert.equal(run().status, 0, 'the same text again');
    writeFileSync(file, 'By hand');
    const refused = run();
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /another file name/);
    assert.equal(refused.stdout, generated.stdout, 'a redirected sop.md is not left empty');
    assert.equal(readFileSync(file, 'utf8'), 'By hand');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ordinary edits and unusual names pass', () => {
  assert.equal(errorsOf(good.replace('### Step 2', '#### Step 1.1: open the door\n\nPush.\n\n### Step 2')), '');
  assert.equal(errorsOf(`${good}\n## Step-by-step photos\n\n### Tools you need\n`), '');
  assert.equal(errorsOf(good.replace(/## Front Desk[\s\S]*/, '')), '', 'a file for one role');
  for (const link of ['<My SOP.md>', 'sop.md "The SOP"', 'my%20sop.md']) assert.equal(errorsOf(good.replace('(sop.md)', `(${link})`)), '', link);
  for (const id of ['a|b', 'proc[1]', 'a.b*c', 0]) {
    const record = { ...pns, process_id: id, roles_and_raci: { roles: [{ role_id: 'host', role_name: 'Step Coordinator' }, { role_id: 'desk', role_name: 'Front Desk' }] } };
    assert.deepEqual(checkWorkInstructions(generateWorkInstructions(record), record, generateSop(record).sop).errors, [], String(id));
  }
});

test('the instructions carry the rules and inputs of a step, and the SOP what to do in an exception', () => {
  const record = { ...structuredClone(pns),
    business_rules: [{ id: 'r1', description: 'Badges are for one day', applies_to: 'act-002' }, { id: 'r2', description: 'Be kind', applies_to: 'all' }, { id: 'r3', description: 'Unrelated', applies_to: 'act-009' }],
    exception_paths: [{ id: 'exc-1', activity_id: 'act-002', trigger: 'The printer is out of cards', handling: 'Write the badge by hand', owner_role_id: 'desk' }],
    open_questions: [{ id: 'q1', question: 'Answered?', resolved: true }, { id: 'q2', question: 'Still open?' }],
  };
  record.activity_sequence.activities[1].inputs = ['Visitor name'];
  const step = generateWorkInstructions(record).split('### Step 2')[1].split('### Exception')[0];
  for (const text of ['- **Input:** Visitor name', '- **Rule:** Badges are for one day', '- **Rule:** Be kind']) assert.ok(step.includes(text), text);
  assert.ok(!step.includes('Unrelated'));
  const { sop } = generateSop(record);
  assert.ok(sop.split('## 6.')[0].includes('- **Do:** Write the badge by hand'));
  assert.ok(sop.includes('- **Step ID:** act-002'));
  assert.ok(sop.includes('Still open?') && !sop.includes('Answered?'));
});

test('the command line follows the link to the SOP', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wi-'));
  const run = () => spawnSync(process.execPath, [join(SCRIPTS, 'check-work-instructions.mjs'), join(dir, 'wi.md'), join(dir, 'pns.yaml')], { encoding: 'utf8' });
  try {
    writeFileSync(join(dir, 'pns.yaml'), [
      'process_id: proc-badge', 'process_name: Visitor Badge', 'status: validated',
      'activity_sequence:', '  activities:',
      '    - id: act-001', '      description: Register the visitor', '      actor_role_id: host',
      '    - id: act-002', '      description: Print the badge', '      actor_role_id: desk', '',
    ].join('\n'));
    assert.equal(run().status, 2, 'no work instructions to read');
    writeFileSync(join(dir, 'wi.md'), good);
    assert.match(run().stderr, /sop\.md, which is not there/);
    writeFileSync(join(dir, 'wi.md'), good.replace('(sop.md)', '(.)'));
    assert.match(run().stderr, /^ERROR: .*cannot be read \(EISDIR\)/m);
    writeFileSync(join(dir, 'wi.md'), good);
    writeFileSync(join(dir, 'sop.md'), '# Another procedure');
    assert.match(run().stderr, /does not carry the document ID/);
    writeFileSync(join(dir, 'sop.md'), generateSop(pns).sop);
    const ok = run();
    assert.equal(ok.status, 0, ok.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
