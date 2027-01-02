#!/usr/bin/env node
/**
 * validate-content.mjs
 *
 * Content-drift validator for BPMN for Mermaid.
 *
 * Detects divergence between public-facing documentation claims and the
 * canonical values that live in checked source files, emitting a clear
 * failure message (file:line) for each offending claim.
 *
 * Checks
 * ──────
 *   1. TEST COUNT       — "N as of YYYY-MM-DD" in release-checklist.md must
 *                         match scripts/content-canon.json testCount. The
 *                         separate check-test-count.mjs step compares that
 *                         canonical value with the latest Vitest result.
 *   2. MERMAID VERSION  — every "mermaid@X.Y.Z" citation in public doc files
 *                         must equal MERMAID_VERSION_TARGET in bpmn-plugin.ts.
 *   3. PLUGIN VERSION   — every "@okhp3/mermaid-diagram-bpmn@X.Y.Z" citation
 *                         in public doc files must equal the version field in
 *                         lib/bpmn-plugin/package.json.
 *   4. BANNED CLAIMS    — retired phrases must not come back.
 *   5. SKILL COUNT      — a number from 10 to 99, or "fifteen", right before "skills" in the
 *                         site, README, guides and llms.txt must equal the number of skills
 *                         in app/src/data/skills-registry.ts.
 *
 * Intentionally excluded files (changelog / historical decision records)
 * ──────────────────────────────────────────────────────────────────────
 *   app/docs/decisions.md     — records the plugin version that was current
 *   app/docs/as-built-prd.md  — at the time of each decision/build; those
 *                               historical @X.Y.Z strings are correct and
 *                               must not be updated to the latest version.
 *
 * Usage (from workspace root)
 * ───────────────────────────
 *   node scripts/validate-content.mjs          # exits 0 = clean, 1 = drift
 *   pnpm run check:content                     # same, via package.json script
 *
 * Environment-variable overrides (used by validate-content.test.mjs)
 * ──────────────────────────────────────────────────────────────────
 *   CONTENT_CANON_OVERRIDE        — alternative path for content-canon.json
 *   CONTENT_CHECKLIST_OVERRIDE    — alternative path for release-checklist.md
 *   CONTENT_VERSION_DOC_OVERRIDE  — alternative path for docs/version-checklist.md
 *   CONTENT_LEDGER_OVERRIDE       — alternative path for docs/capability-ledger.md
 *   CONTENT_HOME_OVERRIDE         — alternative path for app/src/pages/Home.tsx
 *   CONTENT_AGENT_SKILLS_OVERRIDE — alternative path for app/src/pages/AgentSkills.tsx
 *   CONTENT_README_OVERRIDE       — alternative path for README.md
 *   CONTENT_PROMOTION_OVERRIDE    — alternative path for docs/promotion-strategy.md
 *   CONTENT_ROADMAP_OVERRIDE      — alternative path for app/docs/roadmap.md
 *
 * HOW TO FIX FAILURES
 * ───────────────────
 *   Test count:    bump scripts/content-canon.json testCount + testCountUpdated,
 *                  then update the matching claim in app/docs/release-checklist.md.
 *   Mermaid ver:   update the citation in the flagged doc to match
 *                  MERMAID_VERSION_TARGET in app/src/lib/bpmn-plugin.ts.
 *   Plugin ver:    update the citation in the flagged doc to match
 *                  the version in lib/bpmn-plugin/package.json.
 *   Skill count:   correct the number in the flagged line. Small numbers, such as "4 skills",
 *                  are parts of the suite and are not checked.
 *   Banned claim:  remove the flagged phrase from the source file and replace it
 *                  with approved differentiation copy (see docs/strategy.md
 *                  §BP-SKILL positioning). Do NOT add new entries to BANNED_CLAIMS
 *                  without also adding a matching test case in validate-content.test.mjs.
 */

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SKILLS } from '../app/src/data/skills-registry.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT      = resolve(__dirname, '..');

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Read a file, failing loudly if it does not exist.
 * All primary scan sources are required — missing files indicate a repo
 * structural problem that must not be silently ignored.
 */
function readRequired(abs, label) {
  if (!existsSync(abs)) {
    console.error(
      `[validate-content] FAIL: required file not found: ${label}\n` +
      `  Resolved to: ${abs}\n` +
      `  If this file was intentionally removed, update the source list in validate-content.mjs.`,
    );
    process.exit(1);
  }
  return readFileSync(abs, 'utf-8');
}

function readJson(abs, label) {
  return JSON.parse(readRequired(abs, label));
}

/**
 * Find every occurrence of `pattern` (with one capture group) in `text`.
 * Returns [{ value, line }] — line is 1-based.
 */
function findAll(text, pattern) {
  const hits  = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const re = new RegExp(pattern.source, 'g');
    let m;
    while ((m = re.exec(lines[i])) !== null) {
      hits.push({ value: m[1], line: i + 1 });
    }
  }
  return hits;
}

// ── File paths (override-aware) ───────────────────────────────────────────────

const CANON_PATH        = process.env.CONTENT_CANON_OVERRIDE
  ?? resolve(ROOT, 'scripts/content-canon.json');
const CHECKLIST_PATH    = process.env.CONTENT_CHECKLIST_OVERRIDE
  ?? resolve(ROOT, 'app/docs/release-checklist.md');
const VERSION_DOC_PATH  = process.env.CONTENT_VERSION_DOC_OVERRIDE
  ?? resolve(ROOT, 'docs/version-checklist.md');
const LEDGER_PATH       = process.env.CONTENT_LEDGER_OVERRIDE
  ?? resolve(ROOT, 'docs/capability-ledger.md');
const HOME_PATH         = process.env.CONTENT_HOME_OVERRIDE
  ?? resolve(ROOT, 'app/src/pages/Home.tsx');
const AGENT_SKILLS_PATH = process.env.CONTENT_AGENT_SKILLS_OVERRIDE
  ?? resolve(ROOT, 'app/src/pages/AgentSkills.tsx');
const README_PATH       = process.env.CONTENT_README_OVERRIDE
  ?? resolve(ROOT, 'README.md');
const PROMOTION_PATH    = process.env.CONTENT_PROMOTION_OVERRIDE
  ?? resolve(ROOT, 'docs/promotion-strategy.md');
const ROADMAP_PATH      = process.env.CONTENT_ROADMAP_OVERRIDE
  ?? resolve(ROOT, 'app/docs/roadmap.md');
const PLUGIN_SRC_PATH   = resolve(ROOT, 'app/src/lib/bpmn-plugin.ts');
const PLUGIN_PKG_PATH   = resolve(ROOT, 'lib/bpmn-plugin/package.json');

// Labels for error messages (show logical name when an override is active)
function label(envKey, defaultPath) {
  return process.env[envKey] ? `${defaultPath} (override)` : defaultPath;
}

const CHECKLIST_LABEL      = label('CONTENT_CHECKLIST_OVERRIDE',    'app/docs/release-checklist.md');
const VERSION_DOC_LABEL    = label('CONTENT_VERSION_DOC_OVERRIDE',  'docs/version-checklist.md');
const LEDGER_LABEL         = label('CONTENT_LEDGER_OVERRIDE',       'docs/capability-ledger.md');
const HOME_LABEL           = label('CONTENT_HOME_OVERRIDE',         'app/src/pages/Home.tsx');
const AGENT_SKILLS_LABEL   = label('CONTENT_AGENT_SKILLS_OVERRIDE', 'app/src/pages/AgentSkills.tsx');
const README_LABEL         = label('CONTENT_README_OVERRIDE',       'README.md');
const PROMOTION_LABEL      = label('CONTENT_PROMOTION_OVERRIDE',    'docs/promotion-strategy.md');
const ROADMAP_LABEL        = label('CONTENT_ROADMAP_OVERRIDE',       'app/docs/roadmap.md');

// ── Load canonical sources ────────────────────────────────────────────────────

const canon = readJson(CANON_PATH, 'scripts/content-canon.json');

// MERMAID_VERSION_TARGET — extracted from bpmn-plugin.ts at runtime
const pluginSrc = readRequired(PLUGIN_SRC_PATH, 'app/src/lib/bpmn-plugin.ts');
const mvtMatch  = pluginSrc.match(/MERMAID_VERSION_TARGET\s*=\s*['"]([^'"]+)['"]/);
if (!mvtMatch) {
  console.error('[validate-content] FAIL: MERMAID_VERSION_TARGET not found in app/src/lib/bpmn-plugin.ts');
  process.exit(1);
}
const MERMAID_VERSION_TARGET = mvtMatch[1];

// Plugin version — from lib/bpmn-plugin/package.json
const pluginPkg      = readJson(PLUGIN_PKG_PATH, 'lib/bpmn-plugin/package.json');
const PLUGIN_VERSION = pluginPkg.version;

// ── Accumulated failures ──────────────────────────────────────────────────────

const failures = [];

function fail(fileLabel, line, message) {
  failures.push({ fileLabel, line, message });
}

function recordFailure(fileLabel, message) {
  failures.push({ fileLabel, line: undefined, message });
}

function formatFailure({ fileLabel, line, message }) {
  return `  ${fileLabel}${line ? `:${line}` : ''} — ${message}`;
}

function emitGitHubAnnotations() {
  if (
    process.env.GITHUB_ACTIONS !== 'true' &&
    process.env.VALIDATE_CONTENT_GITHUB_ANNOTATIONS !== 'true'
  ) {
    return;
  }

  for (const { fileLabel, line, message } of failures) {
    const properties = [`file=${fileLabel}`];
    if (line) properties.push(`line=${line}`);
    const escapedMessage = message
      .replaceAll('%', '%25')
      .replaceAll('\r', '%0D')
      .replaceAll('\n', '%0A');
    console.error(`::error ${properties.join(',')}::${escapedMessage}`);
  }
}

// ── Check 1: Test count ───────────────────────────────────────────────────────
//
// Pattern: "N as of YYYY-MM-DD" in release-checklist.md.
// The number N must equal canon.testCount.

{
  const text = readRequired(CHECKLIST_PATH, CHECKLIST_LABEL);
  const hits = findAll(text, /(\d{3,4})\s+as of \d{4}-\d{2}-\d{2}/);

  if (hits.length === 0) {
    recordFailure(
      CHECKLIST_LABEL,
      `no "N as of YYYY-MM-DD" test-count claim found; ` +
      `expected one citing ${canon.testCount}`,
    );
  } else {
    for (const { value, line } of hits) {
      const claimed = parseInt(value, 10);
      if (claimed !== canon.testCount) {
        fail(
          CHECKLIST_LABEL,
          line,
          `test-count claim is ${claimed} but canon is ${canon.testCount} ` +
          `(scripts/content-canon.json). ` +
          `Update the claim or run the suite and bump the canon.`,
        );
      }
    }
  }
}

// ── Check 2: Mermaid version citations ────────────────────────────────────────
//
// Every "mermaid@X.Y.Z" occurrence in public doc files must match
// MERMAID_VERSION_TARGET from bpmn-plugin.ts.
//
// Required files are loaded with readRequired() — a missing file is a failure.
// app/docs/roadmap.md is optional; it may not always cite a Mermaid version.

const MERMAID_CITATION_SOURCES = [
  // [path, label, required]
  [CHECKLIST_PATH,   CHECKLIST_LABEL,   true],
  [VERSION_DOC_PATH, VERSION_DOC_LABEL, true],
  [LEDGER_PATH,      LEDGER_LABEL,      true],
  [README_PATH,      README_LABEL,      true],
  [ROADMAP_PATH,     'app/docs/roadmap.md', false],
];

for (const [filePath, fileLabel, required] of MERMAID_CITATION_SOURCES) {
  if (!existsSync(filePath)) {
    if (required) {
      recordFailure(
        fileLabel,
        `required file not found (path: ${filePath}). ` +
        `If intentionally removed, update the source list in validate-content.mjs.`,
      );
    }
    continue;
  }
  const text = readRequired(filePath, fileLabel);
  const hits = findAll(text, /mermaid@(\d+\.\d+\.\d+)/);
  for (const { value, line } of hits) {
    if (value !== MERMAID_VERSION_TARGET) {
      fail(
        fileLabel,
        line,
        `mermaid@${value} does not match MERMAID_VERSION_TARGET=${MERMAID_VERSION_TARGET} ` +
        `(app/src/lib/bpmn-plugin.ts). Update the citation or the target constant.`,
      );
    }
  }
}

// ── Check 3: Plugin version citations ─────────────────────────────────────────
//
// Current source citations must match the package manifest. Dated publication
// records in the historical ledger, roadmap and checklist keep their npm version.
//
// Intentionally excluded: app/docs/decisions.md and app/docs/as-built-prd.md
// (historical changelog records — their @X.Y.Z strings are correct for the
// version that existed at the time of the decision and must not be updated).

const PLUGIN_CITATION_SOURCES = [
  // [path, label, required]
  [CHECKLIST_PATH,   CHECKLIST_LABEL,   true],
  [VERSION_DOC_PATH, VERSION_DOC_LABEL, true],
  [LEDGER_PATH,      LEDGER_LABEL,      true],
  [README_PATH,      README_LABEL,      true],
  [ROADMAP_PATH,     'app/docs/roadmap.md', false],
];

for (const [filePath, fileLabel, required] of PLUGIN_CITATION_SOURCES) {
  if (!existsSync(filePath)) {
    if (required) {
      recordFailure(
        fileLabel,
        `required file not found (path: ${filePath}). ` +
        `If intentionally removed, update the source list in validate-content.mjs.`,
      );
    }
    continue;
  }
  const text = readRequired(filePath, fileLabel);
  const hits = findAll(text, /@okhp3\/mermaid-diagram-bpmn@(\d+\.\d+\.\d+)/);
  for (const { value, line } of hits) {
    const publishedRecord = [VERSION_DOC_PATH, LEDGER_PATH, ROADMAP_PATH].includes(filePath)
      && value === '0.1.1'
      && /published|npm prerequisite/i.test(text.split('\n')[line - 1]);
    if (!publishedRecord && value !== PLUGIN_VERSION) {
      fail(
        fileLabel,
        line,
        `@okhp3/mermaid-diagram-bpmn@${value} does not match plugin version ${PLUGIN_VERSION} ` +
        `(lib/bpmn-plugin/package.json). Update the citation or bump the package version.`,
      );
    }
  }
}

// ── Check 4: Banned claims ────────────────────────────────────────────────────
//
// Retired positioning phrases that must not re-appear in public-facing source
// files. These were removed per the strategy record (docs/strategy.md §BP-SKILL
// positioning, updated 2026-08-07) and docs/promotion-strategy.md.
//
// To add a new banned phrase: append an entry to BANNED_CLAIMS and add a
// matching test case in validate-content.test.mjs.
//
// Required files — a missing file is a failure (same policy as other checks).

const BANNED_CLAIMS = [
  {
    phrase: 'Zero implement',
    reason:
      'Retired 2026-08-07 — "Zero implement a BABOK knowledge area" is factually ' +
      'incorrect; at least two BABOK-implementing packages exist. ' +
      'Use "lifecycle-complete, BPMN-integrated" positioning instead ' +
      '(docs/strategy.md §BP-SKILL positioning).',
  },
  {
    phrase: '89,000+',
    reason:
      'Stale ecosystem figure — superseded by the 93,000–164,000+ range ' +
      'sourced from GuildSkills/OpenAgentSkill as of 2026-08-07. ' +
      'Update to the current range or remove the numeric claim.',
  },
  {
    phrase: 'first standards-conformant',
    reason:
      'Retired 2026-08-07 — "first standards-conformant" is a uniqueness claim ' +
      'that cannot be substantiated. Do not reuse "first standards-conformant" in ' +
      'any external post or public-facing copy (docs/promotion-strategy.md). ' +
      'Use "lifecycle-complete, BPMN-integrated" positioning instead.',
  },
];

const BANNED_CLAIMS_SOURCES = [
  [HOME_PATH,         HOME_LABEL],
  [AGENT_SKILLS_PATH, AGENT_SKILLS_LABEL],
  [README_PATH,       README_LABEL],
  [PROMOTION_PATH,    PROMOTION_LABEL],
  [ROADMAP_PATH,      ROADMAP_LABEL],
];

for (const [filePath, fileLabel] of BANNED_CLAIMS_SOURCES) {
  if (!existsSync(filePath)) {
    recordFailure(
      fileLabel,
      `required file not found (path: ${filePath}). ` +
      `If intentionally removed, update BANNED_CLAIMS_SOURCES in validate-content.mjs.`,
    );
    continue;
  }
  const text  = readRequired(filePath, fileLabel);
  const lines = text.split('\n');
  for (const { phrase, reason } of BANNED_CLAIMS) {
    const phraseLower = phrase.toLowerCase();
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(phraseLower)) {
        fail(
          fileLabel,
          i + 1,
          `retired claim phrase "${phrase}" must not appear in public-facing source. ${reason}`,
        );
      }
    }
  }
}

// ── Check 5: Skill count ──────────────────────────────────────────────────────
//
// The registry decides how many core skills there are. Sentences keep a typed number,
// so each one is compared with it here.

{
  const inFolder = (folder, pattern) => readdirSync(resolve(ROOT, folder), { recursive: true })
    .map((file) => `${folder}/${file.replaceAll('\\', '/')}`)
    .filter((file) => pattern.test(file) && !file.includes('__tests__'));
  const files = new Map([
    ...inFolder('app/src', /\.tsx?$/),
    ...inFolder('docs/guide', /\.md$/),
    'app/scripts/generate-skill-files.mjs',
    'app/public/llms.txt',
  ].map((file) => [file, resolve(ROOT, file)]));
  files.set('app/src/pages/Home.tsx', HOME_PATH);
  files.set('app/src/pages/AgentSkills.tsx', AGENT_SKILLS_PATH);
  files.set('README.md', README_PATH);

  const claim = /\b([1-9]\d|fifteen)(?:%20|[-\s]+)(?:(?:core|portable|agent|process|source|BP-SKILL|SKILL\.md)[-\s]+)*skills?\b/gi;
  for (const [file, path] of files) {
    if (!existsSync(path)) continue; // the checks above report a required file that is missing
    const text = readFileSync(path, 'utf-8');
    for (const match of text.matchAll(claim)) {
      const claimed = match[1].toLowerCase() === 'fifteen' ? 15 : Number(match[1]);
      if (claimed !== SKILLS.length) {
        fail(
          file,
          text.slice(0, match.index).split('\n').length,
          `says ${match[1]} skills but app/src/data/skills-registry.ts has ${SKILLS.length}. Correct the number.`,
        );
      }
    }
  }
}

// ── Report ────────────────────────────────────────────────────────────────────

if (failures.length > 0) {
  emitGitHubAnnotations();
  console.error(
    `\n[validate-content] FAIL — ${failures.length} content-drift violation${failures.length !== 1 ? 's' : ''} found:\n` +
    failures.map(formatFailure).join('\n') +
    '\n\nSee scripts/validate-content.mjs header for fix instructions.\n',
  );
  process.exit(1);
} else {
  console.log(
    `[validate-content] OK — all content claims match canonical sources ` +
    `(testCount=${canon.testCount}, skills=${SKILLS.length}, mermaid@${MERMAID_VERSION_TARGET}, plugin@${PLUGIN_VERSION}, ` +
    `banned-claims clean in public app and Markdown sources)`,
  );
  process.exit(0);
}
