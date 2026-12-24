import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(ROOT, 'scripts', 'init-process-artifact.mjs');
const VALIDATOR = join(ROOT, 'skills', 'okhp3-process-narrative-authoring', 'scripts', 'validate-pns.mjs');
const root = mkdtempSync(join(tmpdir(), 'process-artifact-'));
after(() => rmSync(root, { recursive: true, force: true }));

const run = (script, ...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

test('scaffolds a pns.yaml that the PNS validator can read', () => {
  const result = run(SCRIPT, 'proc-001', '--root', root);
  assert.equal(result.status, 0, result.stderr);

  const folder = join(root, 'artifacts', 'proc-001');
  const pns = readFileSync(join(folder, 'pns.yaml'), 'utf8');
  assert.match(pns, /^process_id: "proc-001"/m);
  assert.match(pns, /^created_date: "\d{4}-\d{2}-\d{2}"/m);
  assert.match(pns, /^last_modified_date: "\d{4}-\d{2}-\d{2}"/m);
  for (const name of ['bpmn', 'dmn', 'sop', 'governance', 'publication']) {
    assert.ok(existsSync(join(folder, name)), name);
  }

  // A blank draft is not valid yet, but every finding must be about content
  // still to fill in, never about a file that the validator cannot parse.
  const check = run(VALIDATOR, join(folder, 'pns.yaml'));
  const output = check.stdout + check.stderr;
  assert.doesNotMatch(output, /one YAML document|parse|unsupported|unreadable/i);
  assert.doesNotMatch(output, /process_id/);
});

test('refuses to overwrite an existing process folder', () => {
  const before = readFileSync(join(root, 'artifacts', 'proc-001', 'pns.yaml'), 'utf8');
  const result = run(SCRIPT, 'proc-001', '--root', root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /already exists/);
  assert.equal(readFileSync(join(root, 'artifacts', 'proc-001', 'pns.yaml'), 'utf8'), before);
});

test('rejects missing and malformed arguments', () => {
  for (const args of [[], ['Bad ID'], ['../escape'], ['proc-002', '--root'], ['proc-002', 'extra']]) {
    assert.equal(run(SCRIPT, ...args).status, 1, JSON.stringify(args));
  }
});
