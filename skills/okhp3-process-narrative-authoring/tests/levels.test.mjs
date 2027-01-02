import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';
import { validatePns } from '../scripts/validate-pns.mjs';

const example = parseYaml(readFileSync(new URL('../assets/fixtures/pns-example.yaml', import.meta.url), 'utf8'));
const [first, second, third] = example.activity_sequence.activities.map(({ id }) => id);
/** The example, with some steps made part of others: { step: larger step }. */
const errorsWith = (partOf) => validatePns({
  ...example,
  activity_sequence: {
    ...example.activity_sequence,
    activities: example.activity_sequence.activities.map((act) => (act.id in partOf ? { ...act, part_of: partOf[act.id] } : act)),
  },
}).errors;

test('a step can be part of a larger one, which can be part of another', () => {
  assert.deepEqual(validatePns(example).errors, []);
  assert.deepEqual(errorsWith({ [second]: first, [third]: second }), []);
  for (const empty of [null, '', undefined]) assert.deepEqual(errorsWith({ [second]: empty }), []);
});

test('part_of names a real step', () => {
  assert.deepEqual(errorsWith({ [second]: 'act-999' }), ['[V2] Activity "' + second + '" part_of refers to unknown activity "act-999"']);
});

test('no step is part of itself, directly or by way of others', () => {
  assert.deepEqual(errorsWith({ [second]: second }), ['[V2] Activity "' + second + '" is part of itself, by way of part_of']);
  assert.equal(errorsWith({ [first]: second, [second]: third, [third]: first }).length, 3);
  // A step under a circle is not in it, so only the two steps that make the circle are reported.
  assert.equal(errorsWith({ [first]: second, [second]: first, [third]: first }).length, 2);
});
