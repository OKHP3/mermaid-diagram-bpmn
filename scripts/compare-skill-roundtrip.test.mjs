import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { reverseBpmnBeta } from '../skills/okhp3-bpmn-to-process-narrative/scripts/reverse-bpmn-beta.mjs';
import { readBpmnBeta } from '../skills/okhp3-process-validation-scoring/scripts/bpmn-beta-reader.mjs';
import { compareSkill, readSkill } from '../skills/okhp3-process-validation-scoring/scripts/compare-skill.mjs';
import { generateAgentSkill } from '../skills/okhp3-sop-work-instructions/scripts/generate-agent-skill.mjs';

// Each example and each reference model becomes a record, then a skill, and is compared with the diagram it came from.
// So a skill that nobody touched has to agree, and a change to it has to be reported or named as not compared.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cases = ['app/examples', 'app/src/lib/__tests__/corpus/miwg'].flatMap((folder) => readdirSync(join(root, folder))
  .filter((file) => file.endsWith('.mmd'))
  .map((file) => {
    const source = readFileSync(join(root, folder, file), 'utf8');
    const { skill } = generateAgentSkill(reverseBpmnBeta(source).pns, { name: 'round-trip', draft: true });
    return { file, skill, diagram: readBpmnBeta(source) };
  }));
const sections = (skill) => skill.split(/^(?=#{2,3} )/m);
const idOf = (section) => section.match(/^### .*\(`([^`]+)`\)$/m)?.[1];

test('a skill written from a diagram agrees with it', () => {
  assert.ok(cases.length >= 38, `${cases.length} diagrams`);
  for (const { file, skill, diagram } of cases) {
    const { errors, warnings, compared } = compareSkill(readSkill(skill), diagram);
    assert.deepEqual({ errors, warnings }, { errors: [], warnings: [] }, file);
    assert.equal(compared.steps[0], compared.steps[1], file);
  }
});

const CHANGES = {
  'a step left out': () => '',
  'another name': (section) => section.replace(/^(### [\d.]+\. ).* \(`/, '$1Zebra dance (`'),
  'another role': (section) => section.replace(/^- \*\*Who:\*\* .*$/m, '- **Who:** Zebra'),
  'another next step': (section) => section.replace(/^- \*\*Then:\*\* go to step [\d.]+,.*$/m, '- **Then:** the process ends.'),
  'answers swapped': (section) => section.replace(/^(- \*\*Decide\*\*.*\n  - .*?: )(.*)(\n  - .*?: )(.*)(?!\n  - )$/m, '$1$4$3$2'),
};
for (const [name, change] of Object.entries(CHANGES)) {
  test(`${name} is reported, or a note already says that it isn't compared`, () => {
    let tried = 0;
    for (const { file, skill, diagram } of cases) {
      const before = new Set(Object.values(compareSkill(readSkill(skill), diagram)).filter(Array.isArray).flat());
      const all = sections(skill);
      all.forEach((section, i) => {
        const id = idOf(section);
        const changed = id && change(section);
        if (!id || changed === section) return;
        tried += 1;
        const { errors, warnings, notes } = compareSkill(readSkill(all.with(i, changed).join('')), diagram);
        const words = diagram.nodes.find((n) => n.id === id || n.trace === id)?.label || id;
        const asked = section.match(/\*\*Decide\*\* \(`([^`]+)`\)/)?.[1];
        const told = [...errors, ...warnings].some((line) => !before.has(line)) || notes.some((line) => [id, asked, words].some((part) => part && line.includes(part)));
        assert.ok(told, `${file}: ${id}`);
      });
    }
    assert.ok(tried > 50, `${tried} changes`);
  });
}
