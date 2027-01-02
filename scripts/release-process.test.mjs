/** The release skill in .agents/skills has to say what the record in docs/release-process says. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkAgentSkill } from '../skills/okhp3-sop-work-instructions/scripts/check-agent-skill.mjs';
import { loadDocument } from '../skills/okhp3-sop-work-instructions/scripts/parse-yaml-minimal.mjs';
import { validatePns } from '../skills/okhp3-sop-work-instructions/scripts/validate-pns.mjs';

const place = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const name = 'bpmn-plugin-release';
const read = (path) => readFileSync(place(`.agents/skills/${name}/${path}`), 'utf8');

test('the release record is confirmed and valid, and the skill says what it says', async () => {
  const pns = await loadDocument(place('docs/release-process/pns.yaml'));
  assert.equal(pns.status, 'validated');
  assert.deepEqual(validatePns(pns).errors, []);
  const { problems } = checkAgentSkill(pns, { name, skill: read('SKILL.md'), record: read('references/process-record.yaml') });
  assert.deepEqual(problems, [], 'write the skill again, as docs/release-process/README.md says');
});
