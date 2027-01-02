#!/usr/bin/env node
/**
 * validate-content.test.mjs
 *
 * Verifies that validate-content.mjs:
 *   - exits 0 when all content claims match canonical sources
 *   - exits 1 (with an informative message) when the test-count claim is stale
 *   - exits 1 when content-canon.json testCount disagrees with checklist
 *   - exits 1 when a Mermaid version citation is wrong (version-checklist.md)
 *   - exits 1 when a Mermaid version citation is wrong (capability-ledger.md)
 *   - exits 1 when a plugin version citation is wrong (version-checklist.md)
 *   - exits 1 when a page or the README states a wrong number of skills
 *   - exits 1 when a required file is missing from the scan set
 *
 * The tests inject stale content via environment-variable overrides rather
 * than touching the real committed files.
 *
 * Run:  node --test scripts/validate-content.test.mjs
 *       pnpm run check:content:test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT      = resolve(__dirname, '..');

const VALIDATOR        = resolve(__dirname, 'validate-content.mjs');
const REAL_CHECKLIST   = resolve(ROOT, 'app/docs/release-checklist.md');
const REAL_CANON       = resolve(ROOT, 'scripts/content-canon.json');
const REAL_VERSION_DOC = resolve(ROOT, 'docs/version-checklist.md');
const REAL_LEDGER      = resolve(ROOT, 'docs/capability-ledger.md');
const REAL_HOME        = resolve(ROOT, 'app/src/pages/Home.tsx');
const REAL_AGENT_SKILLS = resolve(ROOT, 'app/src/pages/AgentSkills.tsx');
const REAL_README      = resolve(ROOT, 'README.md');

/** Write content to a unique temp file and return its path. */
function writeTmp(content, ext = '.md') {
  const p = join(tmpdir(), `bpmn-content-test-${randomBytes(6).toString('hex')}${ext}`);
  writeFileSync(p, content, 'utf-8');
  return p;
}

/** Path to a guaranteed non-existent file (for missing-file tests). */
function nonExistentPath() {
  return join(tmpdir(), `bpmn-missing-${randomBytes(6).toString('hex')}.md`);
}

/** Run validate-content.mjs with optional env-var overrides. */
function runValidator(env = {}) {
  const result = spawnSync(process.execPath, [VALIDATOR], {
    encoding: 'utf-8',
    env: { ...process.env, ...env },
    timeout: 15_000,
  });
  return {
    exitCode: result.status ?? 1,
    output:   (result.stdout ?? '') + (result.stderr ?? ''),
  };
}

// ─── Baseline: clean run ──────────────────────────────────────────────────────

test('validate-content exits 0 when all claims match canonical sources', () => {
  const { exitCode, output } = runValidator();
  assert.equal(exitCode, 0, `expected exit 0; output:\n${output}`);
  assert.ok(output.includes('OK'), `output should contain OK; got:\n${output}`);
});

// ─── Check 1: Test count ──────────────────────────────────────────────────────

test('validate-content exits 1 when test count in release-checklist is stale', () => {
  const canon      = JSON.parse(readFileSync(REAL_CANON, 'utf-8'));
  const staleCount = canon.testCount + 999;
  const realContent = readFileSync(REAL_CHECKLIST, 'utf-8');

  const staleContent = realContent.replace(
    /(\d{3,4})\s+as of (\d{4}-\d{2}-\d{2})/,
    `${staleCount} as of $2`,
  );
  const stalePath = writeTmp(staleContent, '.md');

  const { exitCode, output } = runValidator({ CONTENT_CHECKLIST_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for stale test count; output:\n${output}`);
  assert.ok(
    output.toLowerCase().includes('test-count') ||
    output.toLowerCase().includes('fail'),
    `output should mention test-count or fail; got:\n${output}`,
  );
});

test('validate-content exits 1 when content-canon.json testCount disagrees with checklist', () => {
  const realCanon  = JSON.parse(readFileSync(REAL_CANON, 'utf-8'));
  const staleCanon = { ...realCanon, testCount: realCanon.testCount + 999 };
  const staleCanonPath = writeTmp(JSON.stringify(staleCanon, null, 2), '.json');

  const { exitCode, output } = runValidator({ CONTENT_CANON_OVERRIDE: staleCanonPath });

  assert.equal(exitCode, 1, `expected exit 1 when canon disagrees; output:\n${output}`);
  assert.ok(
    output.toLowerCase().includes('test-count') ||
    output.toLowerCase().includes('fail'),
    `output should mention test-count or fail; got:\n${output}`,
  );
});

// ─── Check 2: Mermaid version citation ───────────────────────────────────────

test('validate-content exits 1 when a mermaid citation is stale in version-checklist.md', () => {
  const realContent = readFileSync(REAL_VERSION_DOC, 'utf-8');

  assert.ok(
    /mermaid@\d+\.\d+\.\d+/.test(realContent),
    'docs/version-checklist.md should contain a mermaid@X.Y.Z citation',
  );

  const staleContent = realContent.replace(/mermaid@(\d+\.\d+\.\d+)/, 'mermaid@0.0.0-stale');
  const stalePath    = writeTmp(staleContent, '.md');

  const { exitCode, output } = runValidator({ CONTENT_VERSION_DOC_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for stale mermaid version; output:\n${output}`);
  assert.ok(
    output.toLowerCase().includes('mermaid@') || output.toLowerCase().includes('fail'),
    `output should mention mermaid@; got:\n${output}`,
  );
});

test('validate-content exits 1 when a mermaid citation is stale in capability-ledger.md', () => {
  const realContent = readFileSync(REAL_LEDGER, 'utf-8');

  // If the ledger has no mermaid@ citation currently, inject one to prove the check fires.
  const hasCitation = /mermaid@\d+\.\d+\.\d+/.test(realContent);
  const testContent = hasCitation
    ? realContent.replace(/mermaid@(\d+\.\d+\.\d+)/, 'mermaid@0.0.0-stale')
    : realContent + '\nmermaid@0.0.0-stale cited here for test purposes\n';

  const stalePath = writeTmp(testContent, '.md');

  const { exitCode, output } = runValidator({ CONTENT_LEDGER_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for stale mermaid in ledger; output:\n${output}`);
  assert.ok(
    output.toLowerCase().includes('mermaid@') || output.toLowerCase().includes('fail'),
    `output should mention mermaid@; got:\n${output}`,
  );
});

// ─── Check 3: Plugin version citation ────────────────────────────────────────

test('validate-content exits 1 when a plugin version citation is stale in version-checklist.md', () => {
  const realContent = readFileSync(REAL_VERSION_DOC, 'utf-8');
  const staleContent = realContent.replace(
    /@okhp3\/mermaid-diagram-bpmn@(\d+\.\d+\.\d+)/,
    '@okhp3/mermaid-diagram-bpmn@0.0.0-stale',
  );
  const stalePath = writeTmp(staleContent, '.md');

  const { exitCode, output } = runValidator({ CONTENT_VERSION_DOC_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for stale plugin version; output:\n${output}`);
  assert.ok(
    output.toLowerCase().includes('mermaid-diagram-bpmn') || output.toLowerCase().includes('fail'),
    `output should mention plugin citation; got:\n${output}`,
  );
});

test('validate-content exits 1 when a plugin version citation is stale in capability-ledger.md', () => {
  const realContent = readFileSync(REAL_LEDGER, 'utf-8');

  assert.ok(
    /@okhp3\/mermaid-diagram-bpmn@\d+\.\d+\.\d+/.test(realContent),
    'docs/capability-ledger.md should contain an @okhp3/mermaid-diagram-bpmn@X.Y.Z citation',
  );

  const staleContent = realContent.replace(
    /@okhp3\/mermaid-diagram-bpmn@(\d+\.\d+\.\d+)/,
    '@okhp3/mermaid-diagram-bpmn@0.0.0-stale',
  );
  const stalePath = writeTmp(staleContent, '.md');

  const { exitCode, output } = runValidator({ CONTENT_LEDGER_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for stale plugin in ledger; output:\n${output}`);
  assert.ok(
    output.toLowerCase().includes('mermaid-diagram-bpmn') || output.toLowerCase().includes('fail'),
    `output should mention plugin citation; got:\n${output}`,
  );
});

// ─── Required-file enforcement ────────────────────────────────────────────────

test('validate-content exits 1 when the capability ledger is missing', () => {
  const { exitCode, output } = runValidator({
    CONTENT_LEDGER_OVERRIDE: nonExistentPath(),
  });

  assert.equal(exitCode, 1, `expected exit 1 for missing ledger; output:\n${output}`);
  assert.ok(
    output.toLowerCase().includes('not found') ||
    output.toLowerCase().includes('missing') ||
    output.toLowerCase().includes('fail'),
    `output should mention missing/not found; got:\n${output}`,
  );
});

// ─── Check 4: Banned claims ───────────────────────────────────────────────────

test('validate-content exits 1 when Home.tsx contains the retired "Zero implement" phrase', () => {
  // Inject the retired BABOK uniqueness claim into a copy of Home.tsx.
  const realContent = readFileSync(REAL_HOME, 'utf-8');
  const staleContent = realContent +
    '\n// INJECTED FOR TEST: Zero implement a BABOK knowledge area\n';
  const stalePath = writeTmp(staleContent, '.tsx');

  const { exitCode, output } = runValidator({ CONTENT_HOME_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for banned phrase "Zero implement"; output:\n${output}`);
  assert.ok(
    output.includes('Zero implement') || output.toLowerCase().includes('fail'),
    `output should mention the banned phrase; got:\n${output}`,
  );
});

test('validate-content emits a GitHub annotation with file and line when enabled', () => {
  const realContent = readFileSync(REAL_HOME, 'utf-8');
  const stalePath = writeTmp(
    `${realContent}\n// INJECTED FOR TEST: Zero implement a BABOK knowledge area\n`,
    '.tsx',
  );

  const { exitCode, output } = runValidator({
    CONTENT_HOME_OVERRIDE: stalePath,
    VALIDATE_CONTENT_GITHUB_ANNOTATIONS: 'true',
  });

  assert.equal(exitCode, 1, `expected exit 1 for banned phrase; output:\n${output}`);
  assert.match(
    output,
    /::error file=app\/src\/pages\/Home\.tsx \(override\),line=\d+::.*Zero implement/,
  );
  assert.match(output, /retired claim phrase "Zero implement"/);
});

test('validate-content annotates stale Mermaid citations with the logical source line', () => {
  const realContent = readFileSync(REAL_VERSION_DOC, 'utf-8');
  const injectedLine = 'mermaid@0.0.0-stale cited here for annotation testing';
  const staleContent = `${realContent.trimEnd()}\n${injectedLine}\n`;
  const expectedLine = staleContent.split('\n').length - 1;
  const stalePath = writeTmp(staleContent, '.md');

  const { exitCode, output } = runValidator({
    CONTENT_VERSION_DOC_OVERRIDE: stalePath,
    VALIDATE_CONTENT_GITHUB_ANNOTATIONS: 'true',
  });

  assert.equal(exitCode, 1, `expected exit 1 for stale mermaid version; output:\n${output}`);
  assert.match(
    output,
    new RegExp(
      `::error file=docs/version-checklist\\.md \\(override\\),line=${expectedLine}::.*mermaid@0\\.0\\.0`,
    ),
  );
  assert.match(
    output,
    /Update the citation or the target constant\./,
    'local Mermaid remediation guidance must remain available',
  );
});

test('validate-content annotates stale plugin citations with the logical source line', () => {
  const realContent = readFileSync(REAL_VERSION_DOC, 'utf-8');
  const injectedLine =
    '@okhp3/mermaid-diagram-bpmn@0.0.0-stale cited here for annotation testing';
  const staleContent = `${realContent.trimEnd()}\n${injectedLine}\n`;
  const expectedLine = staleContent.split('\n').length - 1;
  const stalePath = writeTmp(staleContent, '.md');

  const { exitCode, output } = runValidator({
    CONTENT_VERSION_DOC_OVERRIDE: stalePath,
    VALIDATE_CONTENT_GITHUB_ANNOTATIONS: 'true',
  });

  assert.equal(exitCode, 1, `expected exit 1 for stale plugin version; output:\n${output}`);
  assert.match(
    output,
    new RegExp(
      `::error file=docs/version-checklist\\.md \\(override\\),line=${expectedLine}::.*` +
        `@okhp3/mermaid-diagram-bpmn@0\\.0\\.0`,
    ),
  );
  assert.match(
    output,
    /Update the citation or bump the package version\./,
    'local plugin remediation guidance must remain available',
  );
});

function assertCitationAnnotation({
  sourcePath,
  overrideKey,
  sourceLabel,
  injectedLine,
  staleCitation,
  remediation,
}) {
  const realContent = readFileSync(sourcePath, 'utf-8');
  const staleContent = `${realContent.trimEnd()}\n${injectedLine}\n`;
  const expectedLine = staleContent.split('\n').length - 1;
  const stalePath = writeTmp(staleContent, '.md');

  const { exitCode, output } = runValidator({
    [overrideKey]: stalePath,
    VALIDATE_CONTENT_GITHUB_ANNOTATIONS: 'true',
  });

  assert.equal(exitCode, 1, `expected exit 1 for stale citation; output:\n${output}`);
  const annotationPrefix =
    `::error file=${sourceLabel} (override),line=${expectedLine}::`;
  const annotation = output
    .split(/\r?\n/)
    .find((line) => line.startsWith(annotationPrefix));

  assert.ok(
    annotation,
    `expected annotation for ${sourceLabel} at line ${expectedLine}; output:\n${output}`,
  );
  assert.ok(
    annotation.includes(staleCitation),
    `annotation should identify ${staleCitation}; got:\n${annotation}`,
  );
  assert.ok(
    annotation.includes(remediation),
    `annotation should include remediation "${remediation}"; got:\n${annotation}`,
  );
}

test('validate-content annotates stale Mermaid citations in capability-ledger.md', () => {
  assertCitationAnnotation({
    sourcePath: REAL_LEDGER,
    overrideKey: 'CONTENT_LEDGER_OVERRIDE',
    sourceLabel: 'docs/capability-ledger.md',
    injectedLine: 'mermaid@0.0.0 cited here for annotation testing',
    staleCitation: 'mermaid@0.0.0',
    remediation: 'Update the citation or the target constant.',
  });
});

test('validate-content annotates stale plugin citations in capability-ledger.md', () => {
  assertCitationAnnotation({
    sourcePath: REAL_LEDGER,
    overrideKey: 'CONTENT_LEDGER_OVERRIDE',
    sourceLabel: 'docs/capability-ledger.md',
    injectedLine:
      '@okhp3/mermaid-diagram-bpmn@0.0.0 cited here for annotation testing',
    staleCitation: '@okhp3/mermaid-diagram-bpmn@0.0.0',
    remediation: 'Update the citation or bump the package version.',
  });
});

test('validate-content annotates stale Mermaid citations in README.md', () => {
  assertCitationAnnotation({
    sourcePath: REAL_README,
    overrideKey: 'CONTENT_README_OVERRIDE',
    sourceLabel: 'README.md',
    injectedLine: 'mermaid@0.0.0 cited here for annotation testing',
    staleCitation: 'mermaid@0.0.0',
    remediation: 'Update the citation or the target constant.',
  });
});

test('validate-content annotates stale plugin citations in README.md', () => {
  assertCitationAnnotation({
    sourcePath: REAL_README,
    overrideKey: 'CONTENT_README_OVERRIDE',
    sourceLabel: 'README.md',
    injectedLine:
      '@okhp3/mermaid-diagram-bpmn@0.0.0 cited here for annotation testing',
    staleCitation: '@okhp3/mermaid-diagram-bpmn@0.0.0',
    remediation: 'Update the citation or bump the package version.',
  });
});

test('validate-content exits 1 when Home.tsx contains the stale "89,000+" ecosystem figure', () => {
  const realContent = readFileSync(REAL_HOME, 'utf-8');
  const staleContent = realContent +
    '\n// INJECTED FOR TEST: 89,000+ skills on agentskills.io\n';
  const stalePath = writeTmp(staleContent, '.tsx');

  const { exitCode, output } = runValidator({ CONTENT_HOME_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for stale figure "89,000+"; output:\n${output}`);
  assert.ok(
    output.includes('89,000+') || output.toLowerCase().includes('fail'),
    `output should mention the banned phrase; got:\n${output}`,
  );
});

test('validate-content exits 1 when AgentSkills.tsx contains the retired "Zero implement" phrase', () => {
  const realContent = readFileSync(REAL_AGENT_SKILLS, 'utf-8');
  const staleContent = realContent +
    '\n// INJECTED FOR TEST: Zero implement a BABOK knowledge area\n';
  const stalePath = writeTmp(staleContent, '.tsx');

  const { exitCode, output } = runValidator({ CONTENT_AGENT_SKILLS_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for banned phrase in AgentSkills.tsx; output:\n${output}`);
  assert.ok(
    output.includes('Zero implement') || output.toLowerCase().includes('fail'),
    `output should mention the banned phrase; got:\n${output}`,
  );
});

test('validate-content exits 1 when README.md contains a retired claim', () => {
  const realContent = readFileSync(REAL_README, 'utf-8');
  const staleContent = realContent +
    '\n<!-- INJECTED FOR TEST: Zero implement a BABOK knowledge area -->\n';
  const stalePath = writeTmp(staleContent, '.md');

  const { exitCode, output } = runValidator({ CONTENT_README_OVERRIDE: stalePath });

  assert.equal(exitCode, 1, `expected exit 1 for banned phrase in README.md; output:\n${output}`);
  assert.ok(
    output.includes('Zero implement') || output.toLowerCase().includes('fail'),
    `output should mention the banned phrase; got:\n${output}`,
  );
});

test('validate-content exits 1 when Home.tsx source file is missing from banned-claims scan', () => {
  const { exitCode, output } = runValidator({
    CONTENT_HOME_OVERRIDE: nonExistentPath(),
  });

  assert.equal(exitCode, 1, `expected exit 1 for missing Home.tsx; output:\n${output}`);
  assert.ok(
    output.toLowerCase().includes('not found') ||
    output.toLowerCase().includes('missing') ||
    output.toLowerCase().includes('fail'),
    `output should mention missing/not found; got:\n${output}`,
  );
});

test('validate-content exits 1 when Home.tsx contains the retired "first standards-conformant" uniqueness claim', () => {
  // Checks both the exact casing used in docs/promotion-strategy.md and a
  // capitalised variant to confirm the comparison is case-insensitive.
  const realContent = readFileSync(REAL_HOME, 'utf-8');

  // Lowercase variant (as it appears in the promotion-strategy retirement note)
  const staleContentLower = realContent +
    '\n// INJECTED FOR TEST: BP-SKILL is the first standards-conformant skill suite\n';
  const stalePathLower = writeTmp(staleContentLower, '.tsx');

  const { exitCode: exitLower, output: outputLower } =
    runValidator({ CONTENT_HOME_OVERRIDE: stalePathLower });

  assert.equal(exitLower, 1,
    `expected exit 1 for "first standards-conformant" (lowercase); output:\n${outputLower}`);
  assert.ok(
    outputLower.toLowerCase().includes('first standards-conformant') ||
    outputLower.toLowerCase().includes('fail'),
    `output should mention the banned phrase; got:\n${outputLower}`,
  );

  // Capitalised variant — confirms case-insensitive matching
  const staleContentCaps = realContent +
    '\n// INJECTED FOR TEST: BP-SKILL is the First Standards-Conformant skill suite\n';
  const stalePathCaps = writeTmp(staleContentCaps, '.tsx');

  const { exitCode: exitCaps, output: outputCaps } =
    runValidator({ CONTENT_HOME_OVERRIDE: stalePathCaps });

  assert.equal(exitCaps, 1,
    `expected exit 1 for "First Standards-Conformant" (caps); output:\n${outputCaps}`);
  assert.ok(
    outputCaps.toLowerCase().includes('first standards-conformant') ||
    outputCaps.toLowerCase().includes('fail'),
    `output should mention the banned phrase; got:\n${outputCaps}`,
  );
});

test('validate-content exits 1 when a page or the README states a wrong number of skills', () => {
  const cases = [
    ['CONTENT_HOME_OVERRIDE', REAL_HOME, 'app/src/pages/Home.tsx', 'Browse the 14 Skills'],
    ['CONTENT_README_OVERRIDE', REAL_README, 'README.md', 'a 16-skill suite'],
    ['CONTENT_AGENT_SKILLS_OVERRIDE', REAL_AGENT_SKILLS, 'app/src/pages/AgentSkills.tsx', '16 portable\n  agent skills'],
  ];
  for (const [key, real, file, claim] of cases) {
    const source = readFileSync(real, 'utf-8');
    const { exitCode, output } = runValidator({ [key]: writeTmp(`${source}\n${claim}\n`) });
    assert.equal(exitCode, 1, claim);
    assert.ok(output.includes(`${file}:${source.split('\n').length + 1} `), output);
  }
  // A part of the suite is not a claim about its size.
  const { exitCode, output } = runValidator({
    CONTENT_README_OVERRIDE: writeTmp(`${readFileSync(REAL_README, 'utf-8')}\nThe first 4 skills\n`),
  });
  assert.equal(exitCode, 0, output);
});

test('a legacy npm version cannot masquerade as the current source pair', () => {
  const old = readFileSync(REAL_VERSION_DOC, 'utf-8').replace(
    /Current source pair .*?@okhp3\/mermaid-diagram-bpmn@\d+\.\d+\.\d+/,
    'Current source pair @okhp3/mermaid-diagram-bpmn@0.1.1',
  );
  const { exitCode } = runValidator({ CONTENT_VERSION_DOC_OVERRIDE: writeTmp(old, '.md') });
  assert.equal(exitCode, 1);
});
