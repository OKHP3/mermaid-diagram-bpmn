#!/usr/bin/env node
/**
 * run-validation-suite.mjs
 * Runs the V1–V9 checks on a PIR, a PNS and a process-map diagram and returns a
 * composite 0–100 quality score with band classification. It runs the PIR and PNS
 * validators and both scorers itself. Scores stored in the files are not used.
 *
 * Usage: node run-validation-suite.mjs --pir <pir.yaml> --pns <pns.yaml> [--bpmn <bpmn.mmd>]
 *          [--out validation-report.yaml] [--by <role>] [--mark-validated]
 * Named exports: runValidationSuite(opts) → { valid, errors, warnings, report }
 */

import { writeFileSync, readFileSync } from 'node:fs';
import { readBpmnBeta } from './bpmn-beta-reader.mjs';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { normalizePns } from './pns-shape.mjs';
import { validatePir } from './validate-pir.mjs';
import { scoreIntakeCompleteness } from './score-intake-completeness.mjs';
import { publicationBlockers, validatePns } from './validate-pns.mjs';
import { scorePnsQuality } from './score-pns-quality.mjs';
import { toYaml } from './write-yaml-minimal.mjs';
import { parseYaml } from './parse-yaml-minimal.mjs';
import { fileHash } from './file-hash.mjs';
import { compareAnswers, nameKey } from './compare-answers.mjs';

const BLOCKING_RULES = new Set(['V1', 'V2', 'V3', 'V5', 'V6', 'V8', 'V9']);
const PNS_WARNING_RULES = new Set(['V4', 'V7']);

const outcome = (id, errors, warnings, severity = 'error') => ({
  rule: id, severity, errors, warnings, status: errors.length ? 'fail' : warnings.length ? 'warn' : 'pass',
});

/**
 * V1–V7 are what validate-pns finds, sorted by the rule each finding names. A question
 * that must be resolved first is a warning there. Here it is an error, as this is the
 * publication gate.
 */
function checkPns(pns) {
  const found = validatePns(pns);
  const blockers = publicationBlockers(pns);
  found.errors.push(...blockers);
  found.warnings = found.warnings.filter((text) => !blockers.includes(text));
  const of = (list, id) => list.filter((text) => text.startsWith(`[${id}]`)).map((text) => `${id}: ${text.slice(id.length + 3)}`);
  return ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7'].map((id) => outcome(id, of(found.errors, id), of(found.warnings, id), PNS_WARNING_RULES.has(id) ? 'warning' : 'error'));
}

// ─── V8: PIR completeness gate ───────────────────────────────────────────────
function checkV8(pir, pns, score) {
  const errors = validatePir(pir).errors.map((text) => `V8: ${text}`);
  if (score.score < 70) errors.push(`V8: PIR completeness score is ${score.score}; it must be ≥70`);
  if (pns?.process_id && pir?.process_id && pir.process_id !== pns.process_id) {
    errors.push(`V8: the PIR is for "${pir.process_id}" and the PNS for "${pns.process_id}"`);
  }
  return outcome('V8', errors, []);
}

// ─── V9: BPMN structural soundness ───────────────────────────────────────────
/** PNS activities that no task, sub-process or call in the diagram is named after. */
function compareNames(pns, nodes) {
  const activities = (pns?.activity_sequence?.activities ?? []).filter((a) => nameKey(a?.description));
  const drawn = new Set(nodes.filter((n) => ['task', 'subprocess', 'call'].includes(n.kind)).map((n) => nameKey(n.label)));
  const absent = activities.filter((a) => !drawn.has(nameKey(a.description)));
  return {
    none: activities.length > 0 && absent.length === activities.length,
    findings: absent.map((a) => `V9: no task in the diagram is named like activity ${a.id} "${a.description}"`),
  };
}

function checkV9(bpmn, pns) {
  if (typeof bpmn !== 'string' || !bpmn.trim()) return outcome('V9', ['V9: no diagram was checked'], []);
  const { issues, nodes, flows, pools, lanes } = readBpmnBeta(bpmn);
  const say = (i) => `V9: line ${i.line}: ${i.message}`;
  const errors = issues.filter((i) => i.severity === 'error').map(say);
  const warnings = issues.filter((i) => i.severity !== 'error').map(say);
  if (nodes.length === 0) errors.push('V9: process-map diagram has no elements');
  else if (flows.length === 0) errors.push('V9: process-map diagram has no flows');
  if (pools.length === 0 && lanes.length === 0) {
    warnings.push('V9: process-map diagram has no pool or lane definitions; consider adding swimlanes');
  }
  const names = compareNames(pns, nodes);
  if (names.none) errors.push('V9: no PNS activity has a task of the same name in the diagram, so it draws another process');
  warnings.push(...names.findings);
  // A line that can't be read may be the one that says where an answer goes.
  const answers = errors.length
    ? { errors: [], warnings: [], checks: [pns?.decision_points ?? []].flat().map((d) => ({ decision_id: d?.id ?? '(no id)', compared: false, reason: 'the diagram has other V9 errors to correct first' })) }
    : compareAnswers(pns, { nodes, flows });
  if (pns?.decision_points && !Array.isArray(pns.decision_points)) {
    answers.checks = [{ decision_id: '(no id)', compared: false, reason: 'decision_points is not a list, so no decision was read' }];
  }
  errors.push(...answers.errors.map((text) => `V9: ${text}`));
  warnings.push(...answers.warnings.map((text) => `V9: ${text}`));
  return Object.assign(outcome('V9', errors, warnings), { answers: answers.checks });
}

// ─── Main export ──────────────────────────────────────────────────────────────
/**
 * @param {{ pir?: object, pns?: object, bpmn?: string, validatedByRole?: string, comparedByHand?: string[] }} opts
 * @returns {{ valid: boolean, errors: string[], warnings: string[], report: object }}
 */
export function runValidationSuite(opts = {}) {
  const { pir = {}, bpmn } = opts;
  const pns = normalizePns(opts.pns);
  const intake = scoreIntakeCompleteness(pir);
  const v8 = checkV8(pir, pns, intake);
  const v9 = checkV9(bpmn, pns);
  const pnsRules = pns ? checkPns(pns) : [outcome('V1', ['V1: no PNS was checked'], [])];
  const rulesRun = [v8, ...pnsRules, v9];

  const errors = rulesRun.flatMap((r) => r.errors);
  const warnings = rulesRun.flatMap((r) => r.warnings);

  const pirScore = intake.score;
  const quality = pns ? scorePnsQuality(pns) : { score: 0, ready_for_bpmn_modeling: false };
  const pnsScore = quality.score;
  const bpmnScore = v9.status === 'pass' ? 100 : v9.status === 'warn' ? 60 : 0;
  const composite = Math.round(pirScore * 0.2 + pnsScore * 0.6 + bpmnScore * 0.2);
  const band = composite >= 90 ? 'A' : composite >= 75 ? 'B' : composite >= 50 ? 'C' : 'D';

  // A decision that V9 could not follow may have its answers swapped. A person has to look at it first.
  const unfollowed = (v9.answers ?? []).filter((c) => c.reason).map((c) => c.decision_id);
  // One confirmation is for one decision, so an id that is missing or used twice can't be confirmed.
  const ownId = (id) => id && id !== '(no id)' && (v9.answers ?? []).filter((c) => c.decision_id === id).length === 1;
  const byHand = unfollowed.filter((id) => ownId(id) && (opts.comparedByHand ?? []).includes(id));
  const toCompare = [...new Set(unfollowed.filter((id) => !byHand.includes(id)).map((id) => id || '(no id)'))];
  const canConfirm = toCompare.filter(ownId);

  // Publication gate: band must be A or B, no blocking-rule errors, and every decision compared
  const blocking = rulesRun.filter((r) => BLOCKING_RULES.has(r.rule) && r.status === 'fail');
  const readyForPublication = (band === 'A' || band === 'B') && !blocking.length && !toCompare.length;

  if (!readyForPublication && ['validated', 'packaged', 'published'].includes(pns?.status)) {
    warnings.push(`The PNS says status "${pns.status}", but these files are not ready for publication`);
  }

  if (toCompare.length) {
    warnings.push(`Not ready for publication until someone compares these decisions with the diagram: ${toCompare.join(', ')}. Correct the one that is wrong or add %% pns: lines to the diagram${canConfirm.length ? `, or confirm with --compared-by-hand ${canConfirm.join(',')}` : ''}${canConfirm.length < toCompare.length ? '. Give every decision an id of its own first' : ''}`);
  }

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
      pns: { quality_score: pns ? pnsScore : null, ready_for_bpmn_modeling: quality.ready_for_bpmn_modeling, ...statuses(pnsRules) },
      bpmn: { validated: !!bpmn, ...statuses([v9]) },
    },
    // Which decisions V9 compared with the diagram, answer by answer, and why it left out the others.
    answers_compared: v9.answers ?? [],
    compared_by_hand: byHand,
    decisions_to_compare: toCompare,
    composite_score: composite,
    band,
    ready_for_publication: readyForPublication,
    blocking_errors: blocking.map((r) => r.rule),
    recommendations: warnings,
  };

  return { valid: errors.length === 0, errors, warnings, report };
}

/**
 * The PNS text with its status and validation block set from a verdict. Only those
 * lines change. Returns null when the file has no top-level status line to set.
 */
export function recordVerdict(text, report) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((line) => /^status:/.test(line));
  if (at < 0) return null;
  const ready = report.ready_for_publication;
  const status = String(parseYaml(lines[at]).status ?? '');
  // A later state stays. A failed set must not go on calling itself validated.
  if (ready && !['packaged', 'published', 'deprecated'].includes(status)) lines[at] = 'status: validated';
  if (!ready && status === 'validated') lines[at] = 'status: modeled';
  const block = ['validation:', `  pns_quality_score: ${report.artifact_scores.pns.quality_score}`,
    `  ready_for_publication: ${ready}`, `  ready_for_bpmn_modeling: ${report.artifact_scores.pns.ready_for_bpmn_modeling}`];
  const start = lines.findIndex((line) => /^validation:/.test(line));
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && /^([ \t]|#|$)/.test(lines[end])) end++;
  while (end > start + 1 && !lines[end - 1].trim()) end--;
  lines.splice(start, end - start, ...block);
  return lines.join(eol);
}

// ─── CLI entrypoint ───────────────────────────────────────────────────────────
const USAGE = 'Usage: node run-validation-suite.mjs --pir <pir.yaml> --pns <pns.yaml> [--bpmn <bpmn.mmd>] [--out validation-report.yaml] [--by <role>] [--compared-by-hand <decision ids>] [--mark-validated]';

/** Exit 0: no errors. Exit 1: validation errors. Exit 2: bad arguments or an unreadable file. */
async function main(argv) {
  const stop = (message) => { console.error(message); console.error(USAGE); process.exit(2); };
  if (argv.includes('--help')) { console.log(USAGE); return; }
  const paths = {};
  const mark = argv.includes('--mark-validated');
  argv = argv.filter((arg) => arg !== '--mark-validated');
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].match(/^--(pir|pns|bpmn|out|by|compared-by-hand)$/)?.[1];
    if (!name) stop(`Unknown argument: ${argv[i]}`);
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) stop(`${argv[i]} needs ${{ by: 'a role', 'compared-by-hand': 'decision ids' }[name] ?? 'a file path'}.`);
    paths[name] = argv[i + 1];
  }
  for (const name of ['pir', 'pns']) if (!paths[name]) stop(`--${name} is required.`);

  const opts = { validatedByRole: paths.by, comparedByHand: (paths['compared-by-hand'] ?? '').split(',').map((id) => id.trim()).filter(Boolean) };
  const texts = {};
  for (const name of ['pir', 'pns', 'bpmn']) {
    const path = paths[name];
    if (!path) continue;
    try {
      texts[name] = readFileSync(path, 'utf8');
      opts[name] = name === 'bpmn' ? texts[name] : await loadDocument(path);
    } catch (error) {
      stop(`Cannot read the --${name} file ${path}: ${error.message}`);
    }
    if (name === 'bpmn' && !opts.bpmn.trim()) stop(`The --bpmn file ${path} is empty.`);
  }

  let result = runValidationSuite(opts);
  const wrong = opts.comparedByHand.filter((id) => !result.report.compared_by_hand.includes(id));
  if (wrong.length) stop(`--compared-by-hand names ${wrong.join(', ')}, which the suite did not leave open as one decision with its own id.`);
  let marked = '';
  if (mark) {
    const text = recordVerdict(texts.pns, result.report);
    if (text === null) stop(`--mark-validated needs top-level status: and validation: keys in ${paths.pns}. Nothing was written.`);
    if (text !== texts.pns) writeFileSync(paths.pns, text);
    texts.pns = text;
    opts.pns = parseYaml(text);
    result = runValidationSuite(opts);
    marked = `${paths.pns}: status ${opts.pns.status}, validation block written`;
  }
  // Which versions of the files this report is about.
  result.report.input_hashes = Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, fileHash(text)]));
  if (paths.out) writeFileSync(paths.out, toYaml(result.report));
  console.log('Composite score:', result.report.composite_score, '| Band:', result.report.band);
  console.log('Ready for publication:', result.report.ready_for_publication);
  if (paths.out) console.log('Wrote', paths.out);
  if (marked) console.log(marked);
  else if (result.report.ready_for_publication && !['validated', 'packaged', 'published'].includes(opts.pns.status)) {
    console.log(`PNS status is still "${opts.pns.status}". Run again with --mark-validated to record this result in the PNS.`);
  }
  for (const c of result.report.answers_compared) if (c.reason) console.log(`NOTE: decision ${c.decision_id} is not fully compared with the diagram: ${c.reason}`);
  for (const w of result.warnings) console.log('WARN:', w);
  for (const e of result.errors) console.error('ERROR:', e);
  if (result.errors.length > 0) process.exitCode = 1;
}

if (process.argv[1]?.endsWith('run-validation-suite.mjs')) await main(process.argv.slice(2));
