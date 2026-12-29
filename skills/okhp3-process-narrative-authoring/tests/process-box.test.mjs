import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';
import { scorePnsQuality } from '../scripts/score-pns-quality.mjs';
import { validatePns } from '../scripts/validate-pns.mjs';

const example = parseYaml(readFileSync(new URL('../assets/fixtures/pns-example.yaml', import.meta.url), 'utf8'));
const textFields = ['trigger', 'criteria', 'resources', 'responsibilities', 'risks'];
const listFields = ['inputs', 'outputs'];

function checkBlocked(pns, field) {
  const result = validatePns(pns);
  assert.equal(result.valid, false, field);
  assert.ok(result.errors.some(error => error.startsWith('[V1]') && error.includes(field)), field);
  const scored = scorePnsQuality(pns);
  assert.ok(scored.score >= 75);
  assert.equal(scored.ready_for_publication, false);
  assert.equal(scored.ready_for_bpmn_modeling, false);
}

test('a complete process box passes in both supported section layouts', () => {
  const { process_box, ...rest } = example;
  assert.deepEqual(validatePns(example).errors, []);
  assert.equal(scorePnsQuality(example).ready_for_publication, true);
  const older = { ...rest, sections: { process_box: { ...process_box, inputs: ['Form'], outputs: [{ name: 'Decision' }] } } };
  assert.deepEqual(validatePns(older).errors, []);
  older.sections.process_box.criteria = ' ';
  checkBlocked(older, 'process_box.criteria');
});

test('a missing or empty box fails and the findings identify what to complete', () => {
  const rest = { ...example };
  delete rest.process_box;
  checkBlocked(rest, 'process_box');
  for (const box of [null, false, 'pending', [], {}]) {
    const pns = { ...rest, process_box: box };
    checkBlocked(pns, 'process_box');
    const errors = validatePns(pns).errors.join(' ');
    for (const key of [...textFields, ...listFields]) assert.ok(errors.includes('process_box.' + key), key);
  }
});

for (const key of [...textFields, ...listFields]) {
  test('V1 requires process_box.' + key, () => {
    const pns = structuredClone(example);
    delete pns.process_box[key];
    checkBlocked(pns, 'process_box.' + key);
    const invalid = textFields.includes(key)
      ? [null, '', ' \t ', 42, false, {}, ['text']]
      : [null, 'text', {}, [], [null], [' '], [{ name: '  ' }], ['Form', {}]];
    for (const value of invalid) {
      pns.process_box[key] = value;
      checkBlocked(pns, 'process_box.' + key);
    }
  });
}
