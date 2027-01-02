#!/usr/bin/env node
/**
 * check-agent-skill.mjs
 * Tells whether an agent skill still says what the process record says.
 * It writes the skill again in memory and compares. It changes no file.
 *
 * Usage: node check-agent-skill.mjs <pns.yaml> <skill folder>
 * Exit code: 0 when they match, 1 when they don't, 2 when it can't compare them
 * Named export: checkAgentSkill(pns, { name, skill, record, problems }) → { matches, problems[] }
 */

import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { generateAgentSkill } from './generate-agent-skill.mjs';
import { loadDocument, parseYaml } from './parse-yaml-minimal.mjs';
import { validatePns } from './validate-pns.mjs';

/** A checkout on Windows can change the line endings. That changes no word. */
const lines = (value) => String(value ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
const some = (names) => `${names.slice(0, 10).join(', ')}${names.length > 10 ? ` and ${names.length - 10} more` : ''}`;
const differing = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((key) => a.get(key) !== b.get(key));

/** The parts of a skill by heading. A step goes by its id, because its number can change. A heading that comes twice keeps both texts. */
const parts = (skill) => {
  const found = new Map();
  lines(skill).split(/^(?=#{1,3} )/m).forEach((part, i) => {
    const heading = part.split('\n')[0];
    const id = heading.match(/^### .*\((`[^`]+`)\)$/)?.[1];
    const key = i === 0 ? 'the header' : id ? `step ${id}` : `"${heading.replace(/^#+ /, '')}"`;
    found.set(key, `${found.get(key) ?? ''}${part}`);
  });
  return found;
};
const sections = (record) => {
  const parsed = parseYaml(lines(record));
  return new Map(Object.entries(parsed && typeof parsed === 'object' ? parsed : {}).map(([key, value]) => [key, JSON.stringify(value)]));
};

/**
 * @param {object} pns - Parsed pns.yaml object, as it is now
 * @param {{ name: string, skill: string, record: string, problems?: string[] }} found - The name of the skill's folder, the two
 *   files in it, and the errors that validate-pns.mjs finds in the record
 */
export function checkAgentSkill(pns, { name, skill, record, problems = [] }) {
  // With `draft`, an unconfirmed record gives a skill that says so. A confirmed one comes out the same either way.
  const now = generateAgentSkill(pns, { name, draft: true, problems });
  if (!now.valid) return { matches: false, problems: now.errors };
  // A record with errors gives a skill that is marked as a draft, so it never matches a finished one.
  const found = [...problems];
  const before = found.length;
  if (lines(record) !== now.record) {
    let changed = [];
    try {
      changed = differing(sections(record), sections(now.record));
    } catch {
      found.push('The copy of the record in the skill can\'t be read');
    }
    if (changed.length) found.push(`The record differs from the copy in the skill: ${some(changed)}`);
    else if (found.length === before) found.push('The copy of the record in the skill says the same, but is written differently');
  }
  if (lines(skill) !== now.skill) {
    const where = some(differing(parts(skill), parts(now.skill))) || 'the order of its parts';
    const why = found.length ? 'The skill would read differently now'
      : 'The record is the same, but somebody edited SKILL.md, renamed the folder, or used another version of the script. It differs';
    found.push(`${why} in: ${where}`);
  }
  return { matches: !found.length, problems: found };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('check-agent-skill.mjs')) {
  const [filePath, folder, ...rest] = process.argv.slice(2);
  if (!filePath || !folder || rest.length || [filePath, folder].some((arg) => arg.startsWith('--'))) {
    console.error('Usage: node check-agent-skill.mjs <pns.yaml> <skill folder>');
    process.exit(2);
  }
  let pns;
  let skill;
  let record;
  let extra;
  try {
    pns = await loadDocument(filePath);
    skill = readFileSync(join(folder, 'SKILL.md'), 'utf8');
    record = readFileSync(join(folder, 'references', 'process-record.yaml'), 'utf8');
    extra = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => !entry.isDirectory()).map((entry) => entry.name)
      .filter((name) => !['SKILL.md', 'process-record.yaml'].includes(name));
  } catch (error) {
    console.error(`Cannot read the record or the skill: ${error.message}`);
    process.exit(2);
  }
  let result;
  try {
    result = checkAgentSkill(pns, { name: basename(resolve(folder)), skill, record, problems: validatePns(pns).errors });
  } catch (error) {
    console.error(`ERROR: ${filePath} is not a process record that can be read: ${error.message}`);
    process.exit(2);
  }
  for (const problem of result.problems) console.error('DIFFERS:', problem);
  if (extra.length) console.warn(`NOTE: The record says nothing about these files in the folder: ${some(extra)}`);
  if (/^\*\*Draft\.\*\*/m.test(skill)) console.warn('NOTE: The skill is a draft. Nobody should work by it yet.');
  if (!result.matches) {
    console.error('Correct the record if it has an error. Then write the skill again with generate-agent-skill.mjs, and read what changed before you install it.');
    process.exit(1);
  }
  console.log(`${folder} says what ${filePath} says.`);
}
