# BP-SKILL

BP-SKILL documents a business process with you. Your agent interviews you or reads your notes, asks about what is missing, and writes one structured process record. From that record it makes a diagram, a standard operating procedure, work instructions, a RACI matrix, a SIPOC table, decision tables and a list of controls. The procedure, the work instructions and the RACI matrix show each step's ID, so a reader can trace a step back to the record.

## Try it

Start with one of these. The skills ask for what they need.

1. "Help me document how we approve purchase requests. Interview me one question at a time."
2. "Here are my notes from a call about customer refunds. Turn them into a process record, and list what is still unknown."
3. "Draw the process in pns.yaml as a process-map diagram, and check that every step can be traced to the record."
4. "Write the SOP and the work instructions for each role from pns.yaml."
5. "Compare the north and south versions of our onboarding process, and tell me what differs."

A usual order is intake, narrative, diagram, then the documents you need. You can start in the middle when you already have a record.

## What is inside

- `okhp3-as-is-process-capture`: Capture and normalise a current-state process description into a structured as-is process YAML with stable step identifiers.
- `okhp3-bpmn-recoverability-audit`: Audit a diagram-derived pns.yaml — lacking a companion pir.yaml, typically from okhp3-bpmn-to-process-narrative — and produce an explicit recoverability report on what process-map grammar can and cannot structurally encode.
- `okhp3-bpmn-to-process-narrative`: Reconstruct a traceable draft Process Narrative Specification from a textual process-map diagram.
- `okhp3-decision-model-authoring`: Author and validate decision models from PNS decision points using DMN-aligned rule tables.
- `okhp3-elicitation-interviews`: Use an existing Process Intake Record (PIR) to plan interviews and workshops.
- `okhp3-future-state-change-strategy`: Design a target-state process and a structured change strategy from a gap analysis.
- `okhp3-process-gap-exception-analysis`: Identify deviations, gaps, and exception paths between an as-is process capture and its intended design.
- `okhp3-process-intake-and-scope`: Document a new business process from a conversation, notes, a photo or a sketch.
- `okhp3-process-measures-controls`: Define process performance measures, KPIs, and compliance controls for a validated PNS.
- `okhp3-process-narrative-authoring`: Author and validate a Process Narrative Specification (PNS) from a PIR and stakeholder register.
- `okhp3-process-validation-scoring`: Orchestrate the full V1–V9 validation suite across all BP-SKILL process artifacts and produce a 0-100 quality score with band classification.
- `okhp3-process-version-comparison`: Compare two or more process records side by side across sites, teams or revisions.
- `okhp3-publication-handoff-packaging`: Assemble all validated BP-SKILL process artifacts into a publication-ready bundle with a manifest, approvals record, and completeness check.
- `okhp3-raci-governance-matrix`: Generate and validate a RACI matrix and governance responsibility document from a validated PNS.
- `okhp3-sipoc-generation`: Generate a SIPOC table from a validated PNS. Use this skill when the user needs a high-level process summary showing Suppliers, Inputs, Process steps, Outputs, and Customers; when they ask to produce a SIPOC, create a process summary table, or generate a one-page process overview.
- `okhp3-sop-work-instructions`: Generate Standard Operating Procedures (SOPs) and work instructions from a validated PNS.
- `okhp3-stakeholder-and-role-mapping`: Derive and validate a structured stakeholder register from a completed Process Intake Record.
- `okhp3-visual-process-modeling`: Check readiness and choose a diagram type. Use a validated PNS to draw a BPMN process or skill workflow with pools, lanes and gateways.

## What it runs

Some skills run small Node.js scripts from their own folder. The scripts check a record, or write a document from it. They work on the files in your process folder. Running a script again usually replaces the file it wrote before, but never work instructions that somebody edited. Two scripts can change your own file, and only with a flag: `--mark-validated` updates the record's status, and `--write` repairs a diagram. They install nothing, need no account, and send nothing over the network. There are no hooks and no MCP servers.

Your agent still sees what you tell it. Leave out personal details and anything your organization wouldn't share with that agent.

## Limits

- Diagrams use `process-map`, a text format for a documented BPMN 2.0 descriptive subset. It needs [its Mermaid plugin](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn) or the [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground) to draw.
- The skills don't run a process. They don't certify that you meet a standard.
- They cite BABOK, BPM CBOK, APQC PCF and ISO 9001 by section. None of these texts is included, and none of these bodies endorses this plugin.
- A document is only as good as its record. Have the people who do the work read it before you publish.

## If something goes wrong

- **A script doesn't start.** Check that `node --version` prints a version. Without Node.js the skills can still draft, and should say that a check wasn't run.
- **A script exits with an error about YAML.** The message names the line. The scripts read a plain subset of YAML, so ask the agent to rewrite that line in block style.
- **The wrong skill starts.** Name the one you want, such as `okhp3-sipoc-generation`.

Report a problem in the [issue tracker](https://github.com/OKHP3/mermaid-diagram-bpmn/issues). The skills are developed in [OKHP3/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn), and this package is generated from there. MIT license.
