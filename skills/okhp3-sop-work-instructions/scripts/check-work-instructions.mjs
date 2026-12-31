#!/usr/bin/env node
/**
 * check-work-instructions.mjs
 * Checks that work instructions lead back to their parent SOP and to the process record.
 * People edit work instructions after they are generated, and that is when the links get lost.
 *
 * Usage: node check-work-instructions.mjs <work-instructions.md> <pns.yaml>
 * Exit codes: 0 every link holds, 1 a link is missing or wrong, 2 a file cannot be read.
 * Named exports: checkWorkInstructions(text, pns) → { valid, errors, warnings, sopFile, sopId }
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { normalizePns } from './pns-shape.mjs';

/** The value of a header field, from a table row or from a line such as "**Process ID:** proc-1". */
function field(text, name) {
  const row = text.match(new RegExp(`^\\|\\s*\\**${name}\\**\\s*\\|\\s*(.*?)\\s*\\|\\s*$`, 'im'));
  const line = text.match(new RegExp(`^[-*\\s]*\\**${name}:?\\**:?[ \\t]*(\\S.*?)\\s*$`, 'im'));
  return (row || line)?.[1].replace(/^`(.*)`$/, '$1');
}

/**
 * @param {string} text - work-instructions.md
 * @param {object} input - Parsed pns.yaml object
 */
export function checkWorkInstructions(text, input) {
  const pns = normalizePns(input);
  const errors = [];
  const warnings = [];
  const markdown = text.replace(/\r\n/g, '\n');
  const header = markdown.split(/^#{2,} /m)[0];

  const processId = String(pns?.process_id ?? '');
  if (!processId) errors.push('The process record has no process_id, so nothing can be traced to it');

  const [, sopId, sopFile] = field(header, 'Parent procedure')?.match(/\[([^\]]+)\]\(([^)\s]+)\)/) || [];
  if (!sopId) errors.push('The header has no "Parent procedure" with a link to the SOP');
  else if (processId && !sopId.includes(`SOP-${processId}-`)) errors.push(`The parent procedure is "${sopId}", which is not an SOP of ${processId}`);

  const named = field(header, 'Process ID');
  if (!named) errors.push('The header has no "Process ID"');
  else if (processId && named !== processId) errors.push(`The header names process "${named}", but the record is ${processId}`);

  const activities = (pns?.activity_sequence?.activities || []).map((a) => String(a.id));
  const covered = new Set();
  for (const section of markdown.split(/^(?=#{1,6} )/m).filter((part) => /^#{2,6} Step\b/.test(part))) {
    const title = section.split('\n')[0].replace(/^#+ /, '');
    const id = field(section, 'Procedure step')?.trim();
    if (!id) errors.push(`"${title}" has no "Procedure step", so it does not say which step of the SOP it details`);
    else if (!activities.includes(id)) errors.push(`"${title}" points to ${id}, which is not a step in the record`);
    else covered.add(id);
  }
  for (const id of activities) if (!covered.has(id)) warnings.push(`${id} has no work instructions. Check that its role is in the record`);
  if (!covered.size) errors.push('No step leads back to the record');

  return { valid: errors.length === 0, errors, warnings, sopFile, sopId };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('check-work-instructions.mjs')) {
  const [instructionsPath, pnsPath] = process.argv.slice(2);
  if (!instructionsPath || !pnsPath) {
    console.error('Usage: node check-work-instructions.mjs <work-instructions.md> <pns.yaml>');
    process.exit(1);
  }
  let result;
  try {
    result = checkWorkInstructions(readFileSync(instructionsPath, 'utf8'), await loadDocument(pnsPath));
  } catch (error) {
    console.error(`Cannot check ${instructionsPath}: ${error.message}`);
    process.exit(2);
  }
  // A link to a web address is left to a person. A link to a file has to open.
  if (result.sopFile && !/^[a-z]+:/i.test(result.sopFile)) {
    const sop = resolve(dirname(instructionsPath), result.sopFile.split('#')[0]);
    if (!existsSync(sop)) result.errors.push(`The parent procedure links to ${result.sopFile}, which is not there`);
    else if (!readFileSync(sop, 'utf8').includes(result.sopId)) result.errors.push(`${result.sopFile} does not carry the document ID ${result.sopId}`);
  }
  for (const warning of result.warnings) console.warn('WARN:', warning);
  for (const error of result.errors) console.error('ERROR:', error);
  if (result.errors.length) process.exit(1);
  console.log(`Work instructions lead back to ${result.sopId}`);
}
