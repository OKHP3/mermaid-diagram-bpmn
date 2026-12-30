/**
 * pns-template.mjs
 * The blank Process Narrative Specification.
 *
 * generate-skill-files.mjs publishes it as public/pns-template.yaml, and
 * scripts/init-process-artifact.mjs starts a new process folder with it.
 */

export const pnsTemplate = `---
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
  #   part_of: ""                 # optional: the id of the larger step it belongs to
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
step_stories: []                  # why a step is the way it is, as told by the people who do it
# - id: story-001
#   activity_id: act-001
#   story: ""
#   told_by_role_id: ""           # a role, never a name
#   told_on: ""                   # YYYY-MM-DD
#   permission: summary           # quote | summary, as the teller agreed
approval_log: []                  # - {role_id: "", approved: false, timestamp: "", notes: ""}
next_review_due: ""
retention_policy: ""
`;
