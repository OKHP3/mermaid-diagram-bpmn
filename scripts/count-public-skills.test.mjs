import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { describe, isSkillFile, splitBatch, tally } from "./count-public-skills.mjs";

const fence = "```";

test("finds steps, a Mermaid drawing and BPMN", () => {
  const text = `# Pay\n1. Ask\n2. Check\n3. Pay\n\n${fence}mermaid\nflowchart LR\n${fence}\nBased on BPMN.`;
  assert.deepEqual(describe(text), { steps: true, mermaid: true, bpmn: true, both: true });
  assert.equal(describe("## Step 1: Ask\n## Step 2: Check\n## Phase 3\n").steps, true);
});

test("does not take a mention for a drawing, or two lines for a procedure", () => {
  assert.deepEqual(describe("1. Use Mermaid\n2. Read bpmnish text"), { steps: false, mermaid: false, bpmn: false, both: false });
});

test("counts exact copies once, whatever their line endings", () => {
  const totals = tally(["1. a\n2. b\n3. c\n", "1. a\r\n2. b\r\n3. c\r\n", "BPMN"]);
  assert.deepEqual(totals, { files: 3, distinct: 2, steps: 1, mermaid: 0, bpmn: 1, both: 0 });
});

test("reads the skill file only", () => {
  assert.ok(isSkillFile("skills/a/SKILL.md") && isSkillFile("skill.md"));
  assert.ok(!isSkillFile("docs/my-skill.md") && !isSkillFile("skills/SKILL.md/notes.md"));
});

test("splits Git's output by size, not by line", () => {
  const texts = splitBatch(Buffer.from("aa blob 6\né\nb\nc\nbb blob 0\n\n"));
  assert.deepEqual([...texts], [["aa", "é\nb\nc"], ["bb", ""]]);
  assert.throws(() => splitBatch(Buffer.from("cc missing\n")), /could not read cc/);
});

test("the stored result names every commit and adds up", () => {
  const { selection, totals, repositories } = JSON.parse(readFileSync(new URL("../docs/public-skill-count.json", import.meta.url), "utf8"));
  assert.equal(repositories.length, selection.size);
  assert.ok(repositories.every(({ commit }) => /^[0-9a-f]{40}$/.test(commit)));
  assert.equal(repositories.reduce((sum, { files }) => sum + files, 0), totals.files);
});
