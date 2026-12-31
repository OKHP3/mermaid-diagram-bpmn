#!/usr/bin/env node
/**
 * check-skill-map.mjs
 * Checks that the process drawn in an agent skill and the files of that skill
 * say the same thing.
 *
 * The plus on an activity means "the steps are somewhere else". In a skill that
 * somewhere is a file which the agent opens when it gets there. So each `call`
 * and each `subprocess` without contents has a file `references/step-<id>.md`,
 * and each such file is a step on the map.
 *
 * No external dependencies. Run with: node scripts/check-skill-map.mjs <skill-folder>
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readBpmnBeta } from './bpmn-beta-reader.mjs';

const STEP = /^step-(.+)\.md$/;

/** The first process-map diagram in a Markdown text, or undefined. */
export function findMap(markdown) {
  const blocks = String(markdown).replace(/\r\n?/g, '\n').matchAll(/^(`{3,}|~{3,})[ \t]*mermaid[^\n]*\n([\s\S]*?)^\1[ \t]*$/gm);
  for (const [, , code] of blocks) if (/^\s*(?:process-map|bpmn-beta)(?![\w-])/m.test(code)) return code;
  return undefined;
}

/**
 * Compares a diagram with the names of the step files.
 * @param {string} map process-map source
 * @param {string[]} files names in the skill's references folder
 */
export function compareMap(map, files) {
  const { issues, nodes } = readBpmnBeta(map);
  const problems = issues.filter(({ severity }) => severity === 'error').map(({ line, message }) => `The map does not parse. Line ${line}: ${message}`);
  if (problems.length) return { valid: false, problems, steps: [] };
  const holds = new Set(nodes.map(({ parentId }) => parentId));
  const steps = nodes.filter(({ id, kind, subtype }) => !holds.has(id) && (kind === 'subprocess' || (kind === 'call' && !subtype)));
  const ids = new Set(steps.map(({ id }) => id));
  const written = new Set(files.flatMap((name) => name.match(STEP)?.[1] ?? []));
  for (const { id, label, line } of steps) {
    if (!written.has(id)) problems.push(`Line ${line} of the map: "${label || id}" has no file. Write references/step-${id}.md, or draw it as a task.`);
  }
  for (const id of written) {
    if (!ids.has(id)) problems.push(`references/step-${id}.md is not on the map. Draw it as: call ${id} "...", or remove the file.`);
  }
  if (!steps.length && !problems.length) problems.push('The map has no call or subprocess, so it leads to no files.');
  return { valid: !problems.length, problems, steps: [...ids] };
}

/** Reads a skill folder and compares its map with its files. */
export function checkSkillMap(folder) {
  const map = findMap(readFileSync(join(folder, 'SKILL.md'), 'utf8'));
  if (map === undefined) return { valid: false, problems: ['SKILL.md has no Mermaid block that starts with process-map.'], steps: [] };
  const references = join(folder, 'references');
  return compareMap(map, existsSync(references) ? readdirSync(references) : []);
}

if (process.argv[1]?.endsWith('check-skill-map.mjs')) {
  const [folder] = process.argv.slice(2);
  if (!folder || !existsSync(join(folder, 'SKILL.md'))) {
    console.error('Usage: node scripts/check-skill-map.mjs <folder with a SKILL.md>');
    process.exitCode = 2;
  } else {
    const { valid, problems, steps } = checkSkillMap(folder);
    for (const problem of problems) console.error(problem);
    if (valid) console.log(`The map and the files agree: ${steps.length} steps (${steps.join(', ')}).`);
    process.exitCode = valid ? 0 : 1;
  }
}
