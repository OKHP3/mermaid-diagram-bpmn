#!/usr/bin/env node
/**
 * generate-future-state.mjs
 * Scaffolds a future-state YAML from a gap-analysis input.
 * Turns each critical or major gap and exception into a change item to complete by hand.
 * The to-be steps, resolved gaps and assumptions are left empty: they are design decisions.
 *
 * Usage: node generate-future-state.mjs <gap-analysis.yaml>
 * Named exports: generateFutureState(gapAnalysis) → { valid, errors, warnings, futureState }
 */

import { loadDocument } from './parse-yaml-minimal.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

/**
 * @param {object} gapAnalysis - Parsed gap-analysis.yaml object
 * @returns {{ valid: boolean, errors: string[], warnings: string[], futureState: object }}
 */
export function generateFutureState(gapAnalysis) {
  const errors = [];
  const warnings = [];

  if (!gapAnalysis || typeof gapAnalysis !== 'object') {
    errors.push('gapAnalysis must be a non-null object');
    return { valid: false, errors, warnings, futureState: null };
  }

  const processId = gapAnalysis.process_id || '';
  if (!processId) warnings.push('gapAnalysis.process_id is empty');

  const gaps = Array.isArray(gapAnalysis.gaps) ? gapAnalysis.gaps : [];
  if (gaps.length === 0) {
    warnings.push('No gaps found in gap analysis — change_items will be empty');
  }

  const CHANGE_TYPE_MAP = {
    structural: 'add',
    execution: 'modify',
    exception: 'add',
    compliance: 'add',
  };

  const exceptions = Array.isArray(gapAnalysis.exception_catalog) ? gapAnalysis.exception_catalog : [];
  const urgent = (entry) => entry.severity === 'critical' || entry.severity === 'major';
  const item = (type, description, source) => ({
    change_type: type,
    description,
    // How severe a gap is does not say how hard or risky it is to close.
    effort: 'not recorded',
    risk: 'not recorded',
    dependencies: [],
    owner_role: 'not recorded',
    ...source,
  });
  const changeItems = [
    ...gaps.filter(urgent).map((g) => item(CHANGE_TYPE_MAP[g.gap_type] || 'modify',
      g.recommended_action || `Resolve gap: ${g.description}`, { source_gap_id: g.gap_id, source_description: g.description || '' })),
    ...exceptions.filter(urgent).map((e) => item('add',
      e.recommended_action || `Define handling: ${e.description}`, { source_exception_id: e.exception_id, source_description: e.description || '' })),
  ].map((entry, i) => ({ change_item_id: `ci-${String(i + 1).padStart(3, '0')}`, ...entry }));

  // Everything that did not become a change item stays on the list as open.
  const openItems = [
    ...gaps.filter((g) => !urgent(g)).map((g) => ({ source_gap_id: g.gap_id, severity: g.severity || 'unrated', description: g.description || '' })),
    ...exceptions.filter((e) => !urgent(e)).map((e) => ({ source_exception_id: e.exception_id, severity: e.severity || 'unrated', description: e.description || '' })),
    ...(Array.isArray(gapAnalysis.open_questions) ? gapAnalysis.open_questions : [])
      .map((q) => ({ description: typeof q === 'string' ? q : q?.question || q?.description || JSON.stringify(q) })),
  ];
  if (openItems.length) warnings.push(`${openItems.length} item(s) have no change item and are listed in open_items`);

  const futureState = {
    future_state_version: '0.1',
    process_id: processId,
    design_date: '',
    designed_by_role: '',
    source_artifact: 'gap-analysis.yaml',
    resolved_gaps: [],
    to_be_steps: [],
    open_assumptions: [],
    change_items: changeItems,
    open_items: openItems,
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    futureState,
  };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-future-state.mjs')) {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node generate-future-state.mjs <gap-analysis.yaml>');
    process.exit(1);
  }
  try {
    const analysis = await loadDocument(filePath);
    if (!Array.isArray(analysis.gaps)) throw new Error(`${filePath} is not a gap analysis: it has no gaps[] list`);
    const result = generateFutureState(analysis);
    if (!result.valid) throw new Error(result.errors.join('; '));
    for (const w of result.warnings) console.warn('WARN:', w);
    process.stdout.write(toYaml(result.futureState));
  } catch (error) {
    console.error('ERROR:', error.message);
    process.exit(1);
  }
}
