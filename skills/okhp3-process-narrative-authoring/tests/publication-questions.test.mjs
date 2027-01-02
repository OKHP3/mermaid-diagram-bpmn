import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';
import { scorePnsQuality } from '../scripts/score-pns-quality.mjs';
import { publicationBlockers, validatePns } from '../scripts/validate-pns.mjs';

const example = parseYaml(readFileSync(new URL('../assets/fixtures/pns-example.yaml', import.meta.url), 'utf8'));
const question = { id: 'q-001', question: 'Who approves when the manager is away?' };
const withQuestions = (...open_questions) => ({ ...example, open_questions });

test('a question that must be resolved blocks publication and leaves the record valid', () => {
  const pns = withQuestions(question, { ...question, id: 'q-002', must_resolve_before_publish: true });
  const result = validatePns(pns);
  assert.deepEqual(result.errors, []);
  const finding = '[V1] Open question "q-002" must be resolved before publication: Who approves when the manager is away?';
  assert.deepEqual(result.warnings.filter((text) => text.includes('Open question')), [finding]);
  const scored = scorePnsQuality(pns);
  assert.equal(scored.score, scorePnsQuality(example).score);
  assert.equal(scored.ready_for_publication, false);
  assert.equal(scored.ready_for_bpmn_modeling, true);
  assert.ok(scored.warnings.includes(finding));
});

test('an unmarked question, or a resolved one with its answer, does not block publication', () => {
  for (const extra of [{}, { must_resolve_before_publish: false }, { must_resolve_before_publish: 'no' }, { must_resolve_before_publish: null },
    { must_resolve_before_publish: true, resolved: true, answer: 'The deputy approves' }, { must_resolve_before_publish: 'yes', resolved: 'Yes', answer: 'The deputy approves' }]) {
    const pns = withQuestions({ ...question, ...extra });
    assert.deepEqual(publicationBlockers(pns), [], JSON.stringify(extra));
    assert.equal(scorePnsQuality(pns).ready_for_publication, true, JSON.stringify(extra));
  }
  for (const open_questions of [[], null, 'none', ['Who approves?', null]]) {
    assert.deepEqual(publicationBlockers({ ...example, open_questions }), []);
  }
});

test('an unclear mark or answer keeps the record back', () => {
  for (const extra of [{ must_resolve_before_publish: 'maybe' }, { must_resolve_before_publish: 'TRUE ' },
    { must_resolve_before_publish: true, resolved: false }, { must_resolve_before_publish: true, resolved: 'pending' },
    { must_resolve_before_publish: true, resolved: true }, { must_resolve_before_publish: true, resolved: true, answer: 'TBD' }]) {
    assert.equal(publicationBlockers(withQuestions({ ...question, ...extra })).length, 1, JSON.stringify(extra));
  }
});

test('the older section layout and a question with no id or text are still found', () => {
  const { open_questions, ...rest } = example;
  const older = { ...rest, sections: { open_questions: ['Who?', { must_resolve_before_publish: true }] } };
  assert.deepEqual(publicationBlockers(older), ['[V1] Open question "1" must be resolved before publication']);
  assert.equal(scorePnsQuality(older).ready_for_publication, false);
});
