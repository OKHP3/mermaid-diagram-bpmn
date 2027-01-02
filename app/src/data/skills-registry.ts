export interface PipelineLayer {
  id: number;
  label: string;
  color: string;
  description: string;
}

export interface Skill {
  id: string;
  name: string;
  displayName: string;
  status: "core" | "recommended-extension";
  layer: number;
  layerLabel: string;
  pipelineOrder: number;
  description: string;
  purpose: string;
  triggerPhrases: string[];
  consumes: string[];
  produces: string[];
  dependsOn: string[];
  standardsRefs: string[];
  tags: string[];
  compatibleWith: string[];
  skillMdPreview: string;
}

/** A template in context/. The required fields and the skills it serves are the ones it states itself (checked by a test). */
export interface VariableFile {
  id: string;
  filename: string;
  displayName: string;
  description: string;
  requiredFields: string[];
  usedBy: string[];
}

export interface PnsLifecycleState {
  status: string;
  setBy: string;
  order: number;
}

export interface PnsSection {
  number: number;
  /** The key of the section in pns.yaml. */
  key: string;
  title: string;
  documents: string;
  standard: string;
  naCondition: string | null;
}

export const PIPELINE_LAYERS: PipelineLayer[] = [
  { id: 1, label: "Discovery",       color: "#4A9EBF", description: "Intake, stakeholder mapping, elicitation" },
  { id: 2, label: "Narrative",       color: "#7B68EE", description: "As-is capture, PNS authoring, gap analysis, validation" },
  { id: 3, label: "Visual Modeling", color: "#5BA08A", description: "BPMN diagrams, DMN decision tables" },
  { id: 4, label: "Operational",     color: "#CC8B30", description: "SOPs, Work Instructions, measures" },
  { id: 5, label: "Governance",      color: "#C0645A", description: "RACI matrices, SIPOC" },
  { id: 6, label: "Publication",     color: "#777777", description: "Versioned bundled handoff" },
];

const COMPATIBLE_PLATFORMS = [
  "Claude Code", "OpenAI Codex", "GitHub Copilot",
  "Gemini CLI", "Cursor", "VS Code",
];

/** The repository as one file. scripts/check-public-downloads.mjs opens it after each deployment. */
export const SKILLS_ARCHIVE_URL = "https://codeload.github.com/OKHP3/mermaid-diagram-bpmn/tar.gz/refs/heads/main";

/** Installs the process skills in Claude Code. scripts/check-plugin-install.mjs runs it after each deployment. */
export const PLUGIN_INSTALL_COMMAND = "/plugin install bp-skill --marketplace OKHP3/mermaid-diagram-bpmn";

/** Copies the whole skill folder. The instructions call scripts and references, so SKILL.md alone is not enough. */
export function installCommand(id: string, folder: string): string {
  return [
    "# Run from your project root. Downloads the repository (about 10 MB) and keeps one skill.",
    `mkdir -p ${folder}`,
    `curl -fsSL ${SKILLS_ARCHIVE_URL} \\`,
    `  | tar -xz -C ${folder} --strip-components=2 mermaid-diagram-bpmn-main/skills/${id}`,
  ].join("\n");
}

/** The suite version, which is metadata.bp_skill_version in each of the 15 SKILL.md files (checked by a test). */
export const BP_SKILL_VERSION = "0.4.0";

// Each value matches metadata.version in that skill's SKILL.md (checked by a test).
const SKILL_VERSIONS: Record<string, string> = {
  "okhp3-process-intake-and-scope": "0.5.3",
  "okhp3-stakeholder-and-role-mapping": "0.5.2",
  "okhp3-elicitation-interviews": "0.8.1",
  "okhp3-as-is-process-capture": "0.3.2",
  "okhp3-process-narrative-authoring": "0.6.1",
  "okhp3-visual-process-modeling": "0.7.12",
  "okhp3-process-gap-exception-analysis": "0.3.2",
  "okhp3-future-state-change-strategy": "0.4.1",
  "okhp3-decision-model-authoring": "0.3.4",
  "okhp3-process-validation-scoring": "0.8.1",
  "okhp3-process-measures-controls": "0.4.1",
  "okhp3-sop-work-instructions": "0.8.0",
  "okhp3-raci-governance-matrix": "0.4.2",
  "okhp3-sipoc-generation": "0.5.1",
  "okhp3-publication-handoff-packaging": "0.3.2",
};

function previewFrontmatter(id: string, displayName: string, status: string, layer: string, produces: string, consumes: string, dependsOn: string[]): string {
  return `---\nname: ${id}\ndescription: "<see registry for the full task and trigger description>"\nlicense: "MIT"\ncompatibility: "Requires a skills-compatible agent; bundled scripts run locally with Node.js and no network access."\nmetadata:\n  bp_skill_version: "${BP_SKILL_VERSION}"\n  status: "${status}"\n  version: "${SKILL_VERSIONS[id]}"\n  author: "OverKill Hill P³"\n  project: "BP-SKILL: Business Process Agent Skill Suite"\n  category: "${layer}"\n  produces: "${produces}"\n  consumes: "${consumes}"\n  depends_on: "${dependsOn.join(", ")}"\n  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/${id}"\n  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"\n---\n\n## Purpose\n\n## When to Use\n\n## When NOT to Use\n\n## Trigger Conditions\n\n## Required Workflow\n\n## Input Contract\n\n## Output Contract\n\n## Standards References\n\n## Handoff`;
}

export const SKILLS: Skill[] = [
  {
    id: "okhp3-process-intake-and-scope",
    name: "okhp3-process-intake-and-scope",
    displayName: "Process Intake & Scope",
    status: "core",
    layer: 1,
    layerLabel: "Discovery",
    pipelineOrder: 1,
    description: "Start a Process Intake Record from a conversation, notes, a photo or a sketch. Identify the trigger, boundaries, owner and outcomes. Trace visible details to their source and keep uncertain labels or connections as questions.",
    purpose: "Turn the supplied evidence into an initial Process Intake Record (PIR) and scope statement. For gaps in an existing record, use Elicitation & Interview Facilitation.",
    triggerPhrases: ["document a process", "map a workflow", "capture a whiteboard sketch", "define process scope", "what processes do we have", "I need to capture how we do X"],
    consumes: ["request brief", "photo, sketch or transcription (optional)", "organization-profile.md", "process-taxonomy.md (optional)"],
    produces: ["pir.yaml", "scope-statement.md"],
    dependsOn: [],
    standardsRefs: ["BABOK v3 §3.1–3.4", "BABOK v3 §6.1", "BPM CBOK v4.0 Phase 1 (Alignment to Strategy and Goals)", "APQC PCF v7.4"],
    tags: ["discovery", "intake", "scope", "babok", "apqc", "pir", "process-boundary"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-process-intake-and-scope", "Process Intake & Scope", "core", "Discovery", "pir.yaml, scope-statement.md", "request-brief.md, organization-profile.md, process-taxonomy.md (optional), photo or sketch or transcription (optional)", []),
  },
  {
    id: "okhp3-stakeholder-and-role-mapping",
    name: "okhp3-stakeholder-and-role-mapping",
    displayName: "Stakeholder & Role Mapping",
    status: "core",
    layer: 1,
    layerLabel: "Discovery",
    pipelineOrder: 2,
    description: "Identify named stakeholders, operational roles, decision authorities, handoff owners, and separation-of-duties implications. Use this skill when a scoped process involves more than one role or crosses a functional boundary.",
    purpose: "Stakeholder and role clarity is a prerequisite for every downstream skill that references RACI, approval gates, or system ownership. This skill produces a structured stakeholder register aligned to BABOK §3.2 and populates the stakeholder_register section of PNS.md.",
    triggerPhrases: ["who owns this process", "identify stakeholders", "RACI for this process", "who do I talk to", "map roles and responsibilities"],
    consumes: ["PNS.md [draft-intake]", "role-dictionary.md", "organization-profile.md"],
    produces: ["PNS.md [scoped] with stakeholder register"],
    dependsOn: ["okhp3-process-intake-and-scope"],
    standardsRefs: ["BABOK v3 §3.2", "BABOK v3 Technique §10.39", "BABOK v3 Technique §10.43", "BPM CBOK v4.0 KA 8", "BPMN 2.0.2 Clause 10.8"],
    tags: ["stakeholder", "raci", "roles", "discovery", "babok", "governance", "separation-of-duties"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-stakeholder-and-role-mapping", "Stakeholder & Role Mapping", "core", "Discovery", "stakeholder-register.yaml", "pir.yaml, role-dictionary.md, organization-profile.md", ["okhp3-process-intake-and-scope"]),
  },
  {
    id: "okhp3-elicitation-interviews",
    name: "okhp3-elicitation-interviews",
    displayName: "Elicitation & Interview Facilitation",
    status: "core",
    layer: 1,
    layerLabel: "Discovery",
    pipelineOrder: 3,
    description: "Plan an interview or workshop from an existing PIR. Use the interview prompt to check a case with each role and the open questions template to track gaps or conflicting accounts.",
    purpose: "Prepare a question plan tied to the recorded steps and unresolved questions. Keep each participant's account separate until people confirm the handoffs, decisions and exceptions.",
    triggerPhrases: ["interview the stakeholders", "process capture interview prompt", "open questions template", "prepare interview questions by role", "interview the process owner", "facilitate a workshop", "what questions should I ask", "help me run discovery", "elicit the requirements"],
    consumes: ["pir.yaml (PNS stage [scoped])", "scope-statement.md"],
    produces: ["question-plan.yaml", "elicitation-notes.md"],
    dependsOn: ["okhp3-process-intake-and-scope"],
    standardsRefs: ["BABOK v3 §4", "BABOK v3 Technique §10.25", "BABOK v3 Technique §10.50", "BABOK v3 Technique §10.18", "BPM CBOK v4.0 KA 3"],
    tags: ["elicitation", "interview", "workshop", "discovery", "babok", "facilitation", "sme", "worksheets"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-elicitation-interviews", "Elicitation & Interview Facilitation", "core", "Discovery", "question-plan.yaml, elicitation-notes.md", "pir.yaml, scope-statement.md", ["okhp3-process-intake-and-scope"]),
  },
  {
    id: "okhp3-as-is-process-capture",
    name: "okhp3-as-is-process-capture",
    displayName: "As-Is Process Capture",
    status: "core",
    layer: 2,
    layerLabel: "Narrative",
    pipelineOrder: 4,
    description: "Transform elicited evidence into a normalized current-state process representation with stable step IDs. Use this skill when sufficient evidence exists to describe the current process steps, actors, triggers, and outputs.",
    purpose: "Before improvement or redesign is possible, the current state must be documented with precision. This skill normalises evidence into a canonical activity sequence with stable act-NNN step identifiers, exception placeholders, and system touchpoints that all downstream skills can reference unambiguously.",
    triggerPhrases: ["document the current state", "as-is process", "capture the existing workflow", "map how it works today", "baseline the process"],
    consumes: ["PNS.md [elicited]", "optional SOPs/screenshots/BPMN files"],
    produces: ["PNS.md [documented-as-is] with act-NNN step IDs, exception placeholders, system touchpoints"],
    dependsOn: ["okhp3-process-intake-and-scope"],
    standardsRefs: ["BABOK v3 §7.1–7.3", "BPM CBOK v4.0 KA 2 (Process Modeling)", "BPM CBOK v4.0 KA 3 (Process Analysis)"],
    tags: ["as-is", "current-state", "baseline", "capture", "process-documentation", "step-ids"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-as-is-process-capture", "As-Is Process Capture", "core", "Narrative", "as-is-process.yaml", "pir.yaml", ["okhp3-process-intake-and-scope"]),
  },
  {
    id: "okhp3-process-narrative-authoring",
    name: "okhp3-process-narrative-authoring",
    displayName: "Process Narrative Authoring",
    status: "core",
    layer: 2,
    layerLabel: "Narrative",
    pipelineOrder: 5,
    description: "Author the canonical Process Narrative Specification (PNS.md), the expository prose document that drives the entire suite. Use this skill when as-is process capture is materially complete and a formally structured narrative document is needed.",
    purpose: "PNS.md is the single handoff artifact that every downstream skill reads. This skill produces it in full: 13 required sections, versioned, organized around ISO 9001 §4.4.1, and aligned to BABOK Core Concept Model, SIPOC, RACI, business rules, decision points, KPIs, and controls. Nothing runs downstream without a modeled PNS.",
    triggerPhrases: ["write the process narrative", "author the PNS", "document this formally", "write the process specification", "create the process document"],
    consumes: ["PNS.md [documented-as-is]", "business-glossary-and-rulebook.md"],
    produces: ["PNS.md [modeled]: versioned, 13 required sections, organized around ISO 9001 §4.4.1"],
    dependsOn: ["okhp3-process-intake-and-scope", "okhp3-stakeholder-and-role-mapping"],
    standardsRefs: ["BABOK v3 §7.1–7.6", "ISO 9001:2015 §4.4.1", "ISO 9001:2015 §7.5", "IEEE/ISO/IEC 29148:2018", "BPM CBOK v4.0 KA 2"],
    tags: ["pns", "narrative", "iso9001", "babok", "raci", "sipoc", "business-rules", "kpis", "process-documentation"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-process-narrative-authoring", "Process Narrative Authoring", "core", "Narrative", "pns.yaml, pns.md", "pir.yaml, stakeholder-register.yaml, business-glossary-and-rulebook.md", ["okhp3-process-intake-and-scope", "okhp3-stakeholder-and-role-mapping"]),
  },
  {
    id: "okhp3-visual-process-modeling",
    name: "okhp3-visual-process-modeling",
    displayName: "Visual Process Modeling",
    status: "core",
    layer: 3,
    layerLabel: "Visual Modeling",
    pipelineOrder: 6,
    description: "Draw a BPMN model from a validated Process Narrative Specification (PNS), or recommend a separate viewer for another notation. Use the diagram readiness checklist and diagram type picker to choose a view. Open BPMN 2.0 files of other tools as text, and save diagrams as such files.",
    purpose: "Check the evidence for the reader’s question. Trace the lanes, gateways and flows of a process-map diagram to the PNS. Keep disputed assignments out of the model.",
    triggerPhrases: ["create a BPMN diagram", "check diagram readiness", "choose a diagram type", "visualize this process", "draw the swim lanes", "generate the process-map", "make a process diagram", "open this .bpmn file"],
    consumes: ["pns.yaml (PNS stage [modeled])", "notation-preferences.md", "role-dictionary.md", "integration-registry.md"],
    produces: ["bpmn-beta.mmd (source of truth)", "process-model.svg (optional)", "process-model.bpmn (optional)", "optional DMN if ≥ 3 policy-logic gateway branches detected"],
    dependsOn: ["okhp3-process-narrative-authoring"],
    standardsRefs: ["BPMN 2.0.2 / ISO 19510 Clauses 2, 7, 9, 10", "BPM CBOK v4.0 KA 2", "Mermaid 13 DiagramPlugin contract"],
    tags: ["bpmn", "mermaid", "process-map", "visual-modeling", "swimlane", "gateways", "pools", "lanes", "workflow", "worksheets"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-visual-process-modeling", "Visual Process Modeling", "core", "Visual Modeling", "bpmn-beta.mmd, process-model.svg", "pns.yaml, notation-preferences.md, role-dictionary.md", ["okhp3-process-narrative-authoring"]),
  },
  {
    id: "okhp3-process-gap-exception-analysis",
    name: "okhp3-process-gap-exception-analysis",
    displayName: "Gap & Exception Analysis",
    status: "core",
    layer: 2,
    layerLabel: "Narrative",
    pipelineOrder: 7,
    description: "Identify failure modes, undocumented variants, bottlenecks, policy conflicts, control weaknesses, and divergence between intended and actual practice. Use this skill when a modeled process requires quality analysis, improvement prioritization, or risk review.",
    purpose: "A modeled process shows what should happen; this skill surfaces what can go wrong and where it already diverges. It produces a structured issue log, gap register, and exception catalog aligned to ISO 9001 §10 nonconformity requirements — providing the evidence base that change strategy skills need.",
    triggerPhrases: ["find the gaps", "analyse exceptions", "what could go wrong", "process risk review", "identify improvement opportunities"],
    consumes: ["PNS.md [modeled]", "compliance-controls-registry.md", "organization-profile.md"],
    produces: ["PNS.md [analyzed] with issue log, gap register, exception catalog, remediation candidates"],
    dependsOn: ["okhp3-as-is-process-capture"],
    standardsRefs: ["BABOK v3 §8 (Solution Evaluation)", "BPM CBOK v4.0 KA 3", "BPM CBOK v4.0 KA 6", "ISO 9001:2015 §10"],
    tags: ["gap-analysis", "exception-analysis", "risk", "improvement", "nonconformity", "six-sigma", "bpm-cbok"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-process-gap-exception-analysis", "Gap & Exception Analysis", "core", "Narrative", "gap-analysis.yaml, exception-catalog.yaml", "pns.yaml, compliance-controls-registry.md, organization-profile.md", ["okhp3-as-is-process-capture"]),
  },
  {
    id: "okhp3-future-state-change-strategy",
    name: "okhp3-future-state-change-strategy",
    displayName: "Future-State & Change Strategy",
    status: "recommended-extension",
    layer: 2,
    layerLabel: "Narrative",
    pipelineOrder: 8,
    description: "Define the target-state process and change approach. Use this skill when gap analysis is complete and process improvement, redesign, or transformation is in scope. SCOPE LIMIT: covers process redesign only — not organisational change management, Prosci/ADKAR, training design, or communications planning.",
    purpose: "Gap analysis identifies problems; this skill translates them into a structured target-state design and a realistic change strategy. It updates PNS.md with future-state sections and transition assumptions, giving validation and publication skills the complete before/after picture required for conformance review.",
    triggerPhrases: ["design the future state", "to-be process", "process improvement plan", "what should the process become", "redesign this workflow"],
    consumes: ["PNS.md [analyzed]", "gap analysis output", "organization-profile.md", "process-taxonomy.md", "integration-registry.md"],
    produces: ["PNS.md updated with future-state sections, transition assumptions, change-strategy notes"],
    dependsOn: ["okhp3-process-gap-exception-analysis"],
    standardsRefs: ["BABOK v3 §6.2–6.4", "BPM CBOK v4.0 Phase 2 (Architect Changes)", "BPM CBOK v4.0 Phase 3 (Develop Initiatives)"],
    tags: ["future-state", "to-be", "change-strategy", "redesign", "transformation", "bpm-cbok", "babok"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-future-state-change-strategy", "Future-State & Change Strategy", "recommended-extension", "Narrative", "future-state.yaml, change-strategy.md", "pns.yaml, gap-analysis.yaml, organization-profile.md", ["okhp3-process-gap-exception-analysis"]),
  },
  {
    id: "okhp3-decision-model-authoring",
    name: "okhp3-decision-model-authoring",
    displayName: "Decision Model Authoring",
    status: "recommended-extension",
    layer: 3,
    layerLabel: "Visual Modeling",
    pipelineOrder: 9,
    description: "Move decision logic out of prose and BPMN gateways into formal DMN 1.4 structures. Use this skill when a PNS contains three or more gateway branches carrying policy logic, approval criteria, or scoring thresholds (MUST trigger), or when decision tables are explicitly requested (optional trigger).",
    purpose: "Complex gateway logic embedded in prose or BPMN diagrams is opaque to auditors and difficult to change. This skill externalises it into formal DMN 1.4 decision requirement diagrams and rule tables, with stable decision IDs that trace back to PNS rule set identifiers for full audit traceability.",
    triggerPhrases: ["create decision tables", "model the decision logic", "DMN for this process", "externalise the business rules", "decision model"],
    consumes: ["PNS.md [modeled or analyzed]", "business-glossary-and-rulebook.md", "compliance-controls-registry.md", "notation-preferences.md"],
    produces: ["DMN 1.4 DRD (Level 1 normatively)", "decision tables in Markdown", "stable decision IDs tracing to PNS rule set IDs"],
    dependsOn: ["okhp3-process-narrative-authoring"],
    standardsRefs: ["OMG DMN 1.4 (April 2023)", "BPM CBOK v4.0 KA 4 (Process Design)"],
    tags: ["dmn", "decision-model", "business-rules", "decision-table", "gateways", "rule-table", "process-logic"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-decision-model-authoring", "Decision Model Authoring", "recommended-extension", "Visual Modeling", "decision-model.yaml, dmn-table.md", "pns.yaml, business-glossary-and-rulebook.md, notation-preferences.md", ["okhp3-process-narrative-authoring"]),
  },
  {
    id: "okhp3-process-validation-scoring",
    name: "okhp3-process-validation-scoring",
    displayName: "Validation & Quality Scoring",
    status: "core",
    layer: 2,
    layerLabel: "Narrative",
    pipelineOrder: 10,
    description: "Test internal consistency, stakeholder alignment, standards conformance, completeness, and evidence strength. Produces a 0–100 quality score and a defect list. Use this skill whenever a narrative and any derived models exist and a quality gate is needed.",
    purpose: "Publication without validation produces undocumented debt. This skill runs 9 validation suites (V1–V9) across all BP-SKILL artifacts, scores them 0–100, classifies the result as Band A–D, and issues a publication gate recommendation — turning quality into a measurable, auditable decision rather than an opinion.",
    triggerPhrases: ["validate this process", "score the PNS", "quality check", "is this ready to publish", "review the process document"],
    consumes: ["PNS.md [modeled or analyzed]", "BPMN/DMN artifacts (if present)", "all context files"],
    produces: ["Quality scorecard (0–100)", "Defect list with V1–V9 validation results", "Publication approval recommendation", "PNS.md [validated] status update"],
    dependsOn: ["okhp3-process-narrative-authoring"],
    standardsRefs: ["BABOK v3 §5 (Requirements Life Cycle Management)", "ISO 9001:2015 §4.4.1", "IEEE/ISO/IEC 29148:2018"],
    tags: ["validation", "quality-scoring", "v1-v9", "publication-gate", "iso9001", "babok", "conformance"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-process-validation-scoring", "Validation & Quality Scoring", "core", "Narrative", "validation-report.yaml", "pns.yaml, pir.yaml", ["okhp3-process-narrative-authoring"]),
  },
  {
    id: "okhp3-process-measures-controls",
    name: "okhp3-process-measures-controls",
    displayName: "Measures & Controls Definition",
    status: "recommended-extension",
    layer: 4,
    layerLabel: "Operational",
    pipelineOrder: 11,
    description: "Define KPIs, SLAs, control points, approvals, and retained evidence requirements so the process can be governed after publication. Supports BPM CBOK v4.0 Phase 5 (Measure Success). Use this skill when a validated process is intended for operation, audit, or transformation tracking.",
    purpose: "A published process without measurable controls cannot be governed, improved, or audited. This skill adds a metrics-and-controls section to PNS.md with KPIs, SLA thresholds, mandatory approval gates, and evidence retention requirements aligned to ISO 9001 §4.4 and BPM CBOK Phase 5.",
    triggerPhrases: ["define the KPIs", "add controls to this process", "what metrics should we track", "governance requirements", "SLA definition"],
    consumes: ["PNS.md [validated]", "compliance-controls-registry.md", "organization-profile.md"],
    produces: ["Metrics-and-controls section in PNS.md", "Optional control matrix artifact"],
    dependsOn: ["okhp3-process-narrative-authoring"],
    standardsRefs: ["BPM CBOK v4.0 KA 5 (Process Performance Management)", "BPM CBOK v4.0 Phase 5 (Measure Success)", "ISO 9001:2015 §4.4 and §7.5", "BABOK v3 Technique §10.28 (Metrics and KPIs)"],
    tags: ["kpis", "measures", "controls", "governance", "iso9001", "sla", "performance-management", "compliance"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-process-measures-controls", "Measures & Controls Definition", "recommended-extension", "Operational", "measures-register.yaml, controls-register.yaml", "pns.yaml, compliance-controls-registry.md, organization-profile.md", ["okhp3-process-narrative-authoring"]),
  },
  {
    id: "okhp3-sop-work-instructions",
    name: "okhp3-sop-work-instructions",
    displayName: "SOP & Work Instruction Generation",
    status: "core",
    layer: 4,
    layerLabel: "Operational",
    pipelineOrder: 12,
    description: "Generate SOPs laid out for ISO 9001 §7.5 and role-specific Work Instructions from the validated process narrative. SOPs define what happens, who does it, and in what sequence. Work Instructions define step-by-step how to perform a specific task. All WIs trace back to their parent SOP and PNS step IDs. Use this skill when a validated narrative is intended for operational use.",
    purpose: "Validated narratives are authoritative but not operational. This skill converts PNS.md into two tiers of document: a Tier 2 SOP (governance-oriented, what and who) and Tier 3 Work Instructions (execution-oriented, step-by-step how) — all carrying parent_sop_id and source_step_ids for traceability to the ISO 9001 §7.5 documented information requirement.",
    triggerPhrases: ["write the SOP", "create work instructions", "generate the procedure", "document the steps", "operational documentation"],
    consumes: ["PNS.md [validated]", "organization-profile.md", "regional-context.md", "compliance-controls-registry.md", "role-dictionary.md"],
    produces: ["sop/<process-id>/SOP-<n>.md (Tier 2: governance-oriented)", "sop/<process-id>/WI-<role>-<step>.md (Tier 3: execution-oriented)", "All WIs carry parent_sop_id and source_step_ids[] traceability", "process-story.md (optional): why each step is done the way it is", "<process-name>/SKILL.md (optional): the process as an agent skill"],
    dependsOn: ["okhp3-process-narrative-authoring"],
    standardsRefs: ["ISO 9001:2015 §7.5.1–§7.5.3", "BPM CBOK v4.0 KA 4 (Process Design)"],
    tags: ["sop", "work-instructions", "documented-information", "iso9001", "procedure", "traceability", "operational"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-sop-work-instructions", "SOP & Work Instruction Generation", "core", "Operational", "sop.md, work-instructions.md, process-story.md, agent skill folder", "pns.yaml, organization-profile.md, regional-context.md, role-dictionary.md", ["okhp3-process-narrative-authoring"]),
  },
  {
    id: "okhp3-raci-governance-matrix",
    name: "okhp3-raci-governance-matrix",
    displayName: "RACI & Governance Matrix",
    status: "core",
    layer: 5,
    layerLabel: "Governance",
    pipelineOrder: 13,
    description: "Generate accountability structures for execution, approval, consultation, and information flows. Enforces exactly one Accountable role per task (RACI-V01). Supports RASCI variant. Use this skill when a multi-role process has shared ownership, approval requirements, or governance ambiguity.",
    purpose: "Accountability ambiguity is the most common cause of process breakdown. This skill generates a validated RACI matrix from PNS.md role and activity data, enforces the one-Accountable-per-task rule (RACI-V01), and produces both a human-readable Markdown table and a machine-readable CSV for integration with governance tooling.",
    triggerPhrases: ["build the RACI", "who is accountable", "responsibility matrix", "governance matrix", "accountability chart"],
    consumes: ["PNS.md [modeled]", "role-dictionary.md", "organization-profile.md"],
    produces: ["governance/<process-id>/RACI.md", "governance/<process-id>/RACI.csv", "RACI-V01 diagnostic if one-A-per-task rule violated"],
    dependsOn: ["okhp3-process-narrative-authoring"],
    standardsRefs: ["BABOK v3 Technique §10.39 (Roles and Permissions Matrix)", "BPM CBOK v4.0 KA 8 (Process Management Organisation)"],
    tags: ["raci", "governance-matrix", "responsibility", "accountability", "roles", "pmbok", "iso9001"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-raci-governance-matrix", "RACI & Governance Matrix", "core", "Governance", "raci.md, governance-matrix.md", "pns.yaml, role-dictionary.md, organization-profile.md", ["okhp3-process-narrative-authoring"]),
  },
  {
    id: "okhp3-sipoc-generation",
    name: "okhp3-sipoc-generation",
    displayName: "SIPOC Generation",
    status: "core",
    layer: 5,
    layerLabel: "Governance",
    pipelineOrder: 14,
    description: "Produce a high-level Supplier-Input-Process-Output-Customer view for executive communication and process chartering. Uses Six Sigma DMAIC completion sequence (Outputs first, then Customers, then backfill Inputs and Suppliers). Process column limited to 3–7 steps. Use this skill when a process boundary summary is needed for stakeholder communication or portfolio classification.",
    purpose: "Detailed process narratives are not suitable for executive briefings or portfolio governance. This skill generates a SIPOC table capped at 3–7 process steps, with APQC PCF identifiers attached, suitable for kickoff documents, project charters, and portfolio classification presentations.",
    triggerPhrases: ["create a SIPOC", "high-level process view", "executive process summary", "process boundary diagram", "SIPOC chart"],
    consumes: ["PNS.md [modeled]", "pir.yaml (early-stage use)"],
    produces: ["governance/<process-id>/SIPOC.md", "governance/<process-id>/SIPOC.yaml", "Five columns: S–I–P–O–C, 3–7 process steps, APQC IDs attached"],
    dependsOn: ["okhp3-process-narrative-authoring"],
    standardsRefs: ["BABOK v3 Technique §10.41 (Scope Modelling)", "Six Sigma DMAIC Define phase", "ISO 9001:2015 §4.4"],
    tags: ["sipoc", "process-summary", "executive", "six-sigma", "dmaic", "apqc", "process-boundary"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-sipoc-generation", "SIPOC Generation", "core", "Governance", "sipoc.md", "pns.yaml, pir.yaml", ["okhp3-process-narrative-authoring"]),
  },
  {
    id: "okhp3-publication-handoff-packaging",
    name: "okhp3-publication-handoff-packaging",
    displayName: "Publication & Handoff Packaging",
    status: "core",
    layer: 6,
    layerLabel: "Publication",
    pipelineOrder: 15,
    description: "Package the approved process artifact set for reuse, review, audit, and downstream implementation. Compiles a versioned publication bundle with a hashed manifest, an approvals record, and all derived artifacts. Use this skill when a validated process is ready for formal handoff, publication, or archiving.",
    purpose: "A validated process documentation set must be packaged for handoff with an auditable manifest, recorded approvals, and a changelog before it can be considered published. This skill assembles all BP-SKILL outputs into a versioned bundle with the records that ISO 9001 §7.5.3, control of documented information, asks for.",
    triggerPhrases: ["publish this process", "package for handoff", "create the publication bundle", "finalise and archive", "sign off the process"],
    consumes: ["PNS.md [validated]", "all derived artifacts", "all context references", "approval metadata"],
    produces: ["artifacts/<process-id>/publication/", "MANIFEST.yaml", "APPROVALS.yaml", "CHANGELOG.md", "Complete bundle: PNS + BPMN/DMN + SOPs + WIs + RACI + SIPOC"],
    dependsOn: ["okhp3-process-narrative-authoring", "okhp3-visual-process-modeling", "okhp3-sop-work-instructions"],
    standardsRefs: ["ISO 9001:2015 §7.5.3 (Control of documented information)", "BPM CBOK v4.0 KA 1 and KA 9", "agentskills.io packaging conventions"],
    tags: ["publication", "handoff", "bundle", "manifest", "approvals", "changelog", "iso9001", "archive"],
    compatibleWith: COMPATIBLE_PLATFORMS,
    skillMdPreview: previewFrontmatter("okhp3-publication-handoff-packaging", "Publication & Handoff Packaging", "core", "Publication", "MANIFEST.yaml, APPROVALS.yaml, CHANGELOG.md", "pns.yaml, bpmn-beta.mmd, sop.md", ["okhp3-process-narrative-authoring", "okhp3-visual-process-modeling", "okhp3-sop-work-instructions"]),
  },
];

export const VARIABLE_FILES: VariableFile[] = [
  {
    id: "organization-profile",
    filename: "organization-profile.md",
    displayName: "Organization Profile",
    description: "The organization's name, type, language and the title it uses for a process owner. Sets the defaults for intake, the process record and diagram titles.",
    requiredFields: ["org_name", "org_type", "primary_language", "process_owner_title"],
    usedBy: ["okhp3-process-intake-and-scope", "okhp3-process-narrative-authoring", "okhp3-visual-process-modeling"],
  },
  {
    id: "sector-context",
    filename: "sector-context.md",
    displayName: "Sector Context",
    description: "Industry sector, the matching APQC PCF category, regulators and typical processes.",
    requiredFields: ["sector", "apqc_pcf_category"],
    usedBy: ["okhp3-process-intake-and-scope", "okhp3-process-narrative-authoring", "okhp3-visual-process-modeling"],
  },
  {
    id: "regional-context",
    filename: "regional-context.md",
    displayName: "Regional Context",
    description: "Jurisdiction, currency, date format, time zone and data privacy rules. Useful for any cross-border or regulated process.",
    requiredFields: ["primary_jurisdiction", "currency", "date_format"],
    usedBy: ["okhp3-process-intake-and-scope", "okhp3-process-narrative-authoring", "okhp3-visual-process-modeling"],
  },
  {
    id: "role-dictionary",
    filename: "role-dictionary.md",
    displayName: "Role Dictionary",
    description: "Named roles with stable IDs, departments, authority levels and RACI defaults, so every document uses the same role names.",
    requiredFields: ["role_id", "display_name", "department"],
    usedBy: ["okhp3-process-intake-and-scope", "okhp3-process-narrative-authoring", "okhp3-visual-process-modeling"],
  },
  {
    id: "process-taxonomy",
    filename: "process-taxonomy.md",
    displayName: "Process Taxonomy",
    description: "Process families, known processes, their APQC PCF categories and how process IDs are numbered.",
    requiredFields: ["taxonomy_version", "id_prefix", "next_id_sequence"],
    usedBy: ["okhp3-process-intake-and-scope", "okhp3-process-narrative-authoring", "okhp3-visual-process-modeling"],
  },
  {
    id: "notation-preferences",
    filename: "notation-preferences.md",
    displayName: "Notation Preferences",
    description: "How diagrams are drawn by default: pools or none, ID style, task type, label length and how conditions are worded.",
    requiredFields: ["default_structure", "id_style"],
    usedBy: ["okhp3-visual-process-modeling"],
  },
  {
    id: "compliance-controls-registry",
    filename: "compliance-controls-registry.md",
    displayName: "Compliance & Controls Registry",
    description: "Standard controls with their framework, evidence, review frequency and owner, ready to cite in a process record.",
    requiredFields: ["control_id", "name", "framework", "description"],
    usedBy: ["okhp3-process-narrative-authoring"],
  },
  {
    id: "integration-registry",
    filename: "integration-registry.md",
    displayName: "Integration Registry",
    description: "Named systems with stable IDs, types, vendors, owners and integration styles, so system references stay consistent.",
    requiredFields: ["system_id", "system_name", "system_type"],
    usedBy: ["okhp3-process-narrative-authoring", "okhp3-visual-process-modeling"],
  },
  {
    id: "business-glossary-and-rulebook",
    filename: "business-glossary-and-rulebook.md",
    displayName: "Business Glossary & Rulebook",
    description: "Approved terms and definitions, and standing business rules with the authority behind each one.",
    requiredFields: ["term", "definition", "id", "description", "source"],
    usedBy: ["okhp3-process-intake-and-scope", "okhp3-process-narrative-authoring", "okhp3-visual-process-modeling"],
  },
];

export const PNS_LIFECYCLE: PnsLifecycleState[] = [
  { status: "draft-intake",      setBy: "okhp3-process-intake-and-scope",                order: 1 },
  { status: "scoped",            setBy: "okhp3-stakeholder-and-role-mapping",             order: 2 },
  { status: "elicited",          setBy: "okhp3-elicitation-interviews",   order: 3 },
  { status: "documented-as-is",  setBy: "okhp3-as-is-process-capture",                   order: 4 },
  { status: "modeled",           setBy: "okhp3-process-narrative-authoring",              order: 5 },
  { status: "analyzed",          setBy: "okhp3-process-gap-exception-analysis",       order: 6 },
  { status: "validated",         setBy: "okhp3-process-validation-scoring",   order: 7 },
  { status: "packaged",          setBy: "okhp3-publication-handoff-packaging",        order: 8 },
  { status: "published",         setBy: "okhp3-publication-handoff-packaging",        order: 9 },
  { status: "deprecated",        setBy: "authorized role post-publication",         order: 10 },
];

/** The 13 top-level sections of pns.yaml, in the order of the template and the schema reference. */
export const PNS_SECTIONS: PnsSection[] = [
  {
    number: 1,
    key: "process_box",
    title: "Process Box",
    documents: "The trigger, inputs with their sources, outputs with their consumers, acceptance criteria, resources, responsibilities and risks.",
    standard: "ISO 9001:2015 §4.4.1, processes and their interactions",
    naCondition: null,
  },
  {
    number: 2,
    key: "activity_sequence",
    title: "Activity Sequence",
    documents: "At least three steps in order, each with a stable act-NNN ID, one action and the role that does it. A step can belong to a larger step.",
    standard: "IEEE/ISO/IEC 29148:2018, requirements engineering",
    naCondition: null,
  },
  {
    number: 3,
    key: "roles_and_raci",
    title: "Roles and RACI",
    documents: "Every role with its ID, and one RACI entry for each step with exactly one Accountable role.",
    standard: "PMI PMBOK, responsibility assignment",
    naCondition: null,
  },
  {
    number: 4,
    key: "business_rules",
    title: "Business Rules",
    documents: "Each rule with its ID, its source and the steps it applies to.",
    standard: "BABOK v3 §10.9, business rules analysis",
    naCondition: "Keep the section. Leave its list empty when the process has none, which costs 10 of the 100 quality points.",
  },
  {
    number: 5,
    key: "decision_points",
    title: "Decision Points",
    documents: "Each decision with the step where it is made, its criteria, and at least two outcomes that name the next step.",
    standard: "OMG DMN, decision tables",
    naCondition: "Keep the section. Leave its list empty when the process has none, which costs 10 of the 100 quality points.",
  },
  {
    number: 6,
    key: "exception_paths",
    title: "Exception Paths",
    documents: "What can go wrong, what triggers it, how it is handled and the role that owns it.",
    standard: "ISO 9001:2015 §10.2, nonconformity and corrective action",
    naCondition: "Keep the section. Leave its list empty when the process has none, which costs 10 of the 100 quality points.",
  },
  {
    number: 7,
    key: "kpis",
    title: "KPIs",
    documents: "Each measure with its formula, data source, target and frequency.",
    standard: "ISO 9001:2015 §9.1, monitoring and measurement",
    naCondition: "Keep the section. Leave its list empty when the process has none, which costs 10 of the 100 quality points.",
  },
  {
    number: 8,
    key: "systems_and_integrations",
    title: "Systems and Integrations",
    documents: "Each system, its part in the process, how it connects and the steps it supports.",
    standard: "BPM CBOK, process design",
    naCondition: "Keep the section. Leave its list empty when the process has none, which costs 5 of the 100 quality points.",
  },
  {
    number: 9,
    key: "controls_and_compliance",
    title: "Controls and Compliance",
    documents: "Each control with its type, the standard it answers to and the steps it covers.",
    standard: "COSO Internal Control Integrated Framework",
    naCondition: "Keep the section. Leave its list empty when the process has none, which costs 5 of the 100 quality points.",
  },
  {
    number: 10,
    key: "open_questions",
    title: "Open Questions",
    documents: "What nobody has answered yet, who will find out and by when. A question can be marked as one that blocks publication.",
    standard: "BABOK v3 §4, elicitation",
    naCondition: "Keep the section. Leave its list empty when nothing is open.",
  },
  {
    number: 11,
    key: "babok_core_concepts",
    title: "BABOK Core Concepts",
    documents: "The change, need, solution, stakeholders, value and context. At least four of the six, 20 characters or more each.",
    standard: "BABOK v3 Core Concept Model",
    naCondition: null,
  },
  {
    number: 12,
    key: "revision_history",
    title: "Revision History",
    documents: "Each version with its date, the author's role and a summary of what changed.",
    standard: "ISO 9001:2015 §7.5.3, control of documented information",
    naCondition: null,
  },
  {
    number: 13,
    key: "validation",
    title: "Validation Results",
    documents: "The quality score and the two readiness flags. The scoring scripts write this section, never a person. It stays empty until then.",
    standard: "BP-SKILL validation rules V1 to V9",
    naCondition: null,
  },
];

export const PNS_FRONTMATTER_SCHEMA = `pns_version: "0.3.0"
process_id: ""
process_name: ""
process_owner: ""
department: ""
version: "0.1.0"
status: "draft-intake"
  # Valid values:
  # draft-intake | scoped | elicited | documented-as-is
  # modeled | analyzed | validated | packaged | published | deprecated
classification: ""    # public | internal | confidential | restricted
apqc_pcf_mapping: "" # e.g. "1.1.0" (PCF v7.4 element)
created_date: ""     # ISO 8601 date
last_modified_date: ""# ISO 8601 date
review_due: ""       # ISO 8601 date
pir_ref: ""          # process_id of the source PIR, required
approved_by: []      # list of role_ids from role-dictionary.md
standards:
  primary: "ISO 9001:2015 §4.4.1"
  supporting:
    - "BABOK v3 Core Concept Model"
    - "BPM CBOK v4.0"
    - "IEEE/ISO/IEC 29148:2018"
    - "APQC PCF v7.4"`;

export const SUITE_DOWNLOAD_FILENAME = "bp-skill-suite-v0.4.zip";
export const CONTEXT_PACK_FILENAME = "bp-skill-context-templates-v0.4.zip";
export const GITHUB_RAW_BASE = "https://raw.githubusercontent.com/OKHP3/mermaid-diagram-bpmn/main/skills";
export const CONTEXT_RAW_BASE = "https://raw.githubusercontent.com/OKHP3/mermaid-diagram-bpmn/main/context";
