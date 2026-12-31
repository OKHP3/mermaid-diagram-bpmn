#!/usr/bin/env node
/**
 * check-work-instructions.mjs
 * Checks that work instructions lead back to their parent SOP and to the process record.
 * People edit work instructions after they are generated, and that is when the links get lost.
 *
 * It reads the layout that generate-sop.mjs writes: a level 2 heading for each role, and a level 3 heading for each step.
 *
 * Usage: node check-work-instructions.mjs <work-instructions.md> <pns.yaml>
 * Exit codes: 0 every link holds, 1 a link is missing or wrong, 2 a file cannot be read.
 * Named exports: checkWorkInstructions(text, pns, sop) → { valid, errors, warnings, sopFile, sopId }, sopFileOf(text)
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { normalizePns } from './pns-shape.mjs';

/** The text without code blocks and comments, where a "#" is no heading. */
const lines = (text) => text.replace(/\r\n/g, '\n')
  .replace(/^ {0,3}(```+|~~~+)[\s\S]*?^ {0,3}\1[^\n]*$/gm, '')
  .replace(/<!--[\s\S]*?-->/g, '');
const headerOf = (text) => lines(text).split(/^#{2,} /m)[0];
const listOf = (value) => (Array.isArray(value) ? value : []);

/** The value of a header field, from a table row or from a line such as "**Process ID:** proc-1". */
function field(text, name) {
  const row = text.match(new RegExp(`^\\|\\s*\\**${name}\\**\\s*\\|\\s*(.*?)\\s*\\|\\s*$`, 'im'));
  const line = text.match(new RegExp(`^[-*\\s]*\\**${name}:?\\**:?[ \\t]*(\\S.*?)\\s*$`, 'im'));
  return (row ? row[1].replace(/\\\|/g, '|') : line?.[1])?.replace(/^`(.*)`$/, '$1');
}

/** The document ID and the address in the "Parent procedure" link. A title after the address is allowed. */
function parentOf(text) {
  const [, sopId, address] = field(headerOf(text), 'Parent procedure')?.match(/\[(.+)\]\((<[^>]*>|[^)\s]+)(?:\s+["'(].*)?\)/) || [];
  return { sopId, address: address?.replace(/^<(.*)>$/, '$1') };
}

/** The file that the link names, or undefined for a web address or a link inside the page. */
export function sopFileOf(text) {
  const file = parentOf(text).address?.split('#')[0];
  if (!file || /^[a-z][a-z+.-]+:/i.test(file)) return undefined;
  try {
    return decodeURIComponent(file);
  } catch {
    return file;
  }
}

/**
 * @param {string} text - work-instructions.md
 * @param {object} input - Parsed pns.yaml object
 * @param {string} [sop] - The text of the parent SOP, when it is at hand
 */
export function checkWorkInstructions(text, input, sop) {
  const pns = normalizePns(input);
  const errors = [];
  const warnings = [];
  const markdown = lines(text);

  const processId = String(pns?.process_id ?? '');
  if (!processId) errors.push('The process record has no process_id, so nothing can be traced to it');

  const { sopId, address } = parentOf(text);
  const ownSop = new RegExp(`(^|-)SOP-${processId.replace(/[^\w]/g, '\\$&')}-v?\\d`);
  if (!sopId) errors.push('The header has no "Parent procedure" with a link to the SOP');
  else {
    if (processId && !ownSop.test(sopId)) errors.push(`The parent procedure is "${sopId}", which is not an SOP of ${processId}`);
    if (address.startsWith('#')) errors.push(`The parent procedure links to ${address}, which is inside this file and not the SOP`);
    if (sop !== undefined && !sop.replace(/\\\|/g, '|').includes(sopId)) errors.push(`${address} does not carry the document ID ${sopId}`);
  }

  const named = field(headerOf(text), 'Process ID');
  if (!named) errors.push('The header has no "Process ID"');
  else if (processId && named !== processId) errors.push(`The header names process "${named}", but the record is ${processId}`);

  const activities = listOf(pns?.activity_sequence?.activities).filter((a) => a && typeof a === 'object');
  const ids = activities.map((a) => String(a.id ?? ''));
  if (ids.includes('')) errors.push('A step in the record has no id, so no instruction can point to it');
  for (const id of new Set(ids.filter((id, i) => id && ids.indexOf(id) !== i))) errors.push(`Two steps in the record have the id ${id}`);
  const inSop = (id) => sop === undefined || new RegExp(`(^|[^\\w-])${id.replace(/[^\w]/g, '\\$&')}(?![\\w-])`, 'm').test(sop);

  const roles = listOf(pns?.roles_and_raci?.roles);
  const plain = (name) => String(name ?? '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  /** The roles that a heading can name: an exact match first, then one without the text in parentheses. */
  const rolesOf = (heading) => {
    const full = plain(heading);
    for (const name of [full, full.replace(/\s*\([^()]*\)$/, '')]) {
      for (const key of ['role_name', 'role_id']) {
        const found = roles.filter((r) => r && name && plain(r[key]) === name).map((r) => r.role_id);
        if (found.length) return found;
      }
    }
    return [];
  };
  const nameOf = (id) => roles.find((r) => r?.role_id === id)?.role_name || id;
  /** Every role that carries out a step: its actor, and those Responsible for it. */
  const performs = (a) => [a.actor_role_id, ...listOf(pns.roles_and_raci?.raci_matrix).filter((entry) => entry?.activity_id === a.id).flatMap((entry) => listOf(entry.responsible))];

  const covered = new Set();
  const present = new Set();
  let under = [];
  let unknown;
  // A deeper heading, such as "#### Step 1.1", is part of its step.
  for (const section of markdown.split(/^(?=#{1,3} )/m).slice(1)) {
    const [, marks, title] = section.match(/^(#+) +(.*?)[ \t#]*(?:\n|$)/) ?? [];
    if (marks !== '###') {
      under = rolesOf(title);
      unknown = under.length ? undefined : title;
      for (const id of under) present.add(id);
    }
    const links = [...section.matchAll(/^[-*\s]*\**Procedure step:?\**:?[ \t]*(\S.*?)\s*$/gim)].map(([, id]) => id.replace(/^`(.*)`$/, '$1'));
    for (const id of links) {
      if (!ids.includes(id)) errors.push(`"${title}" points to ${id}, which is not a step in the record`);
      else if (!inSop(id)) errors.push(`"${title}" points to ${id}, which ${address} does not name. Generate the SOP again`);
    }
    const number = title?.match(/^[\W_]*(?:step\b[\W_]*)?(\d+)/i)?.[1];
    if (marks === '###' && !links.length && (number || /^[\W_]*step\b/i.test(title))) {
      errors.push(`"${title}" has no "Procedure step", so it does not say which step of the SOP it details`);
    }
    if (marks === '###' && links.length > 1) errors.push(`"${title}" points to ${links.length} steps. Give each step a heading of its own`);
    const at = ids.indexOf(links[0]);
    if (at < 0) continue;
    if (marks === '###' && number && Number(number) !== at + 1) errors.push(`"${title}" points to ${links[0]}, which is step ${at + 1} of the record`);
    const performers = performs(activities[at]);
    if (unknown !== undefined) warnings.push(`"${title}" stands under "${unknown}", which is not a role in the record`);
    else if (under.length && !under.some((id) => performers.includes(id))) errors.push(`"${title}" stands under "${nameOf(under[0])}", who does not perform ${links[0]}`);
    for (const id of under) covered.add(`${links[0]}\n${id}`);
    covered.add(links[0]);
  }
  activities.forEach(({ actor_role_id: actor }, i) => {
    const id = ids[i];
    // A file may cover one role only. A role that is in it has all of its steps.
    if (id && present.has(actor) && !covered.has(`${id}\n${actor}`)) errors.push(`${id} has no instructions under "${nameOf(actor)}", who performs it`);
    else if (id && !covered.has(id)) warnings.push(`${id} has no work instructions. Check that its role is in the record and in this file`);
  });
  if (!covered.size) errors.push('No step leads back to the record');

  return { valid: errors.length === 0, errors, warnings, sopFile: sopFileOf(text), sopId };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('check-work-instructions.mjs')) {
  const [instructionsPath, pnsPath] = process.argv.slice(2);
  if (!instructionsPath || !pnsPath) {
    console.error('Usage: node check-work-instructions.mjs <work-instructions.md> <pns.yaml>');
    process.exit(1);
  }
  let text;
  let pns;
  try {
    text = readFileSync(instructionsPath, 'utf8');
    pns = await loadDocument(pnsPath);
  } catch (error) {
    console.error(`Cannot check ${instructionsPath}: ${error.message}`);
    process.exit(2);
  }
  // A link to a web address is left to a person. A link to a file has to open.
  const sopFile = sopFileOf(text);
  let sop;
  let missing;
  if (sopFile) {
    try {
      sop = readFileSync(resolve(dirname(instructionsPath), sopFile), 'utf8');
    } catch (error) {
      missing = `The parent procedure links to ${sopFile}, which ${error.code === 'ENOENT' ? 'is not there' : `cannot be read (${error.code})`}`;
    }
  }
  const { errors, warnings, sopId } = checkWorkInstructions(text, pns, sop);
  if (missing) errors.push(missing);
  for (const warning of warnings) console.warn('WARN:', warning);
  for (const error of errors) console.error('ERROR:', error);
  if (errors.length) process.exit(1);
  console.log(`Work instructions lead back to ${sopId}`);
}
