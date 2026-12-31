# BP-SKILL — Business Process Agent Skill Suite

A practitioner introduction to BP-SKILL v0.3 for business analysts and process architects.

---

## What Agent Skills are

Agent Skills are the AI analogue of standard operating procedures. They are SKILL.md files — version-controlled, plaintext instruction sets that an AI agent reads at the start of a session to understand what it should do, when to do it, and what artifacts to produce. The key difference from a prompt template is activation: a skill declares its own trigger conditions, so the agent activates it automatically when the conversation matches — rather than requiring the practitioner to paste in the right prompt at the right moment. The [Agent Skills open standard](https://agentskills.io) (agentskills.io) defines the SKILL.md file format, the frontmatter schema, and the trigger mechanism. BP-SKILL is a business process suite packaged in that format.

---

## What BP-SKILL does

BP-SKILL packages the full business process documentation lifecycle as 15 core SKILL.md files. The repository also carries support skills, two reverse-direction extensions and a process comparison extension outside the public application catalog. The architecture has three layers.

**Skills** — 15 executable instruction sets, one per stage of the process documentation lifecycle. Each skill declares what it consumes, what it produces, and which BABOK, BPM CBOK, and APQC references inform its workflow. Hosts vary in script execution, permissions, and validation support.

**Process Narrative Specification (PNS).** The machine handoff is `pns.yaml`, a single document with top-level fields and sections.

**Variable Layer** — 9 context files that sit in your repository's `context/` directory. They encode organisation-specific vocabulary, role names, process taxonomy, and compliance requirements so that every skill produces output calibrated to your organisation, not generic boilerplate.

---

## Why process-map is the visual output layer, not the whole product

Practitioners who encounter this repository through the [live playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground) often assume process-map is the product. It is one output of one skill. Skill 06 (`okhp3-visual-process-modeling`) reads a completed pns.yaml and produces a process-map diagram — a text-first BPMN representation in a Mermaid-compatible code fence. The diagram is the deliverable that gets embedded in Confluence, pasted into a GitHub PR, or dropped into a README. Everything upstream of that diagram — discovery, stakeholder mapping, narrative authoring, gap analysis, gap remediation, validation — is handled by the other 14 skills.

---

## The 15 skills

### Layer 1 — Discovery

**01 okhp3-process-intake-and-scope** [core] — Structured process intake: scope boundary, business objectives, regulatory context, initial stakeholder set. Produces a Process Intake Record (PIR).

**02 okhp3-stakeholder-and-role-mapping** [core] — Stakeholder identification and RACI pre-assignment. Maps roles to APQC PCF activities. Produces a Stakeholder Register.

**03 okhp3-elicitation-interviews** [core] — Interview guide generation and facilitation support. Produces structured elicitation notes aligned with BABOK v3 elicitation techniques.

### Layer 2 — Narrative

**04 okhp3-as-is-process-capture** [core] — Converts elicitation notes into a structured as-is process description with numbered activity sequence, decision points, and exception paths.

**05 okhp3-process-narrative-authoring** [core] — Authors or refines the full pns.yaml, populating all 13 required sections from elicitation inputs.

**07 okhp3-process-gap-exception-analysis** [core] — Identifies gaps between as-is and target-state, exception paths not documented in the narrative, and missing handoff points.

**08 okhp3-future-state-change-strategy** [extension] — Documents the target state process and the change approach required to reach it.

**10 okhp3-process-validation-scoring** [core] — Runs the 9 traceability checks (V1-V9) against pns.yaml and produces a quality score (0-100) with a defect list.

### Layer 3 — Visual and Decision Modeling

**06 okhp3-visual-process-modeling** [core] — Converts pns.yaml activity sequence into a process-map diagram. The visual output layer.

**09 okhp3-decision-model-authoring** [extension] - Documents decision points as DMN-aligned YAML and Markdown tables.

### Layer 4 — Operational

**11 okhp3-process-measures-controls** [extension] — Defines KPIs, SLAs, and internal controls for each process activity.

**12 okhp3-sop-work-instructions** [core] — Generates SOPs and role-level work instructions from the validated pns.yaml, and a page that shows each step with the reasons and stories behind it. It can also write the process as an agent skill.

### Layer 5 — Governance

**13 okhp3-raci-governance-matrix** [core] — Produces a full RACI matrix from the activity sequence and stakeholder register.

**14 okhp3-sipoc-generation** [core] — Generates a SIPOC table (Supplier, Input, Process, Output, Customer) aligned to APQC PCF classification.

### Layer 6 — Publication

**15 okhp3-publication-handoff-packaging** [core] — Packages all outputs for stakeholder review: pns.yaml, BPMN diagram, SIPOC, RACI, SOPs, and a publication checklist.

---

## Recommended reverse-direction extensions

**okhp3-bpmn-to-process-narrative** [recommended extension] — Reconstructs a traceable draft PNS from process-map source text, preserving IDs and explicitly marking fields that the diagram cannot encode.

**okhp3-bpmn-recoverability-audit** [recommended extension] — Audits that draft against the process-map recoverability boundary, identifies unsupported or suspiciously populated fields, and routes the gaps to targeted elicitation before normal validation.

These extensions complete the text-to-diagram-to-text interchange concept without claiming that a diagram contains elicitation-only facts. They remain outside the 15-skill public application catalog until independent holdout evidence and a catalog decision are complete.

---

## Compare versions of one process

The standalone [process version comparison skill](../skills/okhp3-process-version-comparison/README.md) compares two or more labeled `pns.yaml` records across sites, teams, or revisions. It produces a Markdown table and matching YAML for steps, roles, decisions, exceptions, controls, and timing. Each finding cites its source. The analyst decides how to respond.

## PNS handoff and validation

Author the YAML using the [schema and worked example](./pns-schema.md).
The [scoring skill](../skills/okhp3-process-validation-scoring/references/validation-rules.md)
checks the actual PIR, PNS, and diagram. Blocking findings can prevent
publication readiness regardless of the score. Approval remains a separate
human decision.


---

## How the variable layer tailors the suite

Without the variable layer, BP-SKILL produces generic output: role names like "Process Owner" and "Subject Matter Expert", APQC process IDs for cross-industry benchmarking, and notation preferences set to process-map defaults.

With the variable layer populated, every skill personalises its output. `role-dictionary.md` replaces generic role names with your organisation's actual titles. `process-taxonomy.md` maps your internal process names to APQC PCF codes. `compliance-controls-registry.md` links process activities to your GRC control inventory. `business-glossary-and-rulebook.md` enforces your organisation's controlled vocabulary throughout every output document.

The minimum viable configuration is `organization-profile.md` (company name, industry, regulatory environment) and `role-dictionary.md` (role names and RACI defaults). The remaining 7 files add depth but are optional until the skills that specifically consume them are used.

---

## Where to go next

- **Install the skills:** [docs/agent-skills-install.md](./agent-skills-install.md) — platform-specific install commands for all 6 compatible platforms
- **Understand the PNS:** [schema and worked example](./pns-schema.md)
- **Configure the variable layer:** [docs/variable-layer-guide.md](./variable-layer-guide.md) — recommended completion order and field-level reference for all 9 files
- **Browse the skills:** [okhp3.github.io/mermaid-diagram-bpmn/skills](https://okhp3.github.io/mermaid-diagram-bpmn/skills) — interactive browser with downloads
- **Agent Skills standard:** [agentskills.io](https://agentskills.io) — the open format used for BP-SKILL packages
