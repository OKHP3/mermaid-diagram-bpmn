#!/usr/bin/env node
/**
 * generate-skill-files.mjs
 * Pre-build script: copies SKILL.md files and context templates into
 * public/skills/{id}/SKILL.md and public/context/ so that download
 * buttons in the React app have real static assets to fetch.
 *
 * Also generates public/pns-template.yaml.
 *
 * Run: node scripts/generate-skill-files.mjs
 * Wired into: pnpm build (runs first via "build" script in package.json)
 */

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const artifactRoot = resolve(__dirname, '..');         // app/
const repoRoot     = resolve(artifactRoot, '..');      // workspace root
const skillsDir    = join(repoRoot, 'skills');         // workspace/skills/
const contextDir   = join(repoRoot, 'context');        // workspace/context/
const publicDir    = join(artifactRoot, 'public');

const publicSkillsDir  = join(publicDir, 'skills');
const publicContextDir = join(publicDir, 'context');

let copied = 0, skipped = 0;

// ─── 1. Copy SKILL.md files ─────────────────────────────────────────────────

if (!existsSync(skillsDir)) {
  console.warn(`[skill:generate] skills/ dir not found at ${skillsDir} — skipping SKILL.md copy`);
} else {
  const skillIds = readdirSync(skillsDir).filter((d) => {
    const p = join(skillsDir, d);
    try { return statSync(p).isDirectory(); } catch { return true; }
  });

  // The 15 BP-SKILL pipeline skill IDs (all okhp3-* prefixed as of v0.2.0 rename).
  // This list is the single source of truth for which skills/ subdirectories
  // are BP-SKILL pipeline members; it intentionally does not use readdirSync
  // directly so unrelated dirs (e.g. skills/__tests__/) are never picked up.
  const BP_SKILL_IDS = [
    'okhp3-process-intake-and-scope',
    'okhp3-stakeholder-and-role-mapping',
    'okhp3-elicitation-interviews',
    'okhp3-as-is-process-capture',
    'okhp3-process-narrative-authoring',
    'okhp3-visual-process-modeling',
    'okhp3-process-gap-exception-analysis',
    'okhp3-future-state-change-strategy',
    'okhp3-decision-model-authoring',
    'okhp3-process-validation-scoring',
    'okhp3-process-measures-controls',
    'okhp3-sop-work-instructions',
    'okhp3-raci-governance-matrix',
    'okhp3-sipoc-generation',
    'okhp3-publication-handoff-packaging',
  ];

  for (const id of BP_SKILL_IDS) {
    const srcFile = join(skillsDir, id, 'SKILL.md');
    const destDir = join(publicSkillsDir, id);
    const destFile = join(destDir, 'SKILL.md');

    if (!existsSync(srcFile)) {
      skipped++;
      console.warn(`  [skip] ${id}/SKILL.md — source not found`);
      continue;
    }

    mkdirSync(destDir, { recursive: true });
    copyFileSync(srcFile, destFile);
    copied++;
    console.log(`  [ok] skills/${id}/SKILL.md`);
  }
}

// ─── 2. Copy context/variable template files ────────────────────────────────

if (!existsSync(contextDir)) {
  console.warn(`[skill:generate] context/ dir not found at ${contextDir} — skipping context copy`);
} else {
  mkdirSync(publicContextDir, { recursive: true });

  const contextFiles = readdirSync(contextDir).filter((f) => f.endsWith('.md'));
  for (const filename of contextFiles) {
    const srcFile = join(contextDir, filename);
    const destFile = join(publicContextDir, filename);
    copyFileSync(srcFile, destFile);
    copied++;
    console.log(`  [ok] context/${filename}`);
  }
}

// ─── 3. Generate pns-template.yaml ──────────────────────────────────────────

const pnsTemplate = `---
# BP-SKILL v0.3: Process Narrative Specification Template
# Source: github.com/OKHP3/mermaid-diagram-bpmn
# Built by OverKill Hill P³ (overkillhill.com)
# Licensed: CC-BY-4.0
#
# One YAML document. Every section is a top-level key. Fill in the values and
# replace an empty list ([]) with entries shaped like the commented example.
# Quote a value that contains ": ". Field reference:
# skills/okhp3-process-narrative-authoring/references/pns-schema.md

pns_version: "0.3.0"
process_id: ""                    # e.g. "purchase-order-approval"
process_name: ""                  # Human-readable name
process_owner: ""                 # role_id from role-dictionary.md
department: ""
version: "0.1.0"                  # Semantic version
status: "draft-intake"            # draft-intake | scoped | elicited | documented-as-is
                                  # | modeled | analyzed | validated | packaged | published | deprecated
classification: "internal"        # public | internal | confidential | restricted
apqc_pcf_mapping: ""              # APQC PCF v7.4 element ID, e.g. "1.1.0"
created_date: ""                  # ISO 8601, e.g. "2026-01-15"
last_modified_date: ""
review_due: ""
pir_ref: ""                       # process_id of the source PIR
approved_by: []                   # role_ids from role-dictionary.md

standards:
  primary: "ISO 9001:2015 §4.4.1"
  supporting:
    - "BABOK v3 Core Concept Model"
    - "BPM CBOK v4.0"
    - "IEEE/ISO/IEC 29148:2018"
    - "APQC PCF v7.4"

# ── The 13 required sections ────────────────────────────────────────────────

process_box:
  trigger: ""
  inputs: []                      # - {name: "", source: ""}
  outputs: []                     # - {name: "", consumer: ""}
  criteria: ""
  resources: ""
  responsibilities: ""
  risks: ""

activity_sequence:
  activities: []
  # - id: act-001
  #   description: ""             # one imperative statement
  #   actor_role_id: ""
  #   inputs: []
  #   outputs: []
  #   systems: []
  #   preconditions: ""
  #   postconditions: ""

roles_and_raci:
  roles: []                       # - {role_id: "", role_name: ""}
  raci_matrix: []
  # - activity_id: act-001
  #   responsible: []
  #   accountable: ""             # exactly one
  #   consulted: []
  #   informed: []

business_rules: []
# - id: rule-001
#   description: ""
#   source: ""
#   applies_to: all               # an activity id, or all
#   rationale: ""

decision_points: []
# - id: gw-001
#   description: ""
#   activity_id: act-001
#   criteria: ""
#   outcomes:
#     - {label: "yes", next_activity: act-002}
#     - {label: "no", next_activity: act-001}

exception_paths: []
# - id: exc-001
#   description: ""
#   trigger: ""
#   handling: ""
#   owner_role_id: ""
#   escalation_path: ""

kpis: []
# - id: kpi-001
#   name: ""
#   formula: ""
#   data_source: ""
#   target: ""
#   frequency: ""
#   owner_role_id: ""

systems_and_integrations: []
# - system_name: ""               # from integration-registry.md
#   role: ""
#   integration_type: ""
#   activities_supported: []

controls_and_compliance: []
# - id: ctrl-001                  # from compliance-controls-registry.md
#   type: ""
#   description: ""
#   standard_ref: ""
#   activities_covered: []

open_questions: []
# - {id: oq-001, question: "", owner_role_id: "", target_resolution_date: ""}

babok_core_concepts:              # at least 4 of 6, 20 characters or more each
  change: ""
  need: ""
  solution: ""
  stakeholders: ""
  value: ""
  context: ""

revision_history:
  - version: "0.1.0"
    date: ""
    author_role: ""
    summary: "Initial draft"

validation: {}                    # written by the scoring scripts; do not fill in by hand

# ── Optional sections ───────────────────────────────────────────────────────

scope:
  in_scope: []
  out_of_scope: []
  termination_conditions: []
  handoff_points: []
stakeholders: []                  # - {role_id: "", display_name: "", raci_default: ""}
evidence:
  sources: []
  confidence_score: null          # 0.0 to 1.0
  contradictions: []
handoff:
  criteria: []
  approval_roles: []
  rejection_path: ""
future_state:
  notes: ""
  change_strategy: ""
  transition_assumptions: []
approval_log: []                  # - {role_id: "", approved: false, timestamp: "", notes: ""}
next_review_due: ""
retention_policy: ""
`;

const pnsTemplatePath = join(publicDir, 'pns-template.yaml');
writeFileSync(pnsTemplatePath, pnsTemplate, 'utf8');
copied++;
console.log(`  [ok] pns-template.yaml`);

// ─── 4. Generate suite README ────────────────────────────────────────────────

const suiteReadme = `# BP-SKILL v0.3 — Business Process Agent Skill Suite

An open-standard domain extension to agentskills.io
Built by OverKill Hill P³™ — overkillhill.com
Source: github.com/OKHP3/mermaid-diagram-bpmn
Licensed MIT (code) / CC-BY-4.0 (documentation)

## What is BP-SKILL?

15 portable SKILL.md agent skills covering the full business process documentation lifecycle.
Aligned to BABOK v3, BPM CBOK v4.0, APQC PCF v7.4, BPMN 2.0.2, DMN 1.4, and ISO 9001:2015.

## Installation

Place each SKILL.md file in your agent platform's skills directory.
See agentskills.io for platform-specific install paths.

## Contents

skills/                 — 15 SKILL.md files in their respective subdirectories
context/                — 9 variable layer template files
pns-template.yaml       — Process Narrative Specification blank template

## Standards Alignment

- BABOK v3 (Business Analysis Body of Knowledge)
- BPM CBOK v4.0 (Business Process Management Common Body of Knowledge)
- APQC PCF v7.4 (Process Classification Framework)
- BPMN 2.0.2 / ISO 19510
- OMG DMN 1.4
- ISO 9001:2015

## License

Code: MIT
Documentation (SKILL.md content): CC-BY-4.0
`;

writeFileSync(join(publicDir, 'bp-skill-readme.md'), suiteReadme, 'utf8');

// ─── Done ────────────────────────────────────────────────────────────────────

console.log(`\n[skill:generate] Done — ${copied} files written, ${skipped} skipped`);
