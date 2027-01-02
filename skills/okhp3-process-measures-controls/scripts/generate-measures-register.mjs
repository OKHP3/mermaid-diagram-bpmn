#!/usr/bin/env node
/**
 * generate-measures-register.mjs
 * Scaffolds measures (KPIs) and controls registers from PNS kpis and
 * controls_and_compliance sections.
 *
 * Usage: node generate-measures-register.mjs <pns.yaml> [--out-dir <folder>]
 * Named exports: generateMeasuresRegister(pns) → { valid, errors, warnings, measuresRegister, controlsRegister }
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

/** The register copies the PNS. What the PNS does not hold is said to be missing. */
const NOT_RECORDED = 'not recorded';
const COSO_TYPES = ['preventive', 'detective', 'corrective', 'directive'];
import { normalizePns } from './pns-shape.mjs';

const KPI_COUNTER_START = 1;
const CTRL_COUNTER_START = 1;

function pad(prefix, n) {
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

/**
 * @param {object} pns - Parsed pns.yaml object
 * @returns {{ valid: boolean, errors: string[], warnings: string[], measuresRegister: object, controlsRegister: object }}
 */
export function generateMeasuresRegister(input) {
  const pns = normalizePns(input);
  const errors = [];
  const warnings = [];

  if (!pns || typeof pns !== 'object') {
    errors.push('pns must be a non-null object');
    return { valid: false, errors, warnings, measuresRegister: null, controlsRegister: null };
  }

  const processId = pns.process_id || '';
  if (!processId) warnings.push('pns.process_id is empty');

  // Derive KPIs from pns.kpis[]
  const pnsKpis = Array.isArray(pns.kpis) ? pns.kpis : [];
  const kpis = pnsKpis.map((k, i) => {
    const entry = {
      kpi_id: k.kpi_id || k.id || pad('kpi', KPI_COUNTER_START + i),
      name: k.name || '',
      category: k.category || NOT_RECORDED,
      formula: k.formula || '',
      data_source: k.data_source || '',
      target: k.target || 'TBD',
      frequency: k.frequency || NOT_RECORDED,
      owner_role_id: k.owner_role_id || NOT_RECORDED,
      activities_measured: Array.isArray(k.activities_measured) ? k.activities_measured : [],
    };
    if (!entry.formula) warnings.push(`KPI "${entry.kpi_id}" has no formula: left empty`);
    if (!entry.data_source) warnings.push(`KPI "${entry.kpi_id}" has no data_source: left empty`);
    return entry;
  });

  if (kpis.length === 0) {
    warnings.push('No KPIs found in pns.kpis[]: the measures register will be empty');
  }

  // Derive controls from pns.controls_and_compliance[]
  const pnsControls = Array.isArray(pns.controls_and_compliance) ? pns.controls_and_compliance : [];
  const controls = pnsControls.map((c, i) => {
    // The PNS says approval, audit, segregation or validation. That is not a COSO type, and guessing one would invent it.
    const given = String(c.type ?? '').trim();
    const coso = COSO_TYPES.includes(given.toLowerCase());
    return {
    control_id: c.control_id || c.id || pad('ctrl', CTRL_COUNTER_START + i),
    type: coso ? given.toLowerCase() : NOT_RECORDED,
    ...(given && !coso ? { pns_type: given } : {}),
    description: c.description || '',
    standard_ref: c.standard_ref || '',
    activities_covered: Array.isArray(c.activities_covered) ? c.activities_covered : [],
    frequency: c.frequency || NOT_RECORDED,
    evidence_required: c.evidence_required || NOT_RECORDED,
    owner_role_id: c.owner_role_id || NOT_RECORDED,
    };
  });
  const untyped = controls.filter((c) => c.type === NOT_RECORDED).map((c) => c.control_id);
  if (untyped.length) warnings.push(`Choose a COSO type (${COSO_TYPES.join(', ')}) for ${untyped.join(', ')}`);

  if (controls.length === 0) {
    warnings.push('No controls found in pns.controls_and_compliance[]: the controls register will be empty');
  }

  const measuresRegister = {
    measures_register_version: '0.1',
    process_id: processId,
    generated_from: 'pns.yaml',
    kpis,
  };

  const controlsRegister = {
    controls_register_version: '0.1',
    process_id: processId,
    generated_from: 'pns.yaml',
    controls,
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    measuresRegister,
    controlsRegister,
  };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-measures-register.mjs')) {
  const [filePath, flag, outDir] = process.argv.slice(2);
  if (!filePath || (flag && (flag !== '--out-dir' || !outDir))) {
    console.error('Usage: node generate-measures-register.mjs <pns.yaml> [--out-dir <folder>]');
    process.exit(1);
  }
  let pns;
  try {
    pns = await loadDocument(filePath);
  } catch (error) {
    console.error(`Cannot read ${filePath}: ${error.message}`);
    process.exit(2);
  }
  const result = generateMeasuresRegister(pns);
  for (const w of result.warnings) console.warn('WARN:', w);
  const { measuresRegister: measures, controlsRegister: controls } = result;
  if (!result.valid || (!measures.kpis.length && !controls.controls.length)) {
    for (const e of result.errors) console.error('ERROR:', e);
    console.error('ERROR: the PNS has no kpis[] and no controls_and_compliance[], so there is nothing to register');
    process.exit(1);
  }
  if (!outDir) process.stdout.write(toYaml({ measures, controls }));
  else {
    for (const [name, register] of [['measures-register.yaml', measures], ['controls-register.yaml', controls]]) {
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, name), toYaml(register));
      console.log(`Wrote ${join(outDir, name)}`);
    }
  }
}
