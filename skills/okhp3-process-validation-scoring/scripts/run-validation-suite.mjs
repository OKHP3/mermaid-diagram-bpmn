#!/usr/bin/env node
/**
 * run-validation-suite.mjs
 * Runs the V1–V9 checks on a PIR, a PNS and a bpmn-beta diagram and returns a
 * composite 0–100 quality score with band classification. It runs the PIR and PNS
 * validators and both scorers itself. Scores stored in the files are not used.
 *
 * Usage: node run-validation-suite.mjs --pir <pir.yaml> --pns <pns.yaml> [--bpmn <bpmn.mmd>] [--out validation-report.yaml]
 * Named exports: runValidationSuite(opts) → { valid, errors, warnings, report }
 */

import { writeFileSync, readFileSync } from 'node:fs';
import { readBpmnBeta } from './bpmn-beta-reader.mjs';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { normalizePns } from './pns-shape.mjs';
import { validatePir } from './validate-pir.mjs';
import { scoreIntakeCompleteness } from './score-intake-completeness.mjs';
import { validatePns } from './validate-pns.mjs';
import { scorePnsQuality } from './score-pns-quality.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

const BLOCKING_RULES = new Set(['V1', 'V2', 'V3', 'V5', 'V6', 'V8', 'V9']);
const PNS_WARNING_RULES = new Set(['V4', 'V7']);

const rule = (id, errors, warnings, severity = 'error') => ({
  rule: id, severity, errors, warnings, status: errors.length ? 'fail' : warnings.length ? 'warn' : 'pass',
});

/** V1–V7 are what validate-pns finds, sorted by the rule each finding names. */
function checkPns(pns) {
  const found = validatePns(pns);
  const of = (list, id) => list.filter((text) => text.startsWith(`[${id}]`)).map((text) => `${id}: ${text.slice(id.length + 3)}`);
  return ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7'].map((id) => rule(id, of(found.errors, id), of(found.warnings, id), PNS_WARNING_RULES.has(id) ? 'warning' : 'error'));
}

// ─── V8: PIR completeness gate ───────────────────────────────────────────────
function checkV8(pir, pns, score) {
  const errors = validatePir(pir).errors.map((text) => `V8: ${text}`);
  if (!score.ready_for_narrative) errors.push(`V8: PIR completeness score is ${score.score}; it must be ≥70`);
  if (pns?.process_id && pir?.process_id && pir.process_id !== pns.process_id) {
    errors.push(`V8: the PIR is for "${pir.process_id}" and the PNS for "${pns.process_id}"`);
  }
  return rule('V8', errors, []);
}

// ─── V9: BPMN structural soundness ───────────────────────────────────────────
function checkV9(bpmn) {
  if (typeof bpmn !== 'string' || !bpmn.trim()) return rule('V9', ['V9: no diagram was checked'], []);
  const { issues, nodes, flows, pools, lanes } = readBpmnBeta(bpmn);
  const say = (i) => `V9: line ${i.line}: ${i.message}`;
  const errors = issues.filter((i) => i.severity === 'error').map(say);
  const warnings = issues.filter((i) => i.severity !== 'error').map(say);
  if (nodes.length === 0) errors.push('V9: bpmn-beta diagram has no elements');
  else if (flows.length === 0) errors.push('V9: bpmn-beta diagram has no flows');
  if (pools.length === 0 && lanes.length === 0) {
    warnings.push('V9: bpmn-beta diagram has no pool or lane definitions; consider adding swimlanes');
  }
  return rule('V9', errors, warnings, errors.length ? 'error' : 'warning');
}

// ─── Main export ──────────────────────────────────────────────────────────────
/**
 * @param {{ pir?: object, pns?: object, bpmn?: string, validatedByRole?: string }} opts
 * @returns {{ valid: boolean, errors: string[], warnings: string[], report: object }}
 */
export function runValidationSuite(opts = {}) {
  const { pir = {}, bpmn } = opts;
  const pns = normalizePns(opts.pns);
  const intake = scoreIntakeCompleteness(pir);
  const v8 = checkV8(pir, pns, intake);
  const v9 = checkV9(bpmn);
  const pnsRules = pns ? checkPns(pns) : [rule('V1', ['V1: no PNS was checked'], [])];
  const rulesRun = [v8, ...pnsRules, v9];

  const errors = rulesRun.flatMap((r) => r.errors);
  const warnings = rulesRun.flatMap((r) => r.warnings);

  const pirScore = intake.score;
  const pnsScore = pns ? scorePnsQuality(pns).score : 0;
  const bpmnScore = v9.status === 'pass' ? 100 : v9.status === 'warn' ? 60 : 0;
  const composite = Math.round(pirScore * 0.2 + pnsScore * 0.6 + bpmnScore * 0.2);
  const band = composite >= 90 ? 'A' : composite >= 75 ? 'B' : composite >= 50 ? 'C' : 'D';

  // Publication gate: band must be A or B AND no blocking-rule errors
  const blocking = rulesRun.filter((r) => BLOCKING_RULES.has(r.rule) && r.status === 'fail');
  const readyForPublication = (band === 'A' || band === 'B') && !blocking.length;

  const statuses = (rules) => Object.fromEntries(rules.map((r) => [`${r.rule.toLowerCase()}_status`, r.status]));
  const report = {
    validation_report_version: '0.1',
    process_id: pir.process_id || pns?.process_id || '',
    validation_date: new Date().toLocaleDateString('sv-SE'),
    validated_by_role: opts.validatedByRole || '',
    rules_run: rulesRun.map((r) => ({
      rule_id: r.rule,
      severity: r.severity,
      status: r.status,
      findings: [...r.errors, ...r.warnings],
    })),
    artifact_scores: {
      pir: { completeness_score: pirScore, ...statuses([v8]) },
      pns: { quality_score: pns ? pnsScore : null, ...statuses(pnsRules) },
      bpmn: { validated: !!bpmn, ...statuses([v9]) },
    },
    composite_score: composite,
    band,
    ready_for_publication: readyForPublication,
    blocking_errors: blocking.map((r) => r.rule),
    recommendations: warnings,
  };

  return { valid: errors.length === 0, errors, warnings, report };
}

// ─── CLI entrypoint ───────────────────────────────────────────────────────────
const USAGE = 'Usage: node run-validation-suite.mjs --pir <pir.yaml> --pns <pns.yaml> [--bpmn <bpmn.mmd>] [--out validation-report.yaml] [--by <role>]';

/** Exit 0: no errors. Exit 1: validation errors. Exit 2: bad arguments or an unreadable file. */
async function main(argv) {
  const stop = (message) => { console.error(message); console.error(USAGE); process.exit(2); };
  if (argv.includes('--help')) { console.log(USAGE); return; }
  const paths = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = /^--(pir|pns|bpmn|out|by)$/.exec(argv[i])?.[1];
    if (!name) stop(`Unknown argument: ${argv[i]}`);
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) stop(`${argv[i]} needs ${name === 'by' ? 'a role' : 'a file path'}.`);
    paths[name] = argv[i + 1];
  }
  for (const name of ['pir', 'pns']) if (!paths[name]) stop(`--${name} is required.`);

  const opts = { validatedByRole: paths.by };
  for (const name of ['pir', 'pns', 'bpmn']) {
    const path = paths[name];
    if (!path) continue;
    try {
      opts[name] = name === 'bpmn' ? readFileSync(path, 'utf8') : await loadDocument(path);
    } catch (error) {
      stop(`Cannot read the --${name} file ${path}: ${error.message}`);
    }
    if (name === 'bpmn' && !opts.bpmn.trim()) stop(`The --bpmn file ${path} is empty.`);
  }

  const result = runValidationSuite(opts);
  if (paths.out) writeFileSync(paths.out, toYaml(result.report));
  console.log('Composite score:', result.report.composite_score, '| Band:', result.report.band);
  console.log('Ready for publication:', result.report.ready_for_publication);
  if (paths.out) console.log('Wrote', paths.out);
  for (const w of result.warnings) console.log('WARN:', w);
  for (const e of result.errors) console.error('ERROR:', e);
  if (result.errors.length > 0) process.exitCode = 1;
}

if (process.argv[1]?.endsWith('run-validation-suite.mjs')) await main(process.argv.slice(2));
