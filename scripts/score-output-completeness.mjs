#!/usr/bin/env node
/**
 * How complete is a file that one of the 15 core skills writes?
 *
 *   node scripts/score-output-completeness.mjs <file or folder>... [--min 80] [--json]
 *
 * The score is the share of required fields that hold something. "not recorded", "TBD" and the like count as
 * empty, because the skills write them where a fact is missing. It measures completeness, not quality: a wrong
 * owner scores as well as the right one. pir.yaml and pns.yaml keep the weighted scorers of their own skills.
 *
 * The required fields of each file are in SPECS, and in words in docs/output-completeness.md.
 * Exit code: 0, 1 when --min is given and a file is below it, 2 when a file could not be read.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseYaml } from './src/parse-yaml-minimal.mjs';
import { readBpmnBeta } from '../skills/okhp3-visual-process-modeling/scripts/bpmn-beta-reader.mjs';
import { scoreIntakeCompleteness } from '../skills/okhp3-process-intake-and-scope/scripts/score-intake-completeness.mjs';
import { scorePnsQuality } from '../skills/okhp3-process-narrative-authoring/scripts/score-pns-quality.mjs';

const EMPTY = /^(not recorded|not yet approved|not determined\b.*|unspecified|tbd|n\/a|-|\?)?$/i;

/** Whether a value says something. A list needs one entry that does. False and 0 are answers. */
export function filled(value) {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.some(filled);
  if (typeof value === 'object') return Object.values(value).some(filled);
  return !EMPTY.test(String(value).trim());
}

// ── What each file needs ─────────────────────────────────────────────────────

/** Named fields of the document. */
const fields = (...names) => (doc) => names.map((name) => [name, filled(doc[name])]);

/** At least `min` rows in the first of `lists` that is there, and `names` in every row. */
const rows = (lists, min, ...names) => (doc) => {
  const list = [lists].flat().find((name) => Array.isArray(doc[name])) ?? [lists].flat()[0];
  const found = Array.isArray(doc[list]) ? doc[list] : [];
  return [
    ...Array.from({ length: min }, (_, i) => [`${list}[${i}]`, filled(found[i])]),
    ...found.flatMap((row, i) => names.map((name) => [`${list}[${i}].${name}`, filled(row?.[name])])),
  ];
};

/** A list that can rightly be empty, but has to be there. */
const present = (name) => (doc) => [[name, Array.isArray(doc[name])]];

const tableRows = (text) => text.split(/\r?\n/).filter((line) => /^\s*\|/.test(line))
  .map((line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.replace(/\*\*/g, '').trim()))
  .filter((cells) => !cells.every((cell) => /^:?-{3,}:?$/.test(cell)));

function sop(text) {
  const header = new Map(tableRows(text).filter((cells) => cells.length === 2).reverse());
  const steps = text.split(/^### (?=Step \d)/m).slice(1).map((part) => part.split(/^## /m)[0]);
  return [
    ...['Document ID', 'Version', 'Process record status', 'Process Owner', 'Department', 'Effective date', 'Review date', 'Approved by']
      .map((name) => [name, filled(header.get(name))]),
    ...['Purpose', 'Scope', 'Definitions', 'Responsibilities', 'Procedure'].map((name) => {
      const body = text.split(new RegExp(`^## (?:\\d+\\. )?${name}.*$`, 'm'))[1]?.split(/^## /m)[0] ?? '';
      return [`${name} section`, /\S/.test(body) && !/^\s*_[^_]+_\s*$/.test(body)];
    }),
    ['Step 1', steps.length > 0],
    ...steps.map((step, i) => [`Step ${i + 1} actor`, filled(/\*\*Actor:\*\* *(.*)/.exec(step)?.[1])]),
  ];
}

function raci(text) {
  const [head = [], ...body] = tableRows(text);
  return [
    ['role columns', head.length > 1], ['activity rows', body.length > 0],
    ...body.flatMap(([activity, ...cells]) => {
      const letters = cells.flatMap((cell) => cell.split('/'));
      return [[`${activity} Responsible`, letters.includes('R')], [`${activity} Accountable`, letters.filter((letter) => letter === 'A').length === 1]];
    }),
  ];
}

function sipoc(text) {
  const [head = [], ...body] = tableRows(text);
  return ['Suppliers', 'Inputs', 'Process Steps', 'Outputs', 'Customers']
    .map((name) => [name, head.includes(name) && body.some((cells) => filled(cells[head.indexOf(name)]))]);
}

function diagram(text) {
  const { nodes, flows, issues, accTitle, accDescr } = readBpmnBeta(text);
  const steps = nodes.filter(({ kind }) => !['data', 'store', 'note'].includes(kind));
  const connected = new Set(flows.flatMap(({ source, target }) => [source, target]));
  const event = (position) => steps.some((node) => node.kind === 'event' && node.position === position);
  return [
    ['a text without errors', !issues.some(({ severity }) => severity === 'error')],
    ['accTitle', filled(accTitle)], ['accDescr', filled(accDescr)],
    ['a start event', event('start')], ['an end event', event('end')],
    ...steps.flatMap((node) => [[`${node.id} label`, filled(node.label) && node.label !== node.id], [`${node.id} connector`, connected.has(node.id) || !!node.parentId]]),
  ];
}

const all = (...checks) => (doc) => checks.flatMap((check) => check(doc));

/** File name, the skill that writes it, and its required fields. */
export const SPECS = {
  'pir.yaml': { skill: 'okhp3-process-intake-and-scope', own: (doc) => scoreIntakeCompleteness(doc) },
  'stakeholder-register.yaml': { skill: 'okhp3-stakeholder-and-role-mapping', check: all(fields('process_id', 'generated_date'),
    rows('stakeholders', 2, 'stakeholder_id', 'name', 'department', 'primary_role', 'interest', 'influence', 'engagement_strategy')) },
  'question-plan.yaml': { skill: 'okhp3-elicitation-interviews', check: all(fields('process_id', 'generated_from'),
    rows('questions', 1, 'id', 'section', 'type', 'question', 'probe', 'expected_output')) },
  'as-is-process.yaml': { skill: 'okhp3-as-is-process-capture', check: all(fields('process_id', 'baseline_status', 'captured_date', 'capture_method', 'captured_by_role'),
    rows('steps', 3, 'id', 'description', 'actor_role_id', 'entry_criteria', 'exit_criteria', 'capture_quality')) },
  'pns.yaml': { skill: 'okhp3-process-narrative-authoring', own: (doc) => scorePnsQuality(doc) },
  'bpmn-beta.mmd': { skill: 'okhp3-visual-process-modeling', text: true, check: diagram },
  'gap-analysis.yaml': { skill: 'okhp3-process-gap-exception-analysis', check: all(fields('process_id', 'source_artifact', 'summary'), present('gaps'), present('exception_catalog'),
    rows('gaps', 0, 'gap_id', 'gap_type', 'severity', 'description', 'root_cause', 'impact', 'recommended_action'),
    rows('exception_catalog', 0, 'exception_id', 'description', 'trigger_condition', 'current_handling', 'severity', 'recommended_action')) },
  'future-state.yaml': { skill: 'okhp3-future-state-change-strategy', check: all(fields('process_id', 'design_date', 'designed_by_role', 'source_artifact'),
    rows('resolved_gaps', 1, 'gap_id', 'resolution', 'change_item_id'), rows('to_be_steps', 1, 'id', 'description', 'actor_role_id'),
    rows('change_items', 1, 'change_item_id', 'change_type', 'description', 'effort', 'risk', 'owner_role')) },
  'decision-model.yaml': { skill: 'okhp3-decision-model-authoring', check: all(fields('process_id', 'generated_from'),
    rows('decisions', 1, 'decision_id', 'decision_name', 'activity_id', 'hit_policy', 'inputs', 'outputs', 'rules'),
    (doc) => (Array.isArray(doc.decisions) ? doc.decisions : []).flatMap((decision, i) =>
      rows('rules', 1, 'conditions', 'output', 'annotation')(decision ?? {}).map(([name, ok]) => [`decisions[${i}].${name}`, ok]))) },
  'validation-report.yaml': { skill: 'okhp3-process-validation-scoring', check: all(
    fields('process_id', 'validation_date', 'validated_by_role', 'artifact_scores', 'composite_score', 'band', 'ready_for_publication'),
    rows('rules_run', 9, 'rule_id', 'severity', 'status')) },
  'measures-register.yaml': { skill: 'okhp3-process-measures-controls', check: all(fields('process_id', 'generated_from'),
    rows('kpis', 1, 'kpi_id', 'name', 'category', 'formula', 'data_source', 'target', 'frequency', 'owner_role_id', 'activities_measured')) },
  'controls-register.yaml': { skill: 'okhp3-process-measures-controls', check: all(fields('process_id', 'generated_from'),
    rows('controls', 1, 'control_id', 'type', 'description', 'activities_covered', 'frequency', 'evidence_required', 'owner_role_id')) },
  'sop.md': { skill: 'okhp3-sop-work-instructions', text: true, check: sop },
  'raci.md': { skill: 'okhp3-raci-governance-matrix', text: true, check: raci },
  'sipoc.md': { skill: 'okhp3-sipoc-generation', text: true, check: sipoc },
  'MANIFEST.yaml': { skill: 'okhp3-publication-handoff-packaging', check: all(fields('process_id', 'process_name', 'bundle_date', 'bundle_version', 'quality_band', 'composite_score'),
    (doc) => ['pir.yaml', 'pns.yaml', 'bpmn-beta.mmd', 'sop.md', 'validation-report.yaml'].map((name) => {
      const entry = (Array.isArray(doc.artifacts) ? doc.artifacts : []).find((artifact) => artifact?.filename === name);
      return [`${name} with its sha256`, entry?.status === 'present' && filled(entry.sha256)];
    })) },
};

/**
 * @param {string} name file name, such as "raci.md"
 * @param {string | object} content its text, or for YAML the parsed document
 * @returns {{ file: string, skill: string, score: number, missing: string[] }}
 */
export function scoreOutput(name, content) {
  const spec = SPECS[name];
  if (!spec) throw new Error(`No completeness rules for "${name}". Known: ${Object.keys(SPECS).join(', ')}`);
  const doc = spec.text || typeof content === 'object' ? content : parseYaml(content);
  if (!spec.text && (!doc || typeof doc !== 'object')) throw new Error(`${name} holds no YAML document`);
  if (spec.own) {
    const { score, breakdown = {} } = spec.own(doc);
    // One scorer writes "10/15" and the other { earned: 10, possible: 15 }.
    const missing = Object.entries(breakdown)
      .map(([section, points]) => [section, ...(typeof points === 'object' ? [points.earned, points.possible] : String(points).split('/').map(Number))])
      .filter(([, got, of]) => got < of).map(([section, got, of]) => `${section} (${got}/${of})`);
    return { file: name, skill: spec.skill, score, missing };
  }
  const checks = spec.check(doc);
  const missing = checks.filter(([, ok]) => !ok).map(([field]) => field);
  // Rounded down, so that 100 always means that nothing is missing.
  return { file: name, skill: spec.skill, score: Math.floor(((checks.length - missing.length) / checks.length) * 100), missing };
}

// ── Command line ─────────────────────────────────────────────────────────────

function main(argv) {
  const stop = (message) => {
    console.error(`${message}\nUsage: node scripts/score-output-completeness.mjs <file or folder>... [--min 0-100] [--json]`);
    process.exit(2);
  };
  const at = argv.indexOf('--min');
  const min = at < 0 ? 0 : Number(argv[at + 1]);
  if (at >= 0 && (argv[at + 1] === undefined || !(min >= 0 && min <= 100))) stop('--min needs a number from 0 to 100.');
  const paths = argv.filter((arg, i) => arg !== '--json' && (at < 0 || (i !== at && i !== at + 1)));
  if (!paths.length || paths.some((path) => path.startsWith('--'))) stop('Name a file or a folder.');
  const results = [];
  try {
    const files = paths.flatMap((path) => (statSync(path).isDirectory() ? readdirSync(path).filter((name) => SPECS[name]).sort().map((name) => join(path, name)) : [path]));
    if (!files.length) throw new Error(`No file with a known name in ${paths.join(', ')}`);
    for (const file of files) results.push({ ...scoreOutput(basename(file), readFileSync(file, 'utf8')), path: file });
  } catch (error) {
    stop(error.message);
  }
  if (argv.includes('--json')) console.log(JSON.stringify(results, null, 2));
  else {
    for (const { path, skill, score, missing } of results) {
      console.log(`${String(score).padStart(3)}  ${path}  (${skill})`);
      for (const field of missing) console.log(`       missing: ${field}`);
    }
  }
  process.exit(results.some(({ score }) => score < min) ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
