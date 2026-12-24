#!/usr/bin/env node
/**
 * init-process-artifact.mjs
 * Scaffolds the output folder for one process under artifacts/<process-id>/.
 *
 * Usage: node scripts/init-process-artifact.mjs <process-id> [--root <folder>]
 * Example: node scripts/init-process-artifact.mjs proc-001
 *
 * Creates:
 *   <root>/artifacts/<process-id>/
 *     pns.yaml         the current PNS template with the process ID and dates set
 *     bpmn/            bpmn-beta diagram output
 *     dmn/             DMN decision model output
 *     sop/             SOP and work instruction output
 *     governance/      RACI and governance matrix output
 *     publication/     final publication bundle
 *
 * The template is app/public/pns-template.yaml, so a scaffold always matches
 * the schema that validate-pns.mjs reads. --root defaults to this repository.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE      = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');

const TEMPLATE  = join(REPO_ROOT, 'app', 'public', 'pns-template.yaml');

const args      = process.argv.slice(2);
const rootFlag  = args.indexOf('--root');
const outputRoot = rootFlag === -1 ? REPO_ROOT : args[rootFlag + 1] && resolve(args[rootFlag + 1]);
if (rootFlag !== -1) args.splice(rootFlag, 2);
const [processId] = args;

if (!processId || !outputRoot || args.length > 1) {
  console.error('Usage: node scripts/init-process-artifact.mjs <process-id> [--root <folder>]');
  console.error('Example: node scripts/init-process-artifact.mjs proc-purchase-approval-001');
  process.exit(1);
}

if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(processId)) {
  console.error(`Error: process-id must be lowercase alphanumeric with hyphens, got "${processId}"`);
  process.exit(1);
}

const artifactRoot = join(outputRoot, 'artifacts', processId);

if (existsSync(artifactRoot)) {
  console.error(`Error: artifacts/${processId}/ already exists and will not be overwritten`);
  process.exit(1);
}

const subdirs = ['bpmn', 'dmn', 'sop', 'governance', 'publication'];
const today   = new Date().toISOString().slice(0, 10);

/** Set one empty top-level value in the template. A changed template fails here. */
function setValue(source, key, value) {
  const line = new RegExp(`^${key}: ""`, 'm');
  if (!line.test(source)) {
    throw new Error(`app/public/pns-template.yaml has no empty ${key} to fill in`);
  }
  return source.replace(line, `${key}: "${value}"`);
}

let pns = readFileSync(TEMPLATE, 'utf8');
for (const [key, value] of [
  ['process_id', processId],
  ['created_date', today],
  ['last_modified_date', today],
]) {
  pns = setValue(pns, key, value);
}

const gitkeepDirs = subdirs.map(d => join(artifactRoot, d));
const pnsPath     = join(artifactRoot, 'pns.yaml');

mkdirSync(artifactRoot, { recursive: true });
for (const d of gitkeepDirs) {
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitkeep'), '');
}
writeFileSync(pnsPath, pns, 'utf8');

console.log(`✔ Scaffolded artifacts/${processId}/`);
for (const d of subdirs) {
  console.log(`    ${d}/`);
}
console.log('    pns.yaml  (status: draft-intake)');
console.log('\nNext: start with the okhp3-process-intake-and-scope skill, fill in pns.yaml, then check it with');
console.log('node skills/okhp3-process-narrative-authoring/scripts/validate-pns.mjs <path to pns.yaml>');
