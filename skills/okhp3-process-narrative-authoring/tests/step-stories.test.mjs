import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';
import { scorePnsQuality } from '../scripts/score-pns-quality.mjs';
import { validatePns } from '../scripts/validate-pns.mjs';

const example = parseYaml(readFileSync(new URL('../assets/fixtures/pns-example.yaml', import.meta.url), 'utf8'));
const [story] = example.step_stories;
const errorsWith = (step_stories) => validatePns({ ...example, step_stories }).errors;

test('stories are optional and add nothing to the score', () => {
  const { step_stories, ...without } = example;
  assert.ok(step_stories.length);
  assert.deepEqual(validatePns(without), validatePns(example));
  assert.deepEqual(scorePnsQuality(without), scorePnsQuality(example));
  for (const empty of [null, '', []]) assert.deepEqual(errorsWith(empty), []);
});

test('a story needs a step, a role, a date, words and a permission', () => {
  for (const [over, expected] of [
    [{ id: '' }, /Story "0" has no id/], [{ story: ' ' }, /is empty/], [{ activity_id: 'act-999' }, /unknown activity "act-999"/],
    [{ told_by_role_id: 'Pat' }, /told_by_role_id "Pat" is not defined/], [{ told_on: 'May' }, /YYYY-MM-DD/],
    [{ permission: undefined }, /needs permission: quote or summary/], [{ permission: 'no' }, /keep it out of this record/],
  ]) {
    const errors = errorsWith([{ ...story, ...over }]);
    assert.equal(errors.length, 1, JSON.stringify(errors));
    assert.match(errors[0], expected);
    assert.ok(!errors[0].includes('verbal yes'), 'an error does not repeat the story');
  }
  assert.match(errorsWith([story, story])[0], /another story has/);
  assert.match(errorsWith({ story })[0], /must be a list/);
  assert.ok(errorsWith([null]).length);
});

test('a step can have several stories', () => assert.deepEqual(errorsWith([story, { ...story, id: 'story-009' }]), []));

test('an exception path that names a step names a real one', () => {
  const exception_paths = [{ ...example.exception_paths[0], activity_id: 'act-999' }];
  assert.match(validatePns({ ...example, exception_paths }).errors[0], /Exception path "exc-001" refers to unknown activity "act-999"/);
});
