import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMarketplace, buildPlugin, checkPlugin, commitPlugin } from './build-skill-plugin.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const built = buildPlugin();
const with_ = (changes) => new Map([...built, ...Object.entries(changes).map(([path, text]) => [path, Buffer.from(text)])]);
const without = (path) => new Map([...built].filter(([name]) => name !== path));
const errorsOf = (files) => checkPlugin(files).errors.join('\n');
const edit = (path, change) => {
  const manifest = JSON.parse(built.get(path));
  change(manifest);
  return { [path]: JSON.stringify(manifest) };
};

test('the package passes, and every file is the same as its source', () => {
  assert.equal(errorsOf(built), '');
  for (const [path, body] of built) if (path.startsWith('skills/')) assert.ok(body.equals(readFileSync(join(ROOT, path))), path);
});

test('every skill is in the package or left out by name', () => {
  const { leftOut } = JSON.parse(readFileSync(join(ROOT, 'scripts/skill-plugin/plugin.json'), 'utf8'));
  const all = readdirSync(join(ROOT, 'skills'), { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort();
  assert.deepEqual([...checkPlugin(built).skills, ...Object.keys(leftOut)].sort(), all);
  const readme = built.get('README.md').toString();
  for (const name of checkPlugin(built).skills) assert.ok(readme.includes(`- \`${name}\`: `), name);
});

test('the marketplace files are current, list the same skills as the package, and have no version to forget', () => {
  const files = buildMarketplace();
  for (const [path, text] of files) assert.equal(readFileSync(join(ROOT, path), 'utf8'), text, path);
  const [entry] = JSON.parse(files.get('.claude-plugin/marketplace.json')).plugins;
  const manifest = JSON.parse(files.get('skills/.claude-plugin/plugin.json'));
  // Copilot CLI loads no skills from a list in the entry, so the list has to be in the manifest.
  assert.equal(entry.skills, undefined);
  assert.equal(entry.source, './skills');
  assert.deepEqual(manifest.skills.map((path) => path.slice(2)).sort(), checkPlugin(built).skills.sort());
  for (const path of manifest.skills) assert.ok(existsSync(join(ROOT, entry.source, path, 'SKILL.md')), path);
  assert.equal(entry.name, manifest.name);
  assert.equal(entry.version ?? manifest.version, undefined);
  assert.ok(![...built.keys()].some((path) => path.startsWith('skills/.')));
});

test('what a directory would refuse is an error', () => {
  const marker = '.claude-plugin/plugin.json';
  assert.match(errorsOf(without('LICENSE')), /LICENSE is missing/);
  assert.match(errorsOf(without('plugin.json')), /plugin\.json is missing/);
  assert.match(errorsOf(without('.claude-plugin/icon.png')), /icon\.png is missing/);
  assert.match(errorsOf(with_({ '.claude-plugin/icon.png': 'not a picture' })), /square PNG/);
  assert.match(errorsOf(with_({ 'README.md': 'Too short.' })), /needs 40/);
  assert.match(errorsOf(with_(edit(marker, (m) => { m.name = 'claude-tools'; }))), /reserved name/);
  assert.match(errorsOf(with_(edit(marker, (m) => { m.version = '9.9.9'; }))), /disagree on version/);
  assert.match(errorsOf(with_({ 'skills/okhp3-new/notes.md': 'x' })), /okhp3-new\/SKILL\.md is missing/);
  assert.match(errorsOf(with_({ 'skills/okhp3-sipoc-generation/skill.md': 'x' })), /one file on Windows/);
  assert.match(errorsOf(with_({ 'skills/okhp3-sipoc-generation/con.md': 'x' })), /valid name on Windows/);
  assert.match(errorsOf(with_({ 'skills/okhp3-sipoc-generation/.DS_Store': 'x' })), /does not belong/);
  for (const link of ['[x](../gone/SKILL.md)', '[x](<../gone/a b.md>)', '[x](../gone.md "Title")', '[x]: ../gone.md', '<a href="../gone.md">x</a>', '[x](a%.md)']) {
    assert.match(errorsOf(with_({ 'skills/okhp3-sipoc-generation/a.md': link })), /not in the package/, link);
  }
});

test('what a directory would hold for a person is reported and does not fail', () => {
  const big = checkPlugin(with_({ 'skills/okhp3-sipoc-generation/big.md': 'x'.repeat(256 * 1024) }));
  assert.deepEqual(big.errors, []);
  assert.match(big.holds.join('\n'), /big\.md is 262144 bytes/);
  const many = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`skills/okhp3-sipoc-generation/n${i}.md`, 'x']));
  assert.match(checkPlugin(with_(many)).holds.join('\n'), /files\. The limit is 512/);
});

test('the command replaces its own build and nothing else', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skill-plugin-'));
  const run = (out) => spawnSync(process.execPath, [join(ROOT, 'scripts/build-skill-plugin.mjs'), '--out', out], { encoding: 'utf8' });
  try {
    const out = join(dir, 'out');
    assert.equal(run(out).status, 0);
    writeFileSync(join(out, 'skills/stale.md'), 'x');
    assert.equal(run(out).status, 0);
    assert.ok(!existsSync(join(out, 'skills/stale.md')));
    mkdirSync(join(out, '.git'));
    assert.equal(run(out).status, 1, 'a checkout of the release branch');
    assert.ok(existsSync(join(out, '.git')));
    assert.equal(run('--check').status, 2);
    const mine = join(dir, 'mine');
    mkdirSync(mine);
    writeFileSync(join(mine, 'keep.md'), 'x');
    assert.equal(run(mine).status, 1);
    assert.ok(existsSync(join(mine, 'keep.md')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a release commit holds the package only, keeps its history, and leaves the checkout alone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skill-plugin-'));
  const git = (...args) => {
    const { status, stdout, stderr } = spawnSync('git', args, { cwd: dir, encoding: 'utf8', maxBuffer: 2 ** 26 });
    assert.equal(status, 0, stderr);
    return stdout.trim();
  };
  try {
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.com');
    writeFileSync(join(dir, 'mine.md'), 'not committed');
    const first = commitPlugin(built, dir);
    assert.deepEqual(git('ls-tree', '-r', '--name-only', first).split('\n').sort(), [...built.keys()].sort());
    assert.equal(git('rev-list', '--count', first), '1');
    git('update-ref', 'refs/remotes/origin/bp-skill-plugin', first);
    const second = commitPlugin(with_(edit('plugin.json', (m) => { m.keywords = []; })), dir);
    assert.equal(git('rev-parse', `${second}^`), first);
    assert.equal(git('status', '--porcelain'), '?? mine.md');
    assert.equal(git('branch', '--list'), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
