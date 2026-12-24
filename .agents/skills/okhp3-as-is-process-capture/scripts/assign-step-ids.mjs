#!/usr/bin/env node
/**
 * assign-step-ids.mjs
 * Normalises a step list into stable act-NNN / gw-NNN / evt-NNN identifiers.
 *
 * Usage: node assign-step-ids.mjs <steps.yaml | as-is-process.yaml | pir.yaml>   (JSON is read too)
 * Named exports: assignStepIds(steps) → { valid, errors, warnings, steps }
 *
 * Input steps[] may have any or no id. Existing IDs are preserved if they match the
 * prefix conventions. A replaced ID is kept in source_id. New IDs are assigned sequentially.
 */

import { loadFile } from './parse-yaml-minimal.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

const PREFIXES = { activity: 'act', gateway: 'gw', event: 'evt' };

/** Whole words only: "lends" is not "end", and checking something is a task, not a decision. */
function detectElementType(step) {
  const desc = String(step.description || step.name || '').trim().toLowerCase();
  if (['activity', 'gateway', 'event'].includes(step.element_type)) return step.element_type;
  if (desc.includes('?') || /^(is|are|whether|(decide|check) (if|whether))\b/.test(desc)) return 'gateway';
  if (/\b(start|starts|end|ends|trigger|triggers)\b/.test(desc)) return 'event';
  return 'activity';
}

function padId(prefix, n) {
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

/**
 * @param {Array<object>} steps - Array of step objects from PIR or as-is capture
 * @returns {{ valid: boolean, errors: string[], warnings: string[], steps: Array<object> }}
 */
export function assignStepIds(steps) {
  const errors = [];
  const warnings = [];

  if (!Array.isArray(steps)) {
    errors.push('steps must be an array');
    return { valid: false, errors, warnings, steps: [] };
  }

  const counters = { act: 0, gw: 0, evt: 0 };
  const isValid = (id) => /^(act|gw|evt)-\d{3,}$/.test(id);
  // Ids that are already good are set aside first, so that no new one takes them.
  const reserved = new Set(steps.map((step) => step?.id).filter(isValid));
  const usedIds = new Set();

  const normalised = steps.map((step, i) => {
    const source = typeof step === 'object' && step ? step : { description: String(step) };
    const existingId = source.id || '';
    if (isValid(existingId) && !usedIds.has(existingId)) {
      usedIds.add(existingId);
      return source;
    }
    const prefix = PREFIXES[detectElementType(source)];
    let newId;
    do newId = padId(prefix, ++counters[prefix]); while (reserved.has(newId) || usedIds.has(newId));
    usedIds.add(newId);
    if (!existingId) {
      const { id: _empty, ...rest } = source;
      return { id: newId, ...rest };
    }
    warnings.push(`Step ${i + 1}: replaced ${isValid(existingId) ? 'repeated' : 'non-conforming'} ID "${existingId}" with "${newId}"`);
    return { ...source, id: newId, source_id: existingId };
  });

  if (normalised.length === 0) {
    warnings.push('No steps provided — returned empty array');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    steps: normalised,
  };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('assign-step-ids.mjs')) {
  const [filePath, flag, pirPath] = process.argv.slice(2);
  if (!filePath || (flag && (flag !== '--pir' || !pirPath))) {
    console.error('Usage: node assign-step-ids.mjs <steps.yaml | as-is-process.yaml | pir.yaml> [--pir pir.yaml]');
    process.exit(1);
  }
  try {
    // A list of steps, or a document with steps[]. The rest of a document is kept.
    const doc = await loadFile(filePath);
    const steps = Array.isArray(doc) ? doc : doc?.steps;
    if (!Array.isArray(steps) || !steps.length) throw new Error(`${filePath} has no steps`);
    const result = assignStepIds(steps);
    if (!result.valid) throw new Error(result.errors.join('; '));
    for (const w of result.warnings) console.warn('WARN:', w);
    const out = Array.isArray(doc) ? { steps: result.steps } : { ...doc, steps: result.steps };
    // What the intake already recorded travels on, unless the as-is file has its own.
    if (pirPath) {
      const pir = await loadFile(pirPath);
      for (const key of ['process_id', 'controls', 'exceptions', 'open_questions']) {
        if (out[key] === undefined && pir?.[key] !== undefined) out[key] = pir[key];
      }
    }
    process.stdout.write(toYaml(Array.isArray(doc) && !pirPath ? result.steps : out));
  } catch (error) {
    console.error('ERROR:', error.message);
    process.exit(1);
  }
}
