#!/usr/bin/env node
/**
 * build-publication-bundle.mjs
 * Checks that a bundle is complete, then writes MANIFEST.yaml and an APPROVALS.yaml stub into it.
 * Nothing is written while something is missing, and an existing APPROVALS.yaml is never changed.
 *
 * Usage: node build-publication-bundle.mjs --dir <process-artifacts/proc-id>
 * Named exports: buildPublicationBundle(dir, opts) → { valid, errors, warnings, manifest, approvals }
 */

import { existsSync, readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { loadDocument, parseYaml } from './parse-yaml-minimal.mjs';
import { fileHash } from './file-hash.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

const REQUIRED_ARTIFACTS = ['pir.yaml', 'pns.yaml', 'bpmn-beta.mmd', 'sop.md', 'validation-report.yaml'];
const RECOMMENDED_ARTIFACTS = ['stakeholder-register.yaml', 'raci.md', 'sipoc.md', 'work-instructions.md', 'pns.md'];
/** Written by this script, so they are not part of the inventory. */
const OWN_FILES = ['MANIFEST.yaml', 'APPROVALS.yaml'];
/** The files the validation suite reads, by the name its report records them under. */
const CHECKED_FILES = { pir: 'pir.yaml', pns: 'pns.yaml', bpmn: 'bpmn-beta.mmd' };

/** Why the report is not about the files now in the folder, if it is not. */
function staleFiles(dir, report) {
  let hashes;
  try {
    hashes = parseYaml(report)?.input_hashes;
  } catch (error) {
    return [`BUNDLE-6: validation-report.yaml cannot be read: ${error.message}`];
  }
  const changed = [];
  const unrecorded = [];
  for (const [key, filename] of Object.entries(CHECKED_FILES)) {
    const path = join(dir, filename);
    if (!existsSync(path)) continue;
    if (!hashes?.[key]) unrecorded.push(filename);
    else if (hashes[key] !== fileHash(readFileSync(path, 'utf8'))) changed.push(filename);
  }
  return [
    ...(changed.length ? [`BUNDLE-6: Changed since validation: ${changed.join(', ')}. Run the validation suite again`] : []),
    ...(unrecorded.length ? [`BUNDLE-6: Not recorded in validation-report.yaml, so not known to be validated: ${unrecorded.join(', ')}. Run the validation suite again`] : []),
  ];
}

/** Whether any entry has the status "rejected", however the YAML is laid out. Notes that mention the word do not count. */
function hasRejection(value) {
  if (!value || typeof value !== 'object') return false;
  if (typeof value.status === 'string' && value.status.trim().toLowerCase() === 'rejected') return true;
  return Object.values(value).some(hasRejection);
}

function sha256(filePath) {
  try {
    const content = readFileSync(filePath);
    return createHash('sha256').update(content).digest('hex');
  } catch {
    return '';
  }
}

function todayIso() {
  return new Date().toLocaleDateString('sv-SE'); // the local date, as YYYY-MM-DD
}

/**
 * @param {string} dir - Path to process-artifacts/<process-id> directory
 * @param {{ processId?: string, processName?: string, qualityBand?: string, compositeScore?: number }} [opts]
 * @returns {{ valid: boolean, errors: string[], warnings: string[], manifest: object, approvals: object }}
 */
export function buildPublicationBundle(dir, opts = {}) {
  const errors = [];
  const warnings = [];

  if (!dir) {
    errors.push('dir must be provided');
    return { valid: false, errors, warnings, manifest: null, approvals: null };
  }

  if (!existsSync(dir)) {
    errors.push(`Directory "${dir}" does not exist`);
    return { valid: false, errors, warnings, manifest: null, approvals: null };
  }

  const processId = opts.processId || basename(dir);
  const processName = opts.processName || processId;

  // The report has to say, in so many words, that the set is ready.
  const reportPath = join(dir, 'validation-report.yaml');
  if (!existsSync(reportPath)) {
    errors.push('BUNDLE-1: validation-report.yaml is missing — run okhp3-process-validation-scoring first');
  } else if (!/^ready_for_publication:[ \t]*true[ \t]*(#.*)?$/m.test(readFileSync(reportPath, 'utf8'))) {
    errors.push('BUNDLE-1: validation-report.yaml does not say ready_for_publication: true; resolve errors and run the validation suite again');
  }
  if (existsSync(reportPath)) errors.push(...staleFiles(dir, readFileSync(reportPath, 'utf8')));

  const approvalsPath = join(dir, 'APPROVALS.yaml');
  if (existsSync(approvalsPath)) {
    try {
      if (hasRejection(parseYaml(readFileSync(approvalsPath, 'utf8')))) errors.push('BUNDLE-4: APPROVALS.yaml has a rejected approval');
    } catch (error) {
      errors.push(`BUNDLE-4: APPROVALS.yaml cannot be read, so its approvals are not known: ${error.message}`);
    }
  }

  // Inventory all files
  const presentFiles = new Set(readdirSync(dir).filter(f => statSync(join(dir, f)).isFile() && !OWN_FILES.includes(f)));
  const artifacts = [];
  const missingRequired = [];
  const missingRecommended = [];

  for (const filename of REQUIRED_ARTIFACTS) {
    const present = presentFiles.has(filename);
    if (!present) missingRequired.push(filename);
    artifacts.push({
      filename,
      source_skill: sourceSkillFor(filename),
      status: present ? 'present' : 'missing',
      sha256: present ? sha256(join(dir, filename)) : '',
    });
  }

  for (const filename of RECOMMENDED_ARTIFACTS) {
    const present = presentFiles.has(filename);
    if (!present) missingRecommended.push(filename);
    artifacts.push({
      filename,
      source_skill: sourceSkillFor(filename),
      status: present ? 'present' : 'optional',
      sha256: present ? sha256(join(dir, filename)) : '',
    });
  }

  // Add any other files in the directory
  for (const filename of presentFiles) {
    if (!REQUIRED_ARTIFACTS.includes(filename) && !RECOMMENDED_ARTIFACTS.includes(filename)) {
      artifacts.push({
        filename,
        source_skill: sourceSkillFor(filename),
        status: 'present',
        sha256: sha256(join(dir, filename)),
      });
    }
  }

  const empty = [...presentFiles].filter((f) => !readFileSync(join(dir, f), 'utf8').trim());
  if (empty.length > 0) errors.push(`BUNDLE-2: Empty files: ${empty.join(', ')}`);
  if (missingRequired.length > 0) {
    errors.push(`BUNDLE-2: Missing required artifacts: ${missingRequired.join(', ')}`);
  }
  if (missingRecommended.length > 0) {
    warnings.push(`BUNDLE-3: Missing recommended artifacts: ${missingRecommended.join(', ')}`);
  }

  const manifest = {
    manifest_version: '0.1',
    process_id: processId,
    process_name: processName,
    bundle_date: todayIso(),
    bundle_version: 'v1.0',
    quality_band: opts.qualityBand || '',
    composite_score: opts.compositeScore ?? null,
    artifacts,
    missing_required: missingRequired,
    missing_recommended: missingRecommended,
  };

  const approvals = {
    approvals_version: '0.1',
    process_id: processId,
    process_name: processName,
    bundle_version: 'v1.0',
    approvals: [
      {
        role: 'Process Owner',
        approval_date: '',
        status: 'pending',
        comments: '',
      },
    ],
    effective_date: '',
    review_date: '',
    distribution: ['Process Owner'],
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    manifest,
    approvals,
  };
}

function sourceSkillFor(filename) {
  if (filename === 'pir.yaml') return 'okhp3-process-intake-and-scope';
  if (filename === 'pns.yaml' || filename === 'pns.md') return 'okhp3-process-narrative-authoring';
  if (filename === 'bpmn-beta.mmd') return 'okhp3-visual-process-modeling';
  if (['sop.md', 'work-instructions.md', 'process-story.md'].includes(filename)) return 'okhp3-sop-work-instructions';
  if (filename === 'validation-report.yaml') return 'okhp3-process-validation-scoring';
  if (filename === 'stakeholder-register.yaml') return 'okhp3-stakeholder-and-role-mapping';
  if (filename === 'raci.md' || filename === 'governance-matrix.md') return 'okhp3-raci-governance-matrix';
  if (filename === 'sipoc.md') return 'okhp3-sipoc-generation';
  if (filename === 'decision-model.yaml' || filename === 'dmn-table.md') return 'okhp3-decision-model-authoring';
  if (filename === 'gap-analysis.yaml' || filename === 'exception-catalog.yaml') return 'okhp3-process-gap-exception-analysis';
  if (filename === 'measures-register.yaml' || filename === 'controls-register.yaml') return 'okhp3-process-measures-controls';
  return 'unknown';
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('build-publication-bundle.mjs')) {
  const dirArg = process.argv.indexOf('--dir');
  const dir = dirArg !== -1 ? process.argv[dirArg + 1] : process.argv[2];
  if (!dir) {
    console.error('Usage: node build-publication-bundle.mjs --dir <process-artifacts/proc-id>');
    process.exit(1);
  }
  try {
    const read = async (name) => (existsSync(join(dir, name)) ? loadDocument(join(dir, name)) : {});
    const [pir, pns, report] = [await read('pir.yaml'), await read('pns.yaml'), await read('validation-report.yaml')];
    const result = buildPublicationBundle(dir, {
      processId: pir.process_id || pns.process_id,
      processName: pns.process_name || pir.process_name,
      qualityBand: report.band,
      compositeScore: report.composite_score,
    });
    for (const w of result.warnings) console.warn('WARN:', w);
    const ids = new Set([pir, pns, report].map((doc) => doc.process_id).filter(Boolean));
    if (ids.size > 1) result.errors.push(`BUNDLE-5: pir.yaml, pns.yaml and validation-report.yaml name different processes: ${[...ids].join(', ')}`);
    result.valid = result.errors.length === 0;
    if (!result.valid) throw new Error(result.errors.join('\nERROR: '));
    writeFileSync(join(dir, 'MANIFEST.yaml'), toYaml(result.manifest));
    console.log(`Wrote MANIFEST.yaml: ${result.manifest.artifacts.filter((a) => a.status === 'present').length} files with SHA-256 hashes`);
    if (existsSync(join(dir, 'APPROVALS.yaml'))) console.log('Kept the existing APPROVALS.yaml');
    else {
      writeFileSync(join(dir, 'APPROVALS.yaml'), toYaml(result.approvals));
      console.log('Wrote APPROVALS.yaml: every approval is pending');
    }
  } catch (error) {
    console.error('ERROR:', error.message);
    process.exit(1);
  }
}
