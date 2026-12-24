#!/usr/bin/env node
/**
 * check-skill-mirror.test.mjs
 *
 * Verifies that check-skill-mirror.mjs ignores line endings, separates a
 * SKILL.md-only difference from real drift, and reports missing packages.
 *
 * Run:  node --test scripts/check-skill-mirror.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { compareAll, compareSkill } from './check-skill-mirror.mjs';

const SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), 'check-skill-mirror.mjs');

function write(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'skill-mirror-'));
  const skills = join(root, 'skills');
  const mirror = join(root, 'mirror');
  write(skills, {
    'same/SKILL.md': '---\nname: same\n---\nBody\n',
    'same/scripts/run.mjs': 'export const a = 1;\n',
    'meta/SKILL.md': '---\nname: meta\n---\nBody\n',
    'meta/README.md': 'Read me\n',
    'drift/SKILL.md': '---\nname: drift\n---\nBody\n',
    'drift/scripts/run.mjs': 'export const a = 1;\n',
    'drift/references/extra.md': 'Only here\n',
    'local/SKILL.md': '---\nname: local\n---\nBody\n',
  });
  write(join(mirror, 'family'), {
    // Same content with CRLF endings.
    'same/SKILL.md': '---\r\nname: same\r\n---\r\nBody\r\n',
    'same/scripts/run.mjs': 'export const a = 1;\r\n',
    // Catalog metadata added to SKILL.md only.
    'meta/SKILL.md': '---\nname: meta\norigin: here\n---\nBody\n',
    'meta/README.md': 'Read me\n',
    // A script changed and a file is missing.
    'drift/SKILL.md': '---\nname: drift\n---\nBody\n',
    'drift/scripts/run.mjs': 'export const a = 2;\n',
  });
  return { skills, mirror };
}

test('line endings alone do not count as a difference', () => {
  const { skills, mirror } = fixture();
  assert.equal(compareSkill(join(skills, 'same'), join(mirror, 'family', 'same')).status, 'in-sync');
});

test('a change limited to SKILL.md is reported apart from drift', () => {
  const { skills, mirror } = fixture();
  const result = compareSkill(join(skills, 'meta'), join(mirror, 'family', 'meta'));
  assert.equal(result.status, 'skill-md-only');
  assert.deepEqual(result.differing, ['SKILL.md']);
});

test('a changed script or a file on one side only is drift', () => {
  const { skills, mirror } = fixture();
  const result = compareSkill(join(skills, 'drift'), join(mirror, 'family', 'drift'));
  assert.equal(result.status, 'drifted');
  assert.deepEqual(result.differing, ['scripts/run.mjs']);
  assert.deepEqual(result.onlyOwned, ['references/extra.md']);
});

test('a package the mirror lacks is reported as not mirrored', () => {
  const { skills, mirror } = fixture();
  const statuses = Object.fromEntries(compareAll(skills, join(mirror, 'family')).map((r) => [r.name, r.status]));
  assert.deepEqual(statuses, { drift: 'drifted', local: 'not-mirrored', meta: 'skill-md-only', same: 'in-sync' });
});

test('the command exits 1 on drift only with --strict, and 2 without --mirror', () => {
  const { skills, mirror } = fixture();
  const base = ['--mirror', mirror, '--family', 'family', '--skills', skills];
  assert.equal(spawnSync(process.execPath, [SCRIPT, ...base], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnSync(process.execPath, [SCRIPT, ...base, '--strict'], { encoding: 'utf8' }).status, 1);
  assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status, 2);
  const json = spawnSync(process.execPath, [SCRIPT, ...base, '--json'], { encoding: 'utf8' });
  assert.equal(JSON.parse(json.stdout).results.length, 4);
});
