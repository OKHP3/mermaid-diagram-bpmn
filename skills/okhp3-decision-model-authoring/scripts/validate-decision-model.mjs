#!/usr/bin/env node
/**
 * validate-decision-model.mjs
 * Validates decision model structure, overlapping rules under hit policy U and A,
 * and PNS traceability. It does not check that the rules cover every input.
 *
 * Usage: node validate-decision-model.mjs <decision-model.yaml> [pns.yaml]
 * With a PNS it also checks that every decision and activity id exists there.
 * Named exports: validateDecisionModel(dm, pns?) → { valid, errors, warnings, rules_fired }
 */

import { loadDocument } from './parse-yaml-minimal.mjs';
import { normalizePns } from './pns-shape.mjs';

const VALID_HIT_POLICIES = ['U', 'F', 'A', 'C', 'R', 'O'];
const VALID_TYPES = ['string', 'number', 'boolean', 'date', 'enum'];

/**
 * @param {object} dm  - Parsed decision-model.yaml object
 * @param {object} [pns] - Optional parsed pns.yaml for traceability checks
 * @returns {{ valid: boolean, errors: string[], warnings: string[], rules_fired: string[] }}
 */
export function validateDecisionModel(dm, input) {
  const pns = normalizePns(input);
  const errors = [];
  const warnings = [];
  const rules_fired = [];

  if (!dm || typeof dm !== 'object') {
    errors.push('DM-1: decision model must be a non-null object');
    return { valid: false, errors, warnings, rules_fired };
  }

  const decisions = Array.isArray(dm.decisions) ? dm.decisions : [];

  // DM-1: At least one decision
  if (decisions.length === 0) {
    errors.push('DM-1: decisions[] must contain at least one entry');
    return { valid: false, errors, warnings, rules_fired };
  }
  rules_fired.push('DM-1: decisions array non-empty');

  if (pns && dm.process_id !== pns.process_id) {
    errors.push(`DM-6: process_id "${dm.process_id ?? ''}" is not the PNS's process_id "${pns.process_id ?? ''}"`);
  }

  // DM-2: Required fields per decision
  for (const d of decisions) {
    const id = d.decision_id || '(no id)';

    if (!d.decision_id) errors.push(`DM-2: decision is missing decision_id`);
    if (!d.decision_name) errors.push(`DM-2: ${id} is missing decision_name`);
    if (!d.activity_id) errors.push(`DM-2: ${id} is missing activity_id`);

    // DM-3: Valid hit policy
    if (!d.hit_policy) {
      errors.push(`DM-3: ${id} is missing hit_policy`);
    } else if (!VALID_HIT_POLICIES.includes(d.hit_policy)) {
      errors.push(`DM-3: ${id} has invalid hit_policy "${d.hit_policy}". It must be one of ${VALID_HIT_POLICIES.join(', ')}`);
    } else {
      rules_fired.push(`DM-3: ${id} hit_policy=${d.hit_policy} is valid`);
    }

    // DM-4: Inputs and outputs defined
    const inputs = Array.isArray(d.inputs) ? d.inputs : [];
    const outputs = Array.isArray(d.outputs) ? d.outputs : [];
    if (inputs.length === 0) errors.push(`DM-4: ${id} has no inputs`);
    if (outputs.length === 0) errors.push(`DM-4: ${id} has no outputs`);

    for (const inp of inputs) {
      if (!inp.name) errors.push(`DM-4: ${id} has an input with no name`);
      if (inp.type && !VALID_TYPES.includes(inp.type)) {
        warnings.push(`DM-4: ${id} input "${inp.name}" has unrecognised type "${inp.type}"`);
      }
    }

    // DM-5: Rules must have annotations
    const rules = Array.isArray(d.rules) ? d.rules : [];
    if (rules.length === 0) {
      errors.push(`DM-5: ${id} has no rules`);
    } else {
      for (const r of rules) {
        if (!r.annotation) {
          warnings.push(`DM-5: ${id} rule ${r.rule_id || '(no id)'} has no annotation`);
        }
      }
      rules_fired.push(`DM-5: ${id} has ${rules.length} rule(s)`);
    }

    // DM-7: two rules that can both match. Conditions are compared as written:
    // equal values, or one side left open ("any", "-", "*" or not given).
    if (d.hit_policy === 'U' || d.hit_policy === 'A') {
      const value = (rule, key) => String(rule.conditions?.[key] ?? 'any').trim();
      const open = (text) => ['any', '-', '*', ''].includes(text.toLowerCase());
      const together = (a, b) => Object.keys({ ...a.conditions, ...b.conditions })
        .every((key) => open(value(a, key)) || open(value(b, key)) || value(a, key) === value(b, key));
      const output = (rule) => (typeof rule.output === 'string' ? rule.output.trim() : JSON.stringify(Object.entries(rule.output ?? {}).map(([k, v]) => [k, String(v).trim()]).sort()));
      const name = (rule) => rule.rule_id ?? rule.id ?? `#${rules.indexOf(rule) + 1}`;
      rules.forEach((b, at) => {
        for (const a of rules.slice(0, at)) {
          if (!together(a, b) || (d.hit_policy === 'A' && output(a) === output(b))) continue;
          errors.push(`DM-7: ${id} rules ${name(a)} and ${name(b)} can both match the same input${output(a) === output(b) ? '' : ' with different outputs'}, which hit policy ${d.hit_policy} does not allow`);
        }
      });
    }

    // DM-6: PNS traceability (if PNS provided)
    if (pns) {
      const pnsDecisions = Array.isArray(pns.decision_points) ? pns.decision_points : [];
      const pnsIds = new Set(pnsDecisions.map(p => p.id));
      if (d.decision_id && !pnsIds.has(d.decision_id)) {
        errors.push(`DM-6: decision_id "${d.decision_id}" not found in pns.decision_points[]`);
      } else if (d.decision_id) {
        rules_fired.push(`DM-6: ${d.decision_id} traced to PNS decision_points`);
        const outcomes = new Set((pnsDecisions.find(p => p.id === d.decision_id).outcomes || []).map(o => String(o?.label ?? '').trim()));
        const values = [
          ...outputs.flatMap(o => (Array.isArray(o.values) ? o.values : [])),
          // A rule can say output: "FAIL" instead of a map of outputs.
          ...rules.flatMap(r => (typeof r.output === 'object' ? Object.values(r.output ?? {}) : [r.output ?? 'FAIL'])),
        ].map(v => String(v).trim());
        for (const value of new Set(values)) {
          if (value !== 'FAIL' && !outcomes.has(value)) errors.push(`DM-6: ${d.decision_id} output "${value}" is not an outcome of that decision point in the PNS`);
        }
      }

      const pnsActivities = Array.isArray(pns.activity_sequence?.activities)
        ? pns.activity_sequence.activities
        : [];
      const actIds = new Set(pnsActivities.map(a => a.id));
      if (d.activity_id && !actIds.has(d.activity_id)) {
        errors.push(`DM-6: activity_id "${d.activity_id}" not found in pns.activity_sequence.activities[]`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    rules_fired,
  };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('validate-decision-model.mjs')) {
  const [filePath, pnsPath] = process.argv.slice(2);
  if (!filePath) {
    console.error('Usage: node validate-decision-model.mjs <decision-model.yaml> [pns.yaml]');
    process.exit(1);
  }
  try {
    const result = validateDecisionModel(await loadDocument(filePath), pnsPath && await loadDocument(pnsPath));
    for (const w of result.warnings) console.warn('WARN:', w);
    for (const e of result.errors) console.error('ERROR:', e);
    if (!result.valid) process.exit(1);
    console.log('PASS:', result.rules_fired.length, 'checks passed');
    if (!pnsPath) console.log('Traceability to the PNS was not checked. Add the PNS file to check it.');
  } catch (error) {
    console.error('ERROR:', error.message);
    process.exit(1);
  }
}
