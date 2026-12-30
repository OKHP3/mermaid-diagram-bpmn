# Guided process intake and agent handoff

Phase 2 adds `/intake` for process owners and analysts. It is a static, browser-only flow alongside the existing workbench and skills browser. It does not run skills, call an AI service, or generate a diagram from prose.

## Workflow

1. Capture a process brief: purpose, trigger, owner, outcomes, exclusions and evidence. Optional fields capture inputs and elicitation metadata.
2. Capture roles, ordered steps, known exceptions and open questions. Stable identifiers survive renaming and reordering. Removing a role leaves its steps explicitly unassigned.
3. Select an agent environment and download a focused handoff. The purchase starter is illustrative and intentionally incomplete. It supplies no approval thresholds or invented validation results.
4. Import returned `process-bundle.json` or `diagram.mmd`, inspect the preview, then apply a copy. Open the existing workbench inside the intake to edit source and export SVG while retaining process context.

Syntax diagnostics, open questions and a reported stakeholder review are separate. Source or brief changes reset the review record and computed PIR validation. A recorded review requires a reviewer, notes and parseable source. It is not independent approval verification, and unresolved questions may remain.

## Process worksheets

Open **Worksheets** beside the step number at any point. Each Markdown download
includes a fictional case, R17, for practice without real records. Keep practice
answers separate from a real brief. The fillable PDF gives you four blank pages
to use offline. The browser does not import completed worksheets.

| Worksheet | What to do |
|---|---|
| [Interview prompt](../skills/okhp3-elicitation-interviews/references/process-capture-interview-prompt.md) | Follow one case with one role. Ask separately for permission to take notes and to share them. |
| [Open questions](../skills/okhp3-elicitation-interviews/references/ambiguity-open-questions-template.md) | Give each gap an ID. Record conflicting accounts and who will check them. |
| [Readiness checklist](../skills/okhp3-visual-process-modeling/references/diagram-readiness-checklist.md) | Run ten checks for one reader question. Hold the view if a required fact is missing or disputed. |
| [Diagram type picker](../skills/okhp3-visual-process-modeling/references/mermaid-diagram-type-picker-prompt.md) | Use the same checks to choose a view. Recheck if the question or evidence changes. |

For each check, give an evidence ID for **Yes**, a question ID for a gap
or a reason where **N/A** is available. Confirm the answers in the checklist
for this question and focus. To include the diagram choice, continue to the
picker before adding the assessment. Edits require a fresh confirmation.

Worksheet entries stay in this tab as you switch steps. Leaving intake,
reloading or opening another brief clears unadded entries. **Add to brief**
appends a note to `scope.evidence`. **Open questions** also adds the question
and its status to `pir.open_questions`. Only added entries follow the brief
into recovery, exports and handoffs. The usual size limits apply. Adding a
note resets the reported review and computed PIR validation. Recording a
review clears the form so the same notes cannot carry over to a later revision.

Start an open question with an ID such as `Q1` or `GAP-23`, followed by a
space and the question. Use the same ID and wording to update its status.
The evidence retains each entry. The active list contains one question.
If that ID has different wording or multiple matches, review it in
**People & steps** before adding the entry. Questions without IDs match
only when their wording is identical.

After changing a brief with an import preview open, select the file again
to preview it with the latest notes.

**Hold** and **Draft for review** describe the evidence for that view. Neither
sets a score, records stakeholder review or authorizes publication. The picker
leaves the source untouched. On hold, ask for the missing evidence. If another
notation fits, explain the choice separately. In either case the agent returns
the updated bundle with its existing source intact. Only a supported BPMN
view calls for a matching `diagram.mmd`.

## Photos and sketches

In **Process brief**, open **Use a photo or sketch**. You can preview a JPEG,
PNG or WebP file up to 12 MB, or enter a transcription without selecting a
file. Give the source a short label, such as “Sketch A, top row.” Copy only
legible steps and connections. Put each uncertainty on its own line under
**Questions to resolve**. The browser does no automatic image recognition.

**Add notes to brief** appends the labeled text to `scope.evidence` and the
questions to `pir.open_questions`. The same bundle limits and review reset
apply as for other edits. Existing steps, assignments and evidence stay intact.
An oversized edit leaves your entries available for correction.

The image stays in memory for the current brief. Removing the preview,
opening a different brief or leaving the intake page releases it. Neither
the file nor its name is added to the draft, JSON or ZIP. Review your text
before sharing. A separate image-capable agent can read a redacted image
you choose to provide using the [visual intake procedure](../skills/okhp3-process-intake-and-scope/references/visual-intake.md).

## Transport contract

`app/src/lib/process-bundle.ts` defines the `bpmn-process-bundle`, version `1` envelope. Its `pir` member follows the existing PIR `0.1` fields in `skills/okhp3-process-intake-and-scope/references/pir-schema.md`. This is an editable discovery draft: empty values are permitted and remain unresolved. The envelope adds `scope` (purpose, exclusions, evidence), `diagram` (source, provenance), and `review` (reported status, reviewer, notes). These support the existing scope-statement and diagram deliverables; they do not replace PIR or PNS.

The import boundary validates required shapes, enums, supported versions, dates, stable IDs, duplicate IDs and text/list limits. Unsupported fields are rejected with an explicit message instead of being silently discarded. All supported optional PIR fields survive a round trip even when the form has no dedicated editor for them. An unmatched step owner is retained and exposed as an unresolved question. Imported review assertions are labeled as reported, not verified.

Limits: 1 MB per imported file and complete formatted JSON export, 500,000 source characters, 10,000 characters per other text field, 200 entries per collection. Import and edit checks reserve the full UTF-8 envelope, including JSON escaping, so accepted data can be downloaded and reopened. Oversized edits leave the previous version intact with a visible error. A `.mmd` file must have a `process-map` header; the shared detector permits leading comments, and syntax errors remain available for repair. YAML, ZIP, BPMN XML and other Mermaid formats are not imported. Unzip the handoff and select its JSON or source file. Additional PNS, mapping, narrative and evidence files remain outside the envelope and should be retained alongside it.

## Handoff package

The downloadable ZIP contains the bundle, PIR YAML, scope statement, instructions, the current browser syntax standard, and these five complete source skill packages (excluding tests and dependency directories): intake, elicitation, stakeholder mapping, narrative authoring and visual process modeling. Vite reads canonical repository files at build time. Downloads do not fetch a mutable upstream package or substitute placeholders for missing files. The ZIP module loads only when requested.

Every target includes all four Markdown worksheets in the interview and visual modeling skills. `HANDOFF.md` points to their locations under the selected platform folder.

The browser standard takes precedence over older shorthand examples in portable skills. The handoff requires the agent to disclose missing mappings, unperformed checks and unresolved facts. `validate-intake.mjs` invokes the canonical PIR validator and scorer using JSON input, avoiding the legacy minimal YAML reader's string coercion and escaping limitations. It reports results without mutating the bundle. The browser checklist is not the canonical completeness score.

Platform folders are `.agents/skills` for this project's Codex convention, `.claude/skills` for Claude Code, `.github/skills` for Copilot in VS Code, or `skills` for an explicit portable handoff. Verify platform support when changing this contract. References checked November 3, 2026: [Claude Code skills](https://code.claude.com/docs/en/skills), [VS Code agent skills](https://code.visualstudio.com/docs/agent-customization/agent-skills). No provider integration or provider execution is claimed by packaging alone.

## Recovery and privacy

Brief recovery uses `bpmn-intake:draft:v1:` keys, separate from standalone workbench drafts. Each mounted intake owns its key; another tab never silently replaces its active record. Opening an example, imported result or saved brief retains the previous record and opens a copy. Unavailable storage is visible, with download and navigation protection. Malformed recovery records are ignored without deletion. Saved briefs can be removed explicitly.

Intake content is not put in the address bar. The embedded workbench suppresses ordinary source URL synchronization. Its explicit Share action creates a standalone `/playground` link containing source only. Download a bundle to retain the accompanying context. The site privacy notice describes both storage paths.

## Verification

`app/src/__tests__/process-worksheets.test.ts` verifies that every target
receives the four canonical references. `app/e2e/intake-worksheets.spec.ts`
checks note transfer, downloads, readiness, review resets and accessibility.

`app/src/__tests__/process-bundle.test.ts` covers transport validation, canonical PIR compatibility, unknowns, lossless JSON round trips, source import, YAML quoting, package completeness and platform instructions. `app/e2e/process-intake.spec.ts` exercises the complete purchase path, actual ZIP contents and Node validation adapter, import previews, recovery across tabs, review invalidation, source repair, storage denial, mobile layout and accessibility. It runs in the existing Chromium, Firefox and WebKit CI matrix. Visual baselines include intake desktop/mobile in both themes. Existing workbench, plugin, skill and release gates remain required.

## Transcript-driven sessions

Use [Transcript sessions](transcript-sessions.md) at `/sessions` for meeting
excerpts, explicit/keyword checkpoints and claim-level source review. The
separate session envelope preserves this version 1 process-bundle contract.
