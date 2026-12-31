/**
 * work-instructions.test.mjs: the link from work instructions back to the SOP and the process record.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
    writeFileSync(join(dir, 'sop.md'), '# Another procedure');
    assert.match(run().stderr, /does not carry the document ID/);
    writeFileSync(join(dir, 'sop.md'), generateSop(pns).sop);
    const ok = run();
    assert.equal(ok.status, 0, ok.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
