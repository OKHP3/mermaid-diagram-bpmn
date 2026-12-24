#!/usr/bin/env node
/**
 * generate-pir.mjs
 * Scaffolds a blank PIR YAML structure from a brief process description.
 *
 * Usage: node generate-pir.mjs [process-name] [--out pir.yaml]
 * Named exports: generatePir(options) → { valid, errors, warnings, pir }
 */

import { writeFileSync } from 'node:fs';
import { toYaml } from './write-yaml-minimal.mjs';

/**
 * @param {object} options
 * @param {string} [options.processName] - Human-readable process name
 * @param {string} [options.department]  - Owning department
 * @param {string} [options.owner]       - Process owner role
 * @returns {{ valid: boolean, errors: string[], warnings: string[], pir: object }}
 */
export function generatePir(options = {}) {
  const errors = [];
  const warnings = [];

  const processName = (options.processName || '').trim();
  if (!processName) {
    warnings.push('processName not supplied — process_name will be empty in the generated PIR');
  }

  const processId = processName
    ? 'proc-' + processName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    : 'proc-new-process';

  const pir = {
    pir_version: '0.1',
    process_id: processId,
    process_name: processName || '',
    process_owner: options.owner || '',
    department: options.department || '',
    elicitation_method: '',
    elicitation_date: '',
    elicited_by: '',
    status: 'draft',
    trigger: {
      description: '',
      event_type: '',
    },
    actors: [],
    inputs: [],
    outputs: [],
    steps: [],
    exceptions: [],
    business_rules: [],
    systems: [],
    controls: [],
    open_questions: [],
    validation: {
      completeness_score: null,
      ready_for_narrative: null,
    },
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    pir,
  };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-pir.mjs')) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--out');
  const out = at < 0 ? undefined : args[at + 1];
  if (at >= 0 && (!out || out.startsWith('--'))) {
    console.error('Usage: node generate-pir.mjs [process-name] [--out pir.yaml]');
    process.exit(1);
  }
  const rest = at < 0 ? args : args.filter((_, i) => i !== at && i !== at + 1);
  const result = generatePir({ processName: rest.find(a => !a.startsWith('--')) || '' });

  if (!result.valid) {
    for (const e of result.errors) console.error('ERROR:', e);
    process.exit(1);
  }
  for (const w of result.warnings) console.warn('WARN:', w);

  if (!out) process.stdout.write(toYaml(result.pir));
  else {
    try {
      // An intake that someone has filled in is not replaced by a blank one.
      writeFileSync(out, toYaml(result.pir), { flag: 'wx' });
      console.log(`Wrote ${out}`);
    } catch (error) {
      console.error('ERROR:', error.code === 'EEXIST' ? `${out} already exists and was left as it is` : error.message);
      process.exit(1);
    }
  }
}
