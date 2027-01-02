import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findBpmn, issueText, nextAction } from './mermaid-bpmn-alarm.mjs';

const plain = { '@mermaid-js/core': '1', '@mermaid-js/diagram-venn': '1', '@mermaid-js/diagram-flowchart': '1' };
const npm = (versions) => ({
  versions: Object.fromEntries(Object.entries(versions).map(([version, extra]) => [version, { dependencies: { ...plain, ...extra } }])),
  time: Object.fromEntries(Object.keys(versions).map((version, at) => [version, `2027-01-${String(at + 1).padStart(2, '0')}T00:00:00Z`])),
});
const bpmn = { '@mermaid-js/diagram-bpmn': '1' };

test('13.0.0 as it is raises no alarm', () => {
  const found = findBpmn(npm({ '13.0.0-beta.8': {}, '13.0.0': {} }), false);
  assert.equal(found.stage, 'none');
  assert.deepEqual(nextAction(found, []), { kind: 'nothing' });
});

test('a release, a preview and a package by itself each raise it', () => {
  const release = findBpmn(npm({ '13.0.0': {}, '13.1.0': bpmn, '13.2.0': bpmn }), true);
  assert.deepEqual([release.stage, release.version], ['stable', '13.1.0']);
  const preview = findBpmn(npm({ '13.0.0': {}, '13.1.0-rc.1': bpmn }), true);
  assert.deepEqual([preview.stage, preview.version], ['preview', '13.1.0-rc.1']);
  assert.equal(findBpmn(npm({ '13.0.0': {} }), true).stage, 'package');
});

test('a preview from before the newest release is history', () => {
  assert.equal(findBpmn(npm({ '13.0.0-alpha.1': bpmn, '13.0.0': {} }), false).stage, 'none');
});

test('it fails when it can no longer see the diagrams', () => {
  assert.throws(() => findBpmn({ versions: { '14.0.0': { dependencies: { d3: '7' } } }, time: {} }, false), /names no diagram packages/);
  assert.throws(() => findBpmn({ versions: {} }, false), /no stable/);
});

test('one issue, updated only when there is more news, also after it was closed', () => {
  const preview = findBpmn(npm({ '13.0.0': {}, '13.1.0-rc.1': bpmn }), true);
  const release = findBpmn(npm({ '13.0.0': {}, '13.1.0-rc.1': bpmn, '13.1.0': bpmn }), true);
  const first = nextAction(preview, [{ number: 1, body: 'another issue' }]);
  assert.equal(first.kind, 'open');
  const open = [{ number: 7, body: first.body }];
  assert.equal(nextAction(preview, open).kind, 'nothing');
  assert.deepEqual([nextAction(release, open).kind, nextAction(release, open).number], ['update', 7]);
  assert.equal(nextAction(preview, [{ number: 7, body: issueText(release).body }]).kind, 'nothing');
});
