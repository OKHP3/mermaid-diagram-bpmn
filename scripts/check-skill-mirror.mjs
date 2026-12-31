#!/usr/bin/env node
/**
 * check-skill-mirror.mjs
 *
 * Compares the skill packages this repository owns (skills/<name>/) with
 * their copies in a mirror checkout, such as OKHP3/skillz. See
 * docs/skill-ownership.md for which repository owns which skills.
 *
 * UTF-8 text is compared with CRLF folded to LF. For every skill the report
 * gives one status:
 *
 *   in-sync        every file matches
 *   skill-md-only  only SKILL.md differs, including metadata or instructions
 *   drifted        other content differs, or a file exists on one side only
 *   not-mirrored   the mirror has no package of that name
 *
 * Usage:
 *   node scripts/check-skill-mirror.mjs --mirror <path> [--family <dir>]
 *                                       [--skills <dir>] [--owned] [--json] [--strict]
 *
 *   --mirror   root of the mirror checkout (required)
 *   --family   folder in the mirror that holds the packages
 *              (default: process-capture)
 *   --skills   folder of owned packages (default: skills/ in this repository)
 *   --owned    leave out packages whose origin field names another repository
 *   --json     print the report as JSON
 *   --strict   exit 1 when any existing mirror differs, including SKILL.md
 *
 * Without --strict the script reports and exits 0, unless its arguments are
 * invalid (exit 2).
 */

import { isUtf8 } from 'node:buffer';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSkillField, parseSkillFrontmatter } from './skill-frontmatter.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const THIS_REPOSITORY = 'okhp3/mermaid-diagram-bpmn';

function parseArgs(argv) {
  const args = { family: 'process-capture', skills: join(REPO_ROOT, 'skills'), owned: false, json: false, strict: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--strict') args.strict = true;
    else if (arg === '--owned') args.owned = true;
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

// Identical files need no text decoding. Only normalize UTF-8 without NULs.
function filesMatch(ownerPath, mirrorPath) {
  const owner = readFileSync(ownerPath);
  const mirror = readFileSync(mirrorPath);
  if (owner.equals(mirror)) return true;
  if (owner.includes(0) || mirror.includes(0) || !isUtf8(owner) || !isUtf8(mirror)) return false;
  return owner.toString().replaceAll('\r\n', '\n') === mirror.toString().replaceAll('\r\n', '\n');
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
    if (!filesMatch(join(ownedDir, file), join(mirrorDir, file))) differing.push(file);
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

/** A package with no origin field counts as owned, so losing the field cannot hide drift. */
export function isOwned(skillDir) {
  const fm = parseSkillFrontmatter(readFileSync(join(skillDir, 'SKILL.md'), 'utf8'));
  const origin = fm ? getSkillField(fm, 'origin') : '';
  return !origin || origin.toLowerCase() === THIS_REPOSITORY;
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
  const skillsDir = resolve(args.skills);
  const results = compareAll(skillsDir, familyDir)
    .filter(({ name }) => !args.owned || isOwned(join(skillsDir, name)));
  const hasDrift = results.some(({ status }) => status === 'drifted' || status === 'skill-md-only');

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
        `${count('drifted')} drifted, ${count('not-mirrored')} not mirrored`,
    );
  }
  if (args.strict && hasDrift) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
