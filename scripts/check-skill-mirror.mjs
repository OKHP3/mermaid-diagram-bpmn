#!/usr/bin/env node
/**
 * check-skill-mirror.mjs
 *
 * Compares the skill packages this repository owns (skills/<name>/) with
 * their copies in a mirror checkout, such as OKHP3/skillz. See
 * docs/skill-ownership.md for which repository owns which skills.
 *
 * Line endings are ignored: a file that differs only in CRLF and LF counts
 * as equal. For every skill the report gives one status:
 *
 *   in-sync        every file matches
 *   skill-md-only  only SKILL.md differs (a mirror may add catalog metadata)
 *   drifted        another file differs, or a file exists on one side only
 *   not-mirrored   the mirror has no package of that name
 *
 * Usage:
 *   node scripts/check-skill-mirror.mjs --mirror <path> [--family <dir>]
 *                                       [--skills <dir>] [--json] [--strict]
 *
 *   --mirror   root of the mirror checkout (required)
 *   --family   folder in the mirror that holds the packages
 *              (default: process-capture)
 *   --skills   folder of owned packages (default: skills/ in this repository)
 *   --json     print the report as JSON
 *   --strict   exit 1 when any skill is drifted
 *
 * Without --strict the script reports and exits 0, unless its arguments are
 * invalid (exit 2).
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const args = { family: 'process-capture', skills: join(REPO_ROOT, 'skills'), json: false, strict: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--strict') args.strict = true;
    else if (arg === '--mirror' || arg === '--family' || arg === '--skills') {
      const value = argv[++i];
      if (value === undefined) throw new Error(`${arg} needs a value`);
      args[arg.slice(2)] = value;
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!args.mirror) throw new Error('--mirror <path> is required');
  return args;
}

/** Every file under dir, as forward-slash paths relative to dir. */
function listFiles(dir) {
  const found = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) found.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return found.sort();
}

/** File bytes with CRLF folded to LF. */
function normalized(path) {
  const bytes = readFileSync(path);
  const out = [];
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 13 && bytes[i + 1] === 10) continue;
    out.push(bytes[i]);
  }
  return Buffer.from(out);
}

export function compareSkill(ownedDir, mirrorDir) {
  if (!existsSync(mirrorDir) || !statSync(mirrorDir).isDirectory()) {
    return { status: 'not-mirrored', differing: [], onlyOwned: [], onlyMirror: [] };
  }
  const owned = listFiles(ownedDir);
  const mirror = new Set(listFiles(mirrorDir));
  const differing = [];
  const onlyOwned = [];
  for (const file of owned) {
    if (!mirror.has(file)) {
      onlyOwned.push(file);
      continue;
    }
    mirror.delete(file);
    if (!normalized(join(ownedDir, file)).equals(normalized(join(mirrorDir, file)))) differing.push(file);
  }
  const onlyMirror = [...mirror].sort();
  let status = 'in-sync';
  if (onlyOwned.length > 0 || onlyMirror.length > 0 || differing.some((file) => file !== 'SKILL.md')) status = 'drifted';
  else if (differing.length > 0) status = 'skill-md-only';
  return { status, differing, onlyOwned, onlyMirror };
}

export function compareAll(skillsDir, mirrorFamilyDir) {
  return readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(skillsDir, entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort()
    .map((name) => ({ name, ...compareSkill(join(skillsDir, name), join(mirrorFamilyDir, name)) }));
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const familyDir = resolve(args.mirror, args.family);
  if (!existsSync(familyDir)) {
    console.error(`Mirror folder not found: ${familyDir}`);
    process.exit(2);
  }
  const results = compareAll(resolve(args.skills), familyDir);
  const drifted = results.filter((result) => result.status === 'drifted');

  if (args.json) {
    console.log(JSON.stringify({ mirror: familyDir, results }, null, 2));
  } else {
    for (const result of results) {
      const detail = [
        ...result.differing.map((file) => `differs: ${file}`),
        ...result.onlyOwned.map((file) => `only here: ${file}`),
        ...result.onlyMirror.map((file) => `only in mirror: ${file}`),
      ];
      console.log(`${result.status.padEnd(14)} ${result.name}`);
      if (result.status === 'drifted') for (const line of detail) console.log(`               ${line}`);
    }
    const count = (status) => results.filter((result) => result.status === status).length;
    console.log(
      `\n${results.length} skills: ${count('in-sync')} in sync, ${count('skill-md-only')} SKILL.md only, ` +
        `${drifted.length} drifted, ${count('not-mirrored')} not mirrored`,
    );
  }
  if (args.strict && drifted.length > 0) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
