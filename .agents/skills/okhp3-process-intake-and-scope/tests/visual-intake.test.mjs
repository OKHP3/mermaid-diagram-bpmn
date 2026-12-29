import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';
import { toYaml } from '../scripts/write-yaml-minimal.mjs';
import { validatePir } from '../scripts/validate-pir.mjs';
import { scoreIntakeCompleteness } from '../scripts/score-intake-completeness.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const draft = () => parseYaml(read('assets/fixtures/intake-tool-sketch.yaml'));

test('the transcribed sketch uses PIR 0.1 and keeps the source question through a YAML round trip', () => {
  const pir = draft();
  assert.equal(pir.pir_version, '0.1');
  assert.equal(pir.status, 'draft');
  assert.deepEqual(validatePir(pir), { valid: true, errors: [], warnings: [] });
  assert.deepEqual(parseYaml(toYaml(pir)), pir);
  assert.deepEqual(pir.open_questions, ['Sketch A, below step-002. Where does the lower line lead?']);
  const evidence = read('references/visual-intake.md');
  for (const step of pir.steps) assert.ok(evidence.includes(step.id));
  assert.ok(evidence.includes(pir.open_questions[0]));
});

test('the cropped branch stays unresolved even when the three confirmed steps qualify for handoff', () => {
  const pir = draft();
  const before = structuredClone(pir);
  assert.equal(scoreIntakeCompleteness(pir).ready_for_narrative, true);
  assert.deepEqual(pir.steps.map(step => step.actor_role_id),
    ['role-borrower', 'role-attendant', 'role-attendant']);
  assert.deepEqual(pir.exceptions, []);
  assert.deepEqual(pir.controls, []);
  assert.deepEqual(pir.business_rules, []);
  assert.deepEqual(pir, before);
});

test('a missing actor assignment in a sketch draft blocks handoff', () => {
  const pir = draft();
  pir.steps[1].actor_role_id = '';
  const result = validatePir(pir);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(message => message.includes('actor_role_id')));
  assert.equal(scoreIntakeCompleteness(pir).ready_for_narrative, false);
});
