/**
 * generate-raci.mjs
 * Builds a RACI matrix from a Process Narrative Specification (PNS).
 * No external dependencies — pure ESM.
 *
 * Usage: node scripts/generate-raci.mjs <pns.yaml>
 * Export: generateRaci(pns) => { valid, errors[], warnings[], raci }
 */

import { writeFileSync } from 'node:fs';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { normalizePns } from './pns-shape.mjs';

/**
 * @param {object} pns  Parsed PNS object
 * @returns {{ valid: boolean, errors: string[], warnings: string[], raci: object }}
 */
export function generateRaci(input) {
  const pns = normalizePns(input);
  const errors = [];
  const warnings = [];

  if (!pns || typeof pns !== 'object') {
    errors.push('PNS is not a valid object');
    return { valid: false, errors, warnings, raci: null };
  }

  const sections = pns;
  const raciData = sections.roles_and_raci || {};
  const acts = (sections.activity_sequence && sections.activity_sequence.activities) || [];
  const roles = Array.isArray(raciData.roles) ? raciData.roles : [];
  const matrix = Array.isArray(raciData.raci_matrix) ? raciData.raci_matrix : [];

  if (roles.length === 0) warnings.push('roles_and_raci.roles is empty');
  if (matrix.length === 0) warnings.push('roles_and_raci.raci_matrix is empty');

  // The owner is written as a role id or as the role's name.
  const owner = String(pns.process_owner ?? '').trim();
  const ownerIds = roles.filter((r) => owner && [r.role_id, r.role_name].includes(owner)).map((r) => r.role_id);
  const both = [];

  const raciMap = new Map(matrix.map((r) => [r.activity_id, r]));

  const matrixRows = [];
  for (const act of acts) {
    const entry = raciMap.get(act.id) || {};
    const responsible = Array.isArray(entry.responsible) ? entry.responsible.filter((r) => r && String(r).trim() !== '') : [];
    const accountable = entry.accountable ? String(entry.accountable).trim() : '';
    const consulted = Array.isArray(entry.consulted) ? entry.consulted.filter((r) => r && String(r).trim() !== '') : [];
    const informed = Array.isArray(entry.informed) ? entry.informed.filter((r) => r && String(r).trim() !== '') : [];

    if (!raciMap.has(act.id)) errors.push(`Activity "${act.id}" has no RACI entry`);
    else {
      const accountables = [entry.accountable].flat().flatMap((a) => String(a ?? '').split(/[,;]/)).filter((a) => a.trim());
      if (accountables.length !== 1) errors.push(`Activity "${act.id}" needs exactly one Accountable role, found ${accountables.length}`);
      if (!responsible.length) errors.push(`Activity "${act.id}" has no Responsible role`);
    }
    if (matrix.filter((r) => r.activity_id === act.id).length > 1) errors.push(`Activity "${act.id}" has more than one RACI entry`);
    for (const id of [...responsible, accountable, ...consulted, ...informed].filter(Boolean)) {
      if (!roles.some((r) => r.role_id === id)) errors.push(`Activity "${act.id}" names unknown role "${id}"`);
    }

    if (accountable && responsible.includes(accountable) && !ownerIds.includes(accountable)) both.push({ id: act.id, role: accountable });

    matrixRows.push({
      activity_id: act.id,
      description: act.description || '',
      R: responsible,
      A: accountable,
      C: consulted,
      I: informed,
    });
  }

  if (both.length && !ownerIds.length) {
    warnings.push(`${owner ? `process_owner "${owner}" is not in roles_and_raci.roles` : 'process_owner is not recorded'}, so check by hand who may be both Responsible and Accountable: ${both.map((b) => b.id).join(', ')}`);
  } else {
    for (const b of both) warnings.push(`Activity "${b.id}": "${b.role}" is both Responsible and Accountable but is not the process owner`);
  }

  const raci = {
    process_id: pns.process_id || '',
    process_name: pns.process_name || '',
    generated_from: 'okhp3-process-narrative-authoring:generate-raci',
    roles: roles.map((r) => ({ id: r.role_id || '', name: r.role_name || '' })),
    matrix: matrixRows,
  };

  if (!acts.length) errors.push('activity_sequence.activities is empty, so there is no matrix to build');

  return { valid: !errors.length, errors, warnings, raci };
}

/** Text for one table cell. */
const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\s*[\r\n]+\s*/g, ' ').trim();
const table = (headers, rows) => [headers, headers.map(() => '---'), ...rows]
  .map((row) => `| ${row.map(cell).join(' | ')} |`).join('\n');

/** raci.md: one row per activity, one column per role. */
export function raciMarkdown(raci) {
  const mark = (row, id) => {
    const letters = [row.R.includes(id) && 'R', row.A === id && 'A', row.C.includes(id) && 'C', row.I.includes(id) && 'I'].filter(Boolean).join('/');
    return letters ? (/[RA]/.test(letters) ? `**${letters}**` : letters) : '-';
  };
  return `## RACI Matrix: ${raci.process_name} (${raci.process_id})\n\n${table(
    ['Activity', ...raci.roles.map((r) => r.name || r.id)],
    raci.matrix.map((row) => [`${row.activity_id}: ${row.description}`, ...raci.roles.map((r) => mark(row, r.id))]),
  )}\n`;
}

/**
 * governance-matrix.md: what the PNS records about each role's authority. A PNS has
 * no field for delegation or absence cover, so those are left for a person.
 */
export function governanceMarkdown(input, raci) {
  const pns = normalizePns(input);
  const exceptions = Array.isArray(pns.exception_paths) ? pns.exception_paths : [];
  const rules = Array.isArray(pns.business_rules) ? pns.business_rules : [];
  const list = (items) => items.join('; ') || 'Not recorded';
  return `## Governance Matrix: ${raci.process_name} (${raci.process_id})\n\n${table(
    ['Role', 'Accountable for', 'Escalation path', 'Delegation rule', 'Absence cover', 'Rules that may limit authority'],
    raci.roles.map((role) => {
      const own = raci.matrix.filter((row) => row.A === role.id).map((row) => row.activity_id);
      return [
        role.name || role.id,
        list(own),
        list(exceptions.filter((e) => e.owner_role_id === role.id && e.escalation_path).map((e) => `${e.id}: ${e.escalation_path}`)),
        'Not recorded',
        'Not recorded',
        list(rules.filter((r) => [r.applies_to].flat().some((id) => own.includes(id))).map((r) => `${r.id}: ${r.description}`)),
      ];
    }),
  )}\n\nReview the last column: it lists the rules on the activities the role is Accountable for.\n`;
}

// ─── CLI runner ───────────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-raci.mjs')) {
  const [file, flag, governancePath] = process.argv.slice(2);
  if (!file || (flag && (flag !== '--governance' || !governancePath))) {
    console.log('Usage: node scripts/generate-raci.mjs <pns.yaml> [--governance governance-matrix.md]');
    console.log('Prints raci.md to stdout.');
    process.exit(file ? 1 : 0);
  }
  loadDocument(file).then((pns) => {
    const result = generateRaci(pns);
    for (const w of result.warnings) console.error('WARN:', w);
    if (!result.valid) {
      for (const e of result.errors) console.error('ERROR:', e);
      process.exit(1);
    }
    process.stdout.write(raciMarkdown(result.raci));
    if (governancePath) writeFileSync(governancePath, governanceMarkdown(pns, result.raci));
  }).catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
