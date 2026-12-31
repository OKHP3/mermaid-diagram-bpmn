#!/usr/bin/env node
/**
 * check-skill-mirror.test.mjs
 *
 * Verifies that check-skill-mirror.mjs ignores line endings, separates a
 * SKILL.md-only difference from changes to other files, and reports missing packages.
 *
 * Run:  node --test scripts/check-skill-mirror.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'skill-mirror-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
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

test('line endings alone do not count as a difference', (t) => {
  const { skills, mirror } = fixture(t);
  assert.equal(compareSkill(join(skills, 'same'), join(mirror, 'family', 'same')).status, 'in-sync');
});

test('catalog additions alone retain the skill-md-only status', (t) => {
  const { skills, mirror } = fixture(t);
  const result = compareSkill(join(skills, 'meta'), join(mirror, 'family', 'meta'));
  assert.equal(result.status, 'skill-md-only');
  assert.deepEqual(result.differing, ['SKILL.md']);
});

test('strict mode rejects any change to an existing mirror, including SKILL.md alone', (t) => {
  const { skills, mirror } = fixture(t);
  const family = join(mirror, 'family');
  const args = [SCRIPT, '--mirror', mirror, '--family', 'family', '--skills', skills];
  const run = (...flags) => spawnSync(process.execPath, [...args, ...flags], { encoding: 'utf8' });

  // Repair the script and reference. Only catalog metadata differs now.
  write(family, {
    'drift/scripts/run.mjs': 'export const a = 1;\n',
    'drift/references/extra.md': 'Only here\n',
  });
  assert.equal(run().status, 0);
  assert.equal(run('--strict').status, 1);
  write(family, { 'meta/SKILL.md': '---\nname: meta\n---\nBody\n' });
  assert.equal(run('--strict').status, 0); // Local-only skills do not need promotion.
  write(family, { 'same/SKILL.md': '---\nname: same\n---\nChanged instructions\n' });
  const result = run('--strict', '--json');
  assert.equal(result.status, 1);
  const same = JSON.parse(result.stdout).results.find(row => row.name === 'same');
  assert.equal(same.status, 'skill-md-only');
  assert.deepEqual(same.differing, ['SKILL.md']);
});

test('binary differences are not normalized as text line endings', (t) => {
  const { skills, mirror } = fixture(t);
  const owner = join(skills, 'same');
  const copy = join(mirror, 'family', 'same');
  for (const prefix of [0, 255]) {
    write(owner, { 'asset.bin': Buffer.from([prefix, 13, 10]) });
    write(copy, { 'asset.bin': Buffer.from([prefix, 10]) });
    assert.deepEqual(compareSkill(owner, copy).differing, ['asset.bin']);
  }
});

test('a changed script or a file on one side only is drift', (t) => {
  const { skills, mirror } = fixture(t);
  const result = compareSkill(join(skills, 'drift'), join(mirror, 'family', 'drift'));
  assert.equal(result.status, 'drifted');
  assert.deepEqual(result.differing, ['scripts/run.mjs']);
  assert.deepEqual(result.onlyOwned, ['references/extra.md']);
});

test('a package the mirror lacks is reported as not mirrored', (t) => {
  const { skills, mirror } = fixture(t);
  const statuses = Object.fromEntries(compareAll(skills, join(mirror, 'family')).map((r) => [r.name, r.status]));
  assert.deepEqual(statuses, { drift: 'drifted', local: 'not-mirrored', meta: 'skill-md-only', same: 'in-sync' });
});

test('the command exits 1 on drift only with --strict, and 2 without --mirror', (t) => {
  const { skills, mirror } = fixture(t);
  const base = ['--mirror', mirror, '--family', 'family', '--skills', skills];
  assert.equal(spawnSync(process.execPath, [SCRIPT, ...base], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnSync(process.execPath, [SCRIPT, ...base, '--strict'], { encoding: 'utf8' }).status, 1);
  assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status, 2);
  const json = spawnSync(process.execPath, [SCRIPT, ...base, '--json'], { encoding: 'utf8' });
  assert.equal(JSON.parse(json.stdout).results.length, 4);
});

test('--owned leaves out packages another repository owns, and nothing else', (t) => {
  const { skills, mirror } = fixture(t);
  const args = [SCRIPT, '--mirror', mirror, '--family', 'family', '--skills', skills, '--owned', '--strict', '--json'];
  const names = () => {
    const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
    return { status: result.status, names: JSON.parse(result.stdout).results.map((row) => row.name) };
  };
  const withOrigin = (name, origin) =>
    write(skills, { [name + '/SKILL.md']: '---\nname: ' + name + '\nmetadata:\n  origin: ' + origin + '\n---\nBody\n' });

  // No origin field: still compared.
  assert.deepEqual(names(), { status: 1, names: ['drift', 'local', 'meta', 'same'] });
  withOrigin('drift', 'okhp3/skillz');
  withOrigin('meta', 'okhp3/skillz');
  assert.deepEqual(names(), { status: 0, names: ['local', 'same'] });
  withOrigin('same', '"OKHP3/mermaid-diagram-bpmn"');
  assert.deepEqual(names(), { status: 1, names: ['local', 'same'] });
});
