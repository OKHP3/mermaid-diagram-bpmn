/** The release skill in docs/release-process has to say what the record beside it says. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { generateAgentSkill } from '../skills/okhp3-sop-work-instructions/scripts/generate-agent-skill.mjs';
import { loadDocument } from '../skills/okhp3-sop-work-instructions/scripts/parse-yaml-minimal.mjs';
import { validatePns } from '../skills/okhp3-sop-work-instructions/scripts/validate-pns.mjs';

const folder = new URL('../docs/release-process/', import.meta.url);
const read = (name) => readFileSync(new URL(name, folder), 'utf8');

test('the release record is valid, and the skill is what the script writes from it', async () => {
  const pns = await loadDocument(new URL('pns.yaml', folder).pathname);
  const { errors } = validatePns(pns);
  assert.deepEqual(errors, []);
  const { name, skill, record } = generateAgentSkill(pns, { draft: true });
  const again = 'write the skill again, as docs/release-process/README.md says';
  assert.equal(read(`${name}/SKILL.md`), skill, again);
  assert.equal(read(`${name}/references/process-record.yaml`), record, again);
});
