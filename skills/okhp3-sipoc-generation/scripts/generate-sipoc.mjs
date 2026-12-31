/**
 * generate-sipoc.mjs
 * Derives a SIPOC table from a Process Narrative Specification (PNS).
 * No external dependencies — pure ESM.
 *
 * Suppliers  = unique sources from process_box.inputs
 * Inputs     = process_box.inputs[].name
 * Process    = activity_sequence.activities[].description (ordered), without the steps
 *              that say they are part of a larger one
 * Outputs    = process_box.outputs[].name
 * Customers  = unique consumers from process_box.outputs
 *
 * Usage: node scripts/generate-sipoc.mjs <pns.yaml>
 * Export: generateSipoc(pns) => { valid, errors[], warnings[], sipoc }
 */

import { loadDocument } from './parse-yaml-minimal.mjs';
import { normalizePns } from './pns-shape.mjs';

/**
 * @param {object} pns  Parsed PNS object
 * @returns {{ valid: boolean, errors: string[], warnings: string[], sipoc: object }}
 */
export function generateSipoc(input) {
  const pns = normalizePns(input);
  const errors = [];
  const warnings = [];

  if (!pns || typeof pns !== 'object') {
    errors.push('PNS is not a valid object');
    return { valid: false, errors, warnings, sipoc: null };
  }

  const sections = pns;
  const pb = sections.process_box || {};
  const acts = (sections.activity_sequence && sections.activity_sequence.activities) || [];

  // An entry written as plain text is its name.
  const named = (list) => (Array.isArray(list) ? list : []).map((x) => (typeof x === 'string' ? { name: x } : x));
  const rawInputs = named(pb.inputs);
  const rawOutputs = named(pb.outputs);

  if (rawInputs.length === 0) warnings.push('process_box.inputs is empty — Suppliers and Inputs columns will be empty');
  if (rawOutputs.length === 0) warnings.push('process_box.outputs is empty — Outputs and Customers columns will be empty');
  if (acts.length === 0) warnings.push('activity_sequence.activities is empty — Process column will be empty');

  const blank = (v) => !String(v ?? '').trim();
  for (const [list, section, who] of [[rawInputs, 'inputs', 'source'], [rawOutputs, 'outputs', 'consumer']]) {
    list.forEach((entry, i) => {
      for (const field of ['name', who]) if (blank(entry?.[field])) warnings.push(`process_box.${section}[${i}] has no ${field}`);
    });
  }
  if (acts.length > 0 && acts.length < 3) warnings.push(`activity_sequence.activities has ${acts.length} of the 3 activities a SIPOC needs`);

  const dedup = (arr) => [...new Set(arr.filter((x) => x && String(x).trim() !== ''))];

  const suppliers = dedup(rawInputs.map((i) => (i && i.source ? String(i.source) : '')));
  const inputs = dedup(rawInputs.map((i) => (i && i.name ? String(i.name) : '')));
  const process = acts
    .filter((a) => a && a.description && !String(a.part_of ?? '').trim())
    .map((a, idx) => ({ step: idx + 1, id: a.id || `act-${String(idx + 1).padStart(2, '0')}`, description: String(a.description) }));
  const outputs = dedup(rawOutputs.map((o) => (o && o.name ? String(o.name) : '')));
  const customers = dedup(rawOutputs.map((o) => (o && o.consumer ? String(o.consumer) : '')));

  const sipoc = {
    process_id: pns.process_id || '',
    process_name: pns.process_name || '',
    generated_from: 'okhp3-process-narrative-authoring:generate-sipoc',
    suppliers,
    inputs,
    process,
    outputs,
    customers,
  };

  if (!acts.length) errors.push('activity_sequence.activities is empty, so there is no process to summarize');

  return { valid: !errors.length, errors, warnings, sipoc };
}

/** Text for one table cell. */
const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\s*[\r\n]+\s*/g, ' ').trim();
const table = (headers, rows) => [headers, headers.map(() => '---'), ...rows]
  .map((row) => `| ${row.map(cell).join(' | ')} |`).join('\n');

/** sipoc.md: the five columns side by side. */
export function sipocMarkdown(sipoc) {
  const columns = [sipoc.suppliers, sipoc.inputs, sipoc.process.map((p) => `${p.step}. ${p.description}`), sipoc.outputs, sipoc.customers];
  const rows = Array.from({ length: Math.max(...columns.map((c) => c.length)) }, (_, i) => columns.map((c) => c[i] ?? ''));
  return `## SIPOC: ${sipoc.process_name} (${sipoc.process_id})\n\n${table(['Suppliers', 'Inputs', 'Process Steps', 'Outputs', 'Customers'], rows)}\n`;
}

// ─── CLI runner ───────────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-sipoc.mjs')) {
  const file = process.argv[2];
  if (!file) {
    console.log('Usage: node scripts/generate-sipoc.mjs <pns.yaml>');
    console.log('Prints sipoc.md to stdout.');
    process.exit(0);
  }
  loadDocument(file).then((pns) => {
    const result = generateSipoc(pns);
    for (const w of result.warnings) console.error('WARN:', w);
    if (!result.valid) {
      for (const e of result.errors) console.error('ERROR:', e);
      process.exit(1);
    }
    process.stdout.write(sipocMarkdown(result.sipoc));
  }).catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
