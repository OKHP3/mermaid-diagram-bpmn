#!/usr/bin/env node
/**
 * build-skill-plugin.mjs
 *
 * Packs the process skills as one plugin folder, for directories that take plugins and not loose skills.
 * The folder is build output. It is never committed to main, so it cannot drift from skills/.
 *
 *   node scripts/build-skill-plugin.mjs            write dist/bp-skill
 *   node scripts/build-skill-plugin.mjs --out dir  write it somewhere else
 *   node scripts/build-skill-plugin.mjs --check    build it in memory and check it, writing nothing
 *
 * The checks follow the Claude directory's pre-submission checklist and the Agent Plugins specification, read on
 * December 31, 2026. An ERROR would block a submission. A HOLD means a person at the directory reads the file first.
 * Exports: buildPlugin(root) → Map of path to Buffer, checkPlugin(files) → { errors, holds }
 */

import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isUtf8 } from 'node:buffer';
import { parseSkillFrontmatter } from './skill-frontmatter.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AGENT_PLUGINS_SCHEMA = 'https://agent-plugins.org/schemas/1.1.0/plugin.schema.json';
const MARKER = '.claude-plugin/plugin.json';
const ICON = '.claude-plugin/icon.png';
const MAX_FILES = 512;
const MAX_BYTES = 256 * 1024;
const MIN_README_WORDS = 40;

const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

/** The first sentence, and the next one when that is very short. "v3." and "e.g." do not end a sentence. */
function opening(description) {
  const sentences = description.split(/(?<=[A-Za-z)]{3}\.)\s+(?=[A-Z])/);
  return sentences[0].length < 60 && sentences[1] ? `${sentences[0]} ${sentences[1]}` : sentences[0];
}

/** The files of the plugin, from the tracked files of skills/. */
export function buildPlugin(root = ROOT) {
  const source = JSON.parse(readFileSync(join(root, 'scripts/skill-plugin/plugin.json'), 'utf8'));
  const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate', 'skills'], { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 26 })
    .split('\0').filter((path) => path && existsSync(join(root, path))).sort();
  const names = [...new Set(tracked.map((path) => path.split('/')[1]))];
  for (const name of Object.keys(source.leftOut)) {
    if (!names.includes(name)) throw new Error(`scripts/skill-plugin/plugin.json leaves out ${name}, which is not in skills/`);
  }

  const files = new Map();
  const rows = [];
  for (const path of tracked) {
    const name = path.split('/')[1];
    if (source.leftOut[name]) continue;
    if (!lstatSync(join(root, path)).isFile()) throw new Error(`${path} is not a regular file, and a plugin cannot carry links`);
    files.set(path, readFileSync(join(root, path)));
    if (path === `skills/${name}/SKILL.md`) {
      const { description } = parseSkillFrontmatter(files.get(path).toString('utf8')).fields;
      rows.push(`- \`${name}\`: ${opening(description)}`);
    }
  }
  files.set(MARKER, json({ ...source.manifest, ...source.claude }));
  files.set('plugin.json', json({ $schema: AGENT_PLUGINS_SCHEMA, ...source.manifest }));
  files.set(ICON, readFileSync(join(root, 'app/public/icon.png')));
  files.set('LICENSE', readFileSync(join(root, 'LICENSE')));
  files.set('README.md', Buffer.from(readFileSync(join(root, 'scripts/skill-plugin/README.md'), 'utf8').replace('{{SKILLS}}', () => rows.join('\n'))));
  return files;
}

/** What a directory would refuse, and what it would hold for a person to read. */
export function checkPlugin(files) {
  const errors = [];
  const holds = [];
  const text = (path) => files.get(path)?.toString('utf8') ?? '';

  for (const path of [MARKER, 'plugin.json', 'README.md', 'LICENSE']) if (!files.has(path)) errors.push(`${path} is missing`);
  const manifests = [MARKER, 'plugin.json'].filter((path) => files.has(path)).map((path) => JSON.parse(text(path)));
  for (const { name, version, description, author } of manifests) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name ?? '') || name.length > 64) errors.push(`"${name}" is not a plugin name`);
    if (/^(claude|anthropic|official|plugin|mcp|test)$|^(claude|anthropic)-/.test(name ?? '')) errors.push(`"${name}" is a reserved name`);
    if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) errors.push(`Version "${version}" is not three numbers`);
    if (!description || !author?.name) errors.push('A manifest needs a description and an author');
  }
  const [claude, agent] = manifests;
  for (const key of ['name', 'version', 'description']) if (agent && claude[key] !== agent[key]) errors.push(`The two manifests disagree on ${key}`);

  const words = text('README.md').replace(/^```[\s\S]*?^```/gm, '').split(/\s+/).filter(Boolean).length;
  if (words < MIN_README_WORDS) errors.push(`README.md has ${words} words, and needs ${MIN_README_WORDS}`);
  if (text('README.md').includes('{{')) errors.push('README.md has a placeholder that was not filled');

  const seen = new Map();
  for (const [path, body] of files) {
    const lower = path.toLowerCase();
    if (seen.has(lower)) errors.push(`${path} and ${seen.get(lower)} are one file on Windows and macOS`);
    seen.set(lower, path);
    const parts = path.split('/');
    if (parts.some((part) => /[<>:"|?*\\]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part))) errors.push(`${path} is not a valid name on Windows`);
    if (/^(\.DS_Store|Thumbs\.db|desktop\.ini|__MACOSX|\.gitattributes|\.npmrc|node_modules)$/.test(parts.at(-1)) || parts.includes('node_modules')) errors.push(`${path} does not belong in a package`);
    if (path === ICON) continue;
    if (body.length >= MAX_BYTES) holds.push(`${path} is ${body.length} bytes. The limit is ${MAX_BYTES}`);
    if (!isUtf8(body) || body.includes(0)) holds.push(`${path} is not text`);
  }
  // The directory takes a square PNG of 512 to 2048 pixels, under 2 MB, and may read it only once.
  const icon = files.get(ICON);
  if (icon) {
    const png = icon.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) && icon.length > 24;
    const [width, height] = png ? [icon.readUInt32BE(16), icon.readUInt32BE(20)] : [];
    if (!png || width !== height || width < 512 || width > 2048 || icon.length >= 2e6) errors.push(`${ICON} has to be a square PNG of 512 to 2048 pixels, under 2 MB`);
  } else errors.push(`${ICON} is missing`);
  if (files.size > MAX_FILES) holds.push(`${files.size} files. The limit is ${MAX_FILES}`);

  const skills = [...new Set([...files.keys()].filter((path) => path.startsWith('skills/')).map((path) => path.split('/')[1]))];
  if (!skills.length) errors.push('There are no skills');
  for (const name of skills) {
    const path = `skills/${name}/SKILL.md`;
    const fields = parseSkillFrontmatter(text(path))?.fields;
    if (!fields) errors.push(`${path} is missing or has no front matter`);
    else if (fields.name !== name || !fields.description) errors.push(`${path} needs the name ${name} and a description`);
  }

  // Inside one package, a link to a neighbor has to land.
  const folders = new Set([...files.keys()].flatMap((path) => path.split('/').map((_, i, all) => all.slice(0, i).join('/'))));
  for (const path of files.keys()) {
    if (!path.endsWith('.md')) continue;
    const prose = text(path).replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1/gm, '');
    for (const [, link] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^([a-z]+:|#|\/|<)/i.test(link)) continue;
      const target = posix.normalize(posix.join(posix.dirname(path), decodeURIComponent(link.split(/[?#]/)[0])));
      if (!files.has(target) && !folders.has(target.replace(/\/$/, ''))) errors.push(`${path} links to ${link}, which is not in the package`);
    }
  }
  return { errors, holds, skills };
}

function write(files, out) {
  if (existsSync(out)) {
    // Only ever replace a folder that this script wrote.
    const marker = join(out, MARKER);
    if (!existsSync(marker) || JSON.parse(readFileSync(marker, 'utf8')).name !== JSON.parse(files.get(MARKER)).name) {
      throw new Error(`${out} exists and is not an earlier build. Choose another folder`);
    }
    rmSync(out, { recursive: true });
  }
  for (const [path, body] of files) {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), body);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const check = args[0] === '--check' && args.length === 1;
  const out = args[0] === '--out' && args.length === 2 ? resolve(args[1]) : join(ROOT, 'dist/bp-skill');
  if (args.length && !check && args[0] !== '--out' || (args[0] === '--out' && args.length !== 2)) {
    console.error('Usage: node scripts/build-skill-plugin.mjs [--check | --out <folder>]');
    process.exit(2);
  }
  try {
    const files = buildPlugin();
    const { errors, holds, skills } = checkPlugin(files);
    for (const hold of holds) console.warn(`HOLD: ${hold}`);
    for (const error of errors) console.error(`ERROR: ${error}`);
    if (errors.length) process.exit(1);
    if (!check) write(files, out);
    console.log(`[skill-plugin] ${check ? 'Checked' : `Wrote ${out}:`} ${skills.length} skills, ${files.size} files.`);
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exit(1);
  }
}
