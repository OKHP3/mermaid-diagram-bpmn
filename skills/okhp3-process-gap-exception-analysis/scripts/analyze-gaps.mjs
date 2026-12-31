#!/usr/bin/env node
/**
 * analyze-gaps.mjs
 * Detects structural, execution, exception, and compliance gaps
 * from an as-is process YAML.
 *
 * Usage: node analyze-gaps.mjs <as-is-process.yaml>
 * Prints gap-analysis.yaml content. It checks some of the patterns in SKILL.md
 * (the table marks which). A person reviews the rest.
 * Named exports: analyzeGaps(asIs) → { valid, errors, warnings, gaps, exceptionCatalog, summary }
 */

import { writeFileSync } from 'node:fs';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

/**
 * @param {object} asIs - Parsed as-is-process.yaml object
 * @returns {{ valid: boolean, errors: string[], warnings: string[], gaps: Array, exceptionCatalog: Array, summary: object }}
 */
export function analyzeGaps(asIs) {
  const errors = [];
  const warnings = [];
  const gaps = [];
  const exceptionCatalog = [];

  if (!asIs || typeof asIs !== 'object') {
    errors.push('asIs must be a non-null object');
    return { valid: false, errors, warnings, gaps, exceptionCatalog, summary: {} };
  }

  const steps = Array.isArray(asIs.steps) ? asIs.steps : [];
  let gapIndex = 1;

  function addGap(type, severity, stepId, description, rootCause, impact, recommendedAction) {
    gaps.push({
      gap_id: `gap-${String(gapIndex++).padStart(3, '0')}`,
      gap_type: type,
      severity,
      affected_steps: stepId ? [stepId] : [],
      description,
      root_cause: rootCause,
      impact,
      recommended_action: recommendedAction,
    });
  }

  // Type 1 — Structural gaps
  for (const step of steps) {
    if (!step.actor_role_id) {
      addGap(
        'structural', 'major', step.id,
        `Step "${step.id}" has no actor_role_id`,
        'Role not captured during elicitation',
        'Activity has no owner, so it cannot be assigned in the RACI',
        'Identify the role responsible for this step'
      );
    }
    if (!step.description) {
      addGap(
        'structural', 'critical', step.id,
        `Step "${step.id}" has no description`,
        'Step captured without description',
        'Activity semantics unknown, so nobody can author a narrative or SOP',
        'Provide a single imperative statement describing this step'
      );
    }
  }

  if (steps.length === 0) {
    warnings.push('No steps found in as-is process — structural gap analysis skipped');
  }

  // Type 2 — Execution gaps
  const roleFrequency = {};
  for (const step of steps) {
    const role = step.actor_role_id || '';
    if (role) roleFrequency[role] = (roleFrequency[role] || 0) + 1;
  }
  const total = steps.length;
  for (const [role, count] of Object.entries(roleFrequency)) {
    if (total > 0 && count / total > 0.5) {
      warnings.push(`Role "${role}" performs more than 50% of steps — possible key-person dependency`);
    }
  }

  for (const step of steps) {
    if (step.capture_quality === 'low') {
      addGap(
        'execution', 'major', step.id,
        `Step "${step.id}" has capture_quality: low`,
        'Step was not well understood during elicitation',
        'Poorly understood steps cannot be reliably included in the process narrative',
        'Conduct a follow-up elicitation session targeting this step'
      );
    }
  }

  // Type 3 — Exception gaps (check PIR-style exceptions if present)
  const pirExceptions = Array.isArray(asIs.exceptions) ? asIs.exceptions : [];
  for (const exc of pirExceptions) {
    if (!exc.handling) {
      exceptionCatalog.push({
        exception_id: exc.id || `exc-${String(exceptionCatalog.length + 1).padStart(3, '0')}`,
        description: exc.description || '',
        trigger_condition: exc.trigger || '',
        affected_steps: [],
        current_handling: '',
        severity: 'critical',
        recommended_action: 'Define a handling procedure for this exception path',
      });
    }
  }

  // Type 4 — Compliance gaps
  const controls = Array.isArray(asIs.controls) ? asIs.controls : [];
  if (controls.length === 0 && steps.length > 0) {
    addGap(
      'compliance', 'major', null,
      'controls' in asIs ? 'No controls defined for this process' : 'The as-is record has no controls[]: copy them from the PIR, or record that there are none',
      'Controls were not captured during intake',
      'Process has no governance controls, so it cannot satisfy ISO 9001 §9.1',
      'Record at least one control, of type approval, audit, segregation or validation'
    );
  }

  // What the capture already recorded as a gap or left open is not dropped here.
  const SEVERITIES = ['critical', 'major', 'minor', 'observation'];
  for (const found of Array.isArray(asIs.identified_gaps) ? asIs.identified_gaps : []) {
    const entry = typeof found === 'object' && found ? found : { description: String(found) };
    const severity = String(entry.severity ?? '').toLowerCase();
    if (entry.severity && !SEVERITIES.includes(severity)) warnings.push(`identified gap has unknown severity "${entry.severity}"; counted as major`);
    const steps = entry.affected_steps ?? entry.affected_step ?? entry.step_id ?? entry.step ?? [];
    addGap(
      entry.gap_type || entry.type || 'execution', SEVERITIES.includes(severity) ? severity : 'major', null,
      entry.description || entry.gap || JSON.stringify(entry),
      entry.root_cause || 'Recorded during as-is capture', entry.impact || '',
      entry.recommended_action || 'Decide how to close this gap'
    );
    gaps.at(-1).affected_steps = Array.isArray(steps) ? steps : [steps];
    if (entry.id || entry.gap_id) gaps.at(-1).source_ref = entry.id || entry.gap_id;
  }
  const openQuestions = Array.isArray(asIs.open_questions) ? asIs.open_questions : [];

  const counts = { critical: 0, major: 0, minor: 0, observation: 0 };
  for (const found of [...gaps, ...exceptionCatalog]) counts[found.severity] = (counts[found.severity] || 0) + 1;

  const summary = {
    critical_count: counts.critical,
    major_count: counts.major,
    minor_count: counts.minor,
    observation_count: counts.observation,
    ready_for_future_state: steps.length > 0 && counts.critical === 0,
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    gaps,
    exceptionCatalog,
    openQuestions,
    summary,
  };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('analyze-gaps.mjs')) {
  const path = await import('node:path');
  const [filePath, flag, catalogPath] = process.argv.slice(2);
  if (!filePath || (flag && (flag !== '--exception-catalog' || !catalogPath))) {
    console.error('Usage: node analyze-gaps.mjs <as-is-process.yaml> [--exception-catalog exception-catalog.yaml]');
    process.exit(1);
  }
  try {
    const asIs = await loadDocument(filePath);
    if (!Array.isArray(asIs.steps) || !asIs.steps.length) throw new Error(`${filePath} has no steps[], so there is nothing to analyze`);
    const result = analyzeGaps(asIs);
    if (!result.valid) throw new Error(result.errors.join('; '));
    for (const w of result.warnings) console.warn('WARN:', w);
    if (catalogPath) {
      writeFileSync(catalogPath, toYaml({ process_id: asIs.process_id || '', exception_catalog: result.exceptionCatalog }));
    }
    process.stdout.write(toYaml({
      gap_analysis_version: '0.1',
      process_id: asIs.process_id || '',
      source_artifact: path.basename(filePath),
      gaps: result.gaps,
      exception_catalog: result.exceptionCatalog,
      open_questions: result.openQuestions,
      summary: result.summary,
    }));
  } catch (error) {
    console.error('ERROR:', error.message);
    process.exit(1);
  }
}
