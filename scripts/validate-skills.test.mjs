#!/usr/bin/env node
/**
 * validate-skills.test.mjs
 *
 * Verifies that validate-skills.mjs and validate-agent-skills.mjs:
 *   - exit 0 for a valid SKILL.md
 *   - exit 1 and name the failing check when a defect is present
 *
 * Both scripts support env-var directory overrides added for testability:
 *   SKILLS_DIR_OVERRIDE / CONTEXT_DIR_OVERRIDE (validate-skills.mjs)
 *   AGENT_SKILLS_DIR_OVERRIDE                  (validate-agent-skills.mjs)
 *
 * Run:  node --test scripts/validate-skills.test.mjs
 *       pnpm run skill:validate:test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { parseSkillFrontmatter } from './skill-frontmatter.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILLS_SCRIPT       = resolve(__dirname, 'validate-skills.mjs');
const AGENT_SKILLS_SCRIPT = resolve(__dirname, 'validate-agent-skills.mjs');
const NORMALIZE_SCRIPT    = resolve(__dirname, 'normalize-skill-frontmatter.mjs');

// ── Fixtures ──────────────────────────────────────────────────────────────────

const VALID_FRONTMATTER = `---
name: okhp3-my-test-skill
description: This description is long enough to meet the minimum fifty character requirement here.
produces: A validated output artifact
bp_skill_version: "0.3"
---

# My Test Skill

Body content here.
`;

const SHORT_DESC_FRONTMATTER = `---
name: okhp3-my-test-skill
description: too short
produces: A validated output artifact
bp_skill_version: "0.3"
---

# My Test Skill

Body content here.
`;

const MISSING_PRODUCES_FRONTMATTER = `---
name: okhp3-my-test-skill
description: This description is long enough to meet the minimum fifty character requirement here.
bp_skill_version: "0.3"
---

# My Test Skill

Body content here.
`;

const NAME_MISMATCH_FRONTMATTER = `---
name: wrong-name
description: This description is long enough to meet the minimum fifty character requirement here.
produces: A validated output artifact
bp_skill_version: "0.3"
---

# My Test Skill

Body content here.
`;

const INVALID_FRONTMATTER = `---
name: malformed-skill
description: This frontmatter never closes with the required delimiter.

# Malformed Skill

Body content here.
`;

const VALID_LONG_NAME_FRONTMATTER = `---
name: okhp3-this-name-is-way-too-long-for-brand
description: This description is long enough to meet the minimum fifty character requirement here.
produces: A validated output artifact
bp_skill_version: "0.3"
---

# My Test Skill

Body content here.
`;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Create a temp skills/ dir with one skill directory containing the given SKILL.md content. */
function makeSkillsDir(skillId, skillMdContent) {
  const base     = mkdtempSync(join(tmpdir(), 'bpmn-skill-test-'));
  const skillDir = join(base, skillId);
  mkdirSync(skillDir, { recursive: true });
  writeFileSync(join(skillDir, 'SKILL.md'), skillMdContent, 'utf-8');
  return base;
}

/** Create a minimal valid context/ dir (prevents C13 failures from muddying per-skill results). */
function makeEmptyContextDir() {
  const dir = mkdtempSync(join(tmpdir(), 'bpmn-context-test-'));
  // C13 requires at least one .md file with document_type, schema_version (0.2.0),
  // and the keys owner, last_reviewed, applicability (may be empty).
  writeFileSync(join(dir, 'placeholder.md'), `---
document_type: placeholder
schema_version: "0.2.0"
owner: ""
last_reviewed: ""
applicability: ""
---

Placeholder context file for test isolation.
`, 'utf-8');
  return dir;
}

function runValidateSkills(skillsDir, contextDir) {
  const result = spawnSync(process.execPath, [SKILLS_SCRIPT], {
    encoding: 'utf-8',
    env: {
      ...process.env,
      SKILLS_DIR_OVERRIDE:  skillsDir,
      CONTEXT_DIR_OVERRIDE: contextDir,
    },
    timeout: 20_000,
  });
  return {
    exitCode: result.status ?? 1,
    output:   (result.stdout ?? '') + (result.stderr ?? ''),
  };
}

function runValidateAgentSkills(agentSkillsDir) {
  const result = spawnSync(process.execPath, [AGENT_SKILLS_SCRIPT], {
    encoding: 'utf-8',
    env: { ...process.env, AGENT_SKILLS_DIR_OVERRIDE: agentSkillsDir },
    timeout: 20_000,
  });
  return {
    exitCode: result.status ?? 1,
    output:   (result.stdout ?? '') + (result.stderr ?? ''),
  };
}

function runNormalize(targetDir) {
  const result = spawnSync(process.execPath, [NORMALIZE_SCRIPT, '--write'], {
    encoding: 'utf-8',
    env: { ...process.env, SKILL_NORMALIZE_TARGET_OVERRIDE: targetDir },
    timeout: 20_000,
  });
  return {
    exitCode: result.status ?? 1,
    output:   (result.stdout ?? '') + (result.stderr ?? ''),
  };
}

// ── validate-skills.mjs tests ─────────────────────────────────────────────────

test('validate-skills exits 0 for a valid SKILL.md', () => {
  const skillsDir  = makeSkillsDir('okhp3-my-test-skill', VALID_FRONTMATTER);
  const contextDir = makeEmptyContextDir();
  const { exitCode } = runValidateSkills(skillsDir, contextDir);
  assert.equal(exitCode, 0, 'should exit 0 for a fully valid skill');
});

test('validate-skills exits 1 when description is shorter than 50 chars', () => {
  const skillsDir  = makeSkillsDir('okhp3-my-test-skill', SHORT_DESC_FRONTMATTER);
  const contextDir = makeEmptyContextDir();
  const { exitCode, output } = runValidateSkills(skillsDir, contextDir);
  assert.equal(exitCode, 1, 'should exit 1 when description is too short');
  assert.match(output, /✖ .*C4:/);
  assert.equal(output.match(/✖ .* C\d+:/g).length, 1, output);
});

test('validate-skills exits 1 when produces field is missing', () => {
  const skillsDir  = makeSkillsDir('okhp3-my-test-skill', MISSING_PRODUCES_FRONTMATTER);
  const contextDir = makeEmptyContextDir();
  const { exitCode, output } = runValidateSkills(skillsDir, contextDir);
  assert.equal(exitCode, 1, 'should exit 1 when produces is missing');
  assert.match(output, /✖ .*C5:/);
  assert.equal(output.match(/✖ .* C\d+:/g).length, 1, output);
});

test('validate-skills exits 1 when skill name does not match directory', () => {
  const skillsDir  = makeSkillsDir('okhp3-my-test-skill', NAME_MISMATCH_FRONTMATTER);
  const contextDir = makeEmptyContextDir();
  const { exitCode, output } = runValidateSkills(skillsDir, contextDir);
  assert.equal(exitCode, 1, 'should exit 1 when skill name mismatches directory');
  assert.match(output, /✖ .*C3:/);
  assert.equal(output.match(/✖ .* C\d+:/g).length, 1, output);
});

test('validate-skills enforces the okhp3 prefix and directory length contract', () => {
  const prefixDir = makeSkillsDir('my-test-skill', VALID_FRONTMATTER);
  const contextDir = makeEmptyContextDir();
  const prefixResult = runValidateSkills(prefixDir, contextDir);
  assert.equal(prefixResult.exitCode, 1, 'should reject a skill without the okhp3 prefix');
  assert.ok(prefixResult.output.includes('C0'), `failure output should mention C0; got:\n${prefixResult.output}`);

  const longDir = makeSkillsDir('okhp3-this-name-is-way-too-long-for-brand', VALID_LONG_NAME_FRONTMATTER);
  const longResult = runValidateSkills(longDir, contextDir);
  assert.equal(longResult.exitCode, 1, 'should reject a skill directory over the repository length limit');
  assert.ok(longResult.output.includes('C0'), `failure output should mention C0; got:\n${longResult.output}`);
});

test('validate-skills names the required sections that a core skill lacks or leaves empty', () => {
  const contextDir = makeEmptyContextDir();
  const good = readFileSync(resolve(__dirname, '../skills/okhp3-sipoc-generation/SKILL.md'), 'utf-8')
    // The files that the body names are not in the test folder.
    .replace(/`(references|scripts|assets|context)\//g, '`');
  const check = (text) => runValidateSkills(makeSkillsDir('okhp3-sipoc-generation', text), contextDir);

  assert.equal(check(good).exitCode, 0, 'a complete core skill should pass');

  const renamed = check(good.replace('## When NOT to use this skill', '## Limits'));
  assert.equal(renamed.exitCode, 1);
  assert.match(renamed.output, /C12: required sections — Missing: When NOT to use this skill/);

  const inFence = check(good.replace('## Scripts', '```text\n## Scripts\n```'));
  assert.equal(inFence.exitCode, 1, 'a heading in a code sample is not a section');
  assert.match(inFence.output, /Missing: Scripts/);

  const empty = check(good.replace(/(## Purpose\n)[\s\S]*?(?=\n## )/, '$1'));
  assert.equal(empty.exitCode, 1);
  assert.match(empty.output, /C12: required sections — Empty: Purpose/);
});

test('validate-skills leaves the outline of an extension alone', () => {
  const { output } = runValidateSkills(makeSkillsDir('okhp3-my-test-skill', VALID_FRONTMATTER), makeEmptyContextDir());
  assert.doesNotMatch(output, /C12/);
});

test('both validators hold compatibility to the 500 characters that the format allows', () => {
  const withNote = (length) => VALID_FRONTMATTER.replace('\nproduces:', `\ncompatibility: "${'x'.repeat(length)}"\nproduces:`);
  for (const [length, expected] of [[500, 0], [501, 1]]) {
    const dir = makeSkillsDir('okhp3-my-test-skill', withNote(length));
    const core = runValidateSkills(dir, makeEmptyContextDir());
    const agent = runValidateAgentSkills(dir);
    assert.deepEqual([core.exitCode, agent.exitCode], [expected, expected], `${length} characters`);
    if (!expected) continue;
    assert.match(core.output, /✖ .*C4: compatibility/);
    assert.match(agent.output, /frontmatter\.compatibility/);
  }
});

// ── validate-agent-skills.mjs tests ──────────────────────────────────────────

test('validate-agent-skills exits 0 for a valid agent skill', () => {
  const dir = makeSkillsDir('okhp3-my-test-skill', VALID_FRONTMATTER);
  const { exitCode } = runValidateAgentSkills(dir);
  assert.equal(exitCode, 0, 'should exit 0 for a fully valid agent skill');
});

test('validate-agent-skills exits 1 when description is shorter than 50 chars', () => {
  const dir = makeSkillsDir('okhp3-my-test-skill', SHORT_DESC_FRONTMATTER);
  const { exitCode, output } = runValidateAgentSkills(dir);
  assert.equal(exitCode, 1, 'should exit 1 when agent skill description is too short');
  assert.ok(
    output.includes('.agents/skills/okhp3-my-test-skill/SKILL.md — frontmatter.description'),
    `failure output should identify the skill path and rule; got:\n${output}`,
  );
});

test('validate-agent-skills identifies each invalid skill package and failed frontmatter rule', () => {
  const base = mkdtempSync(join(tmpdir(), 'bpmn-multi-skill-test-'));
  const shortDir = join(base, 'short-skill');
  const mismatchDir = join(base, 'mismatch-skill');
  mkdirSync(shortDir, { recursive: true });
  mkdirSync(mismatchDir, { recursive: true });
  writeFileSync(join(shortDir, 'SKILL.md'), SHORT_DESC_FRONTMATTER, 'utf-8');
  writeFileSync(join(mismatchDir, 'SKILL.md'), NAME_MISMATCH_FRONTMATTER, 'utf-8');

  const { exitCode, output } = runValidateAgentSkills(base);

  assert.equal(exitCode, 1, 'should fail when multiple agent skill packages are invalid');
  assert.match(
    output,
    /✖ \.agents\/skills\/short-skill\/SKILL\.md — frontmatter\.description: description must be 50-1024 characters/,
  );
  assert.match(
    output,
    /✖ \.agents\/skills\/mismatch-skill\/SKILL\.md — frontmatter\.name: name must match directory/,
  );
});

test('validate-agent-skills reports the exact path and rule for invalid frontmatter', () => {
  const dir = makeSkillsDir('invalid-frontmatter', INVALID_FRONTMATTER);
  const { exitCode, output } = runValidateAgentSkills(dir);

  assert.equal(exitCode, 1, 'should reject a skill with invalid frontmatter');
  assert.match(
    output,
    /✖ \.agents\/skills\/invalid-frontmatter\/SKILL\.md — frontmatter: missing or invalid frontmatter/,
  );
});

test('validate-agent-skills reports the exact path and rule for a package missing SKILL.md', () => {
  const base = mkdtempSync(join(tmpdir(), 'bpmn-missing-skill-test-'));
  const skillDir = join(base, 'missing-skill');
  mkdirSync(skillDir, { recursive: true });
  writeFileSync(join(skillDir, 'README.md'), 'This package intentionally has no SKILL.md.\n', 'utf-8');

  const { exitCode, output } = runValidateAgentSkills(base);

  assert.equal(exitCode, 1, 'should reject a non-empty package without SKILL.md');
  assert.match(
    output,
    /✖ \.agents\/skills\/missing-skill\/SKILL\.md — SKILL\.md: SKILL\.md is required \(lowercase skill\.md is not portable\)/,
  );
});

// ── Folded-block description regression tests (Task #266) ─────────────────────
// Skills in .agents/skills often use YAML folded-strip form (>-) for
// multi-line descriptions. The parser must handle >, >-, >+, |, |-, |+
// and measure the joined content — not the 2-char indicator literal.

const FOLDED_STRIP_FRONTMATTER = `---
name: my-test-skill
description: >-
  Build, audit, and improve OpenAI Custom GPTs with production-grade methodology.
  Use this skill when the user asks to create, configure, test, evaluate, audit,
  improve, troubleshoot, compare, document, or package a Custom GPT or reusable
  ChatGPT workflow.
license: MIT
metadata:
  version: "1.0.0"
  author: "Test Author"
---

# My Test Skill

Body content here.
`;

const LITERAL_STRIP_FRONTMATTER = `---
name: my-test-skill
description: |-
  Build, audit, and improve OpenAI Custom GPTs with production-grade methodology.
  Use this skill when the user asks to create, configure, test, or package a
  Custom GPT or reusable ChatGPT workflow. Also use it for GPT Builder instructions.
license: MIT
metadata:
  version: "1.0.0"
  author: "Test Author"
---

# My Test Skill

Body content here.
`;

const FOLDED_KEEP_FRONTMATTER = `---
name: my-test-skill
description: >+
  Build, audit, and improve OpenAI Custom GPTs with production-grade methodology.
  Use this skill when the user asks to create, configure, test, or package a
  Custom GPT or reusable ChatGPT workflow. Also use for GPT Builder instructions.
license: MIT
metadata:
  version: "1.0.0"
  author: "Test Author"
---

# My Test Skill

Body content here.
`;

test('validate-agent-skills exits 0 for a skill with folded-strip (>-) description', () => {
  // Regression for Task #266: >- was previously parsed as the 2-char literal ">-"
  // instead of the joined multi-line content, causing a spurious description-length failure.
  const dir = makeSkillsDir('my-test-skill', FOLDED_STRIP_FRONTMATTER);
  const { exitCode, output } = runValidateAgentSkills(dir);
  assert.equal(
    exitCode, 0,
    `>- folded-strip description should pass length check; got:\n${output}`,
  );
});

test('validate-agent-skills exits 0 for a skill with literal-strip (|-) description', () => {
  const dir = makeSkillsDir('my-test-skill', LITERAL_STRIP_FRONTMATTER);
  const { exitCode, output } = runValidateAgentSkills(dir);
  assert.equal(
    exitCode, 0,
    `|- literal-strip description should pass length check; got:\n${output}`,
  );
});

test('validate-agent-skills exits 0 for a skill with folded-keep (>+) description', () => {
  const dir = makeSkillsDir('my-test-skill', FOLDED_KEEP_FRONTMATTER);
  const { exitCode, output } = runValidateAgentSkills(dir);
  assert.equal(
    exitCode, 0,
    `>+ folded-keep description should pass length check; got:\n${output}`,
  );
});

test('validate-agent-skills exits 1 when a folded-strip (>-) description is too short', () => {
  // The parser must measure the joined content length, not skip the check for folded forms.
  const shortFolded = `---
name: my-test-skill
description: >-
  Too short.
license: MIT
metadata:
  version: "1.0.0"
  author: "Test Author"
---

# My Test Skill

Body content here.
`;
  const dir = makeSkillsDir('my-test-skill', shortFolded);
  const { exitCode, output } = runValidateAgentSkills(dir);
  assert.equal(
    exitCode, 1,
    `>- description shorter than 50 chars should still fail; got:\n${output}`,
  );
  assert.ok(
    output.toLowerCase().includes('description'),
    `failure output should mention description; got:\n${output}`,
  );
});

test('normalize-skill-frontmatter round-trips a folded-strip (>-) description', () => {
  const originalDescription =
    'Build, audit, and improve OpenAI Custom GPTs with production-grade methodology. ' +
    'Use this skill when the user asks to create, configure, test, or package a Custom GPT.';
  const folded = `---
name: my-test-skill
description: >-
  Build, audit, and improve OpenAI Custom GPTs with production-grade methodology.
  Use this skill when the user asks to create, configure, test, or package a Custom GPT.
license: MIT
allowed-tools: Read Grep
---

# Preserve this body

The body must remain intact after normalization.
`;
  const dir = makeSkillsDir('my-test-skill', folded);
  const { exitCode, output } = runNormalize(dir);
  assert.equal(exitCode, 0, `normalization should succeed; got:\n${output}`);

  const normalized = readFileSync(join(dir, 'my-test-skill', 'SKILL.md'), 'utf-8');
  assert.match(normalized, /^description: "/m, 'description should be serialized as a quoted scalar');
  assert.equal(
    parseSkillFrontmatter(normalized)?.fields.description,
    originalDescription,
    'normalization must preserve the joined folded description',
  );
  assert.equal(parseSkillFrontmatter(normalized)?.fields['allowed-tools'], 'Read Grep', 'the limit on tools must stay');
  assert.match(
    normalized,
    /# Preserve this body\n\nThe body must remain intact after normalization\./,
    'normalization must preserve the skill body',
  );
});

test('normalize-skill-frontmatter is idempotent on a normalized fixture', () => {
  const dir = makeSkillsDir('my-test-skill', FOLDED_STRIP_FRONTMATTER);
  const skillFile = join(dir, 'my-test-skill', 'SKILL.md');

  const firstRun = runNormalize(dir);
  assert.equal(firstRun.exitCode, 0, `first normalization should succeed; got:\n${firstRun.output}`);
  assert.match(firstRun.output, /1 skill file\(s\) scanned; 1 would change\./);

  const normalizedBytes = readFileSync(skillFile);
  const secondRun = runNormalize(dir);
  assert.equal(secondRun.exitCode, 0, `second normalization should succeed; got:\n${secondRun.output}`);
  assert.match(secondRun.output, /1 skill file\(s\) scanned; 0 would change\./);
  assert.deepEqual(
    readFileSync(skillFile),
    normalizedBytes,
    'a second normalization must leave the file byte-for-byte unchanged',
  );
});

test('normalize-skill-frontmatter round-trips a literal-strip (|-) description', () => {
  const originalDescription =
    'Build, audit, and improve OpenAI Custom GPTs with production-grade methodology. ' +
    'Use this skill when the user asks to create, configure, test, or package a Custom GPT or reusable ' +
    'ChatGPT workflow. Also use it for GPT Builder instructions.';
  const dir = makeSkillsDir('my-test-skill', LITERAL_STRIP_FRONTMATTER);
  const { exitCode, output } = runNormalize(dir);
  assert.equal(exitCode, 0, `normalization should succeed; got:\n${output}`);

  const normalized = readFileSync(join(dir, 'my-test-skill', 'SKILL.md'), 'utf-8');
  assert.equal(
    parseSkillFrontmatter(normalized)?.fields.description,
    originalDescription,
    'normalization must preserve literal line breaks in the description',
  );
  assert.match(
    normalized,
    /# My Test Skill\n\nBody content here\./,
    'normalization must preserve the skill body',
  );
});

test('normalize-skill-frontmatter round-trips a folded-keep (>+) description', () => {
  const originalDescription =
    'Build, audit, and improve OpenAI Custom GPTs with production-grade methodology. ' +
    'Use this skill when the user asks to create, configure, test, or package a Custom GPT or reusable ' +
    'ChatGPT workflow. Also use for GPT Builder instructions.';
  const dir = makeSkillsDir('my-test-skill', FOLDED_KEEP_FRONTMATTER);
  const { exitCode, output } = runNormalize(dir);
  assert.equal(exitCode, 0, `normalization should succeed; got:\n${output}`);

  const normalized = readFileSync(join(dir, 'my-test-skill', 'SKILL.md'), 'utf-8');
  assert.equal(
    parseSkillFrontmatter(normalized)?.fields.description,
    originalDescription,
    'normalization must preserve the joined folded-keep description',
  );
  assert.match(
    normalized,
    /# My Test Skill\n\nBody content here\./,
    'normalization must preserve the skill body',
  );
});

test('normalize-skill-frontmatter preserves metadata-bearing frontmatter', () => {
  const metadataBearing = `---
name: my-test-skill
description: >-
  Build, audit, and improve OpenAI Custom GPTs with production-grade methodology.
  Use this skill when the user asks to create, configure, test, or package a Custom GPT.
license: MIT
metadata:
  version: "1.0.0"
  author: "Test Author"
---

# Metadata body

Metadata and body must both remain intact.
`;
  const dir = makeSkillsDir('my-test-skill', metadataBearing);
  const { exitCode, output } = runNormalize(dir);
  assert.equal(exitCode, 0, `normalization should succeed; got:\n${output}`);

  const normalized = readFileSync(join(dir, 'my-test-skill', 'SKILL.md'), 'utf-8');
  const parsed = parseSkillFrontmatter(normalized);
  assert.deepEqual(
    parsed?.metadata,
    { version: '1.0.0', author: 'Test Author' },
    'normalization must preserve metadata keys and values',
  );
  assert.equal(parsed?.fields.license, 'MIT', 'normalization must preserve license');
  assert.match(
    normalized,
    /# Metadata body\n\nMetadata and body must both remain intact\./,
    'normalization must preserve the skill body',
  );
});

test('run-eval-suite fails when a category could not be run', () => {
  const run = manifest => {
    const root = mkdtempSync(join(tmpdir(), 'evals-'));
    mkdirSync(join(root, 'broken'));
    if (manifest !== undefined) writeFileSync(join(root, 'broken', 'manifest.json'), manifest);
    return spawnSync(process.execPath, [resolve(__dirname, 'run-eval-suite.mjs')], {
      encoding: 'utf8',
      env: { ...process.env, EVALS_DIR_OVERRIDE: root },
    });
  };
  for (const manifest of [undefined, '{ not json', '{ "fixtures": [] }']) {
    const { status, stdout } = run(manifest);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /broken.*not run/);
  }
});
