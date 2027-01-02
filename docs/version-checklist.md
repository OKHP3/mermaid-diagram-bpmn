# BP-SKILL Version Checklist

This document is the authoritative definition of what constitutes a complete, releasable version of this project. It covers both the `process-map` DSL workstream and the BP-SKILL agent skill suite workstream. When the two disagree on version numbering, this file wins.

**Current evidence baseline:** 2026-08-22 — [Maturity Evidence Baseline](maturity-evidence-baseline-2026-08-22.md). This record distinguishes supported, provisional, disputed, and blocked claims; passing a version checklist does not establish external adoption.

See the [release checklist](../app/docs/release-checklist.md) for the maintained application test count. Earlier evidence describes the versions tested at that time.

**Authority scope.** This file supersedes all per-PRD release-state claims. The PRD lineage is:
PRD-03 (audit directive, archived) → PRD-04 (plugin convergence, archived) → PRD-05 (Phase A executed; Phases B–E remain as forward guidance) → **PRD-06 (product convergence, build directive complete 2026-12-31; its first-time user measures are still untested)**.
When `app/docs/roadmap.md`, `app/src/pages/About.tsx`, `README.md`, or any PRD states that a version is complete, planned, or current, this file is the ground truth. Update this file first; everything else is a derived view.

---

## How versions work

Version numbers follow `MAJOR.MINOR.PATCH`:

- **0.x** — pre-release development. No stability guarantee. Breaking changes between minor versions are expected.
- **1.0** — the first stable release: a plugin of its own with a frozen syntax, and the BP-SKILL package on npm. It doesn't wait for a BPMN diagram in Mermaid (DEC-041).
- **PATCH** — bug fixes and non-breaking content corrections within a minor version.

A version is **complete** when every criterion in its checklist is checked.
A version is **`[CURRENT]`** when it is the lowest in-progress version — the active focus of development.
Versions may be completed out of sequence when independent workstreams converge on different timelines: for example, V0.6 (Mermaid plugin packaging) was completed 2026-08-04 before V0.4 (Content and interactivity) because the plugin path was on the critical upstream engagement track. V0.4 therefore stayed `[CURRENT]` (lowest incomplete) until 2026-12-31 while V0.6 was `[DONE]`.

> **Note on `bp_skill_version` and UI labels.** The "BP-SKILL v0.4" label shown in `AgentSkills.tsx` and in each `SKILL.md` frontmatter (`bp_skill_version: "0.4.0"`) is the independently released BP-SKILL *suite* version — it records the published state of the skill files, not the overall project checklist status. These are separate tracks: the suite moved to `bp_skill_version: "0.4.0"` on 2026-12-31, when the V0.4 criteria were met. Each skill also has a `version` of its own. Do not conflate `bp_skill_version` with the checklist `[CURRENT]` label.

---

## Version history and completion criteria

### V0.1 — bpmn-beta prototype `[DONE]`

The minimal slice proving the DSL, parser, and renderer concepts.

- [x] Hand-written line parser with stack-based pool/lane block parsing
- [x] `BpmnDb` class with typed add/get API (nodes, flows, pools, lanes)
- [x] `BpmnRenderer` — SVG renderer in React with `bpmn-*` CSS classes
- [x] `getStyles()` — theme-aware CSS injected into SVG `<defs>`
- [x] `layoutGraph()` — flat layout + pool/lane-aware layout modes
- [x] Playground page — live two-panel editor with real SVG rendering
- [x] DSL Reference page — syntax tables for all node types, flow operators, directives
- [x] Architecture page — module workstream map
- [x] 5 canonical `.mmd` example fixtures (including pools/lanes)
- [x] Detector (`detect()` + `DETECTOR_KEY = 'BPMNDiagram'`)
- [x] Vitest unit tests — detector, DB, parser
- [x] Corpus integration tests for all 5 fixtures

---

### V0.2 — BP-SKILL pilot (4 skills) `[DONE]`

The proof-of-concept agent skill layer before the full pipeline was designed.

- [x] 4 `okhp3-*` skills scaffolded with full SKILL.md content (names at the time; these folders are no longer in `skills/`)
  - `okhp3-process-discovery`
  - `okhp3-process-narrative`
  - `okhp3-bpmn-for-mermaid`
  - `okhp3-mermaid-theme-builder`
- [x] `context/` variable layer — 9 context template files with YAML frontmatter
- [x] GitHub repository scaffolded (`OKHP3/mermaid-diagram-bpmn`)
- [x] Basic README covering both workstreams

---

### V0.3 — BP-SKILL suite — 15-skill pipeline scaffolded `[DONE]`

The full lifecycle pipeline designed, documented, and surfaced in the app.

- [x] 15-skill pipeline designed and documented (`skills/*/SKILL.md`)
- [x] `skills-registry.ts` — canonical data layer with all 15 skills, pipeline layers, PNS schema
- [x] Agent Skills browser page (`/skills`) — standard section, pipeline diagram, skill browser, variable layer, PNS schema viewer
- [x] Walkthrough page (`/walkthrough`) — end-to-end 15-skill guide
- [x] `SkillDetail` page (`/skills/:skillId`) — full skill spec with download
- [x] Single-skill and full-suite ZIP download buttons
- [x] PNS.md lifecycle tracker + 13-section schema viewer in UI
- [x] Documentation rewrite: README.md, AGENTS.md, docs/bp-skill-overview.md, docs/agent-skills-install.md, docs/pns-schema.md, docs/variable-layer-guide.md, docs/bp-skill-contributing.md, docs/adoption-blockers.md
- [x] GitHub Pages deployment workflow (BASE_PATH + dist/public path)
- [x] `bp_skill_version: "0.3.0"` in all 15 source SKILL.md files
- [x] The 4 V0.2 pilot skills marked deprecated in frontmatter
- [x] This version checklist published at `docs/version-checklist.md`
- [x] All tests passing — **historical V0.3 baseline: 717/717 across 36 test files** (run: `pnpm --filter @workspace/mermaid-diagram-bpmn run test`; see the current total above)
- [x] `pnpm run typecheck` passes clean

**Tag:** `v0.1.0` — 2026-08-04. All V0.3 criteria are met. This tag is the V0.3 baseline commit.

---

### V0.4 — Content and interactivity `[DONE]`

Make the suite genuinely usable and the UI interactive.

- [x] Interactive pipeline diagram: click any skill to navigate to its detail page
  _(checked 2026-12-23 by reading the code: `app/src/components/skills/PipelineDiagram.tsx` links each node to `/skills/:id`)_
- [x] PNS.md lifecycle advancement shown in Walkthrough table (which skill advances which state)
  _(checked 2026-12-23 by reading the code: `app/src/pages/SkillsWalkthrough.tsx` has a "PNS.md" column built from `PNS_TRANSITIONS`)_
- [x] Purchase-approval worked example tracing all 15 skills end-to-end
  _(checked 2026-12-23: `app/src/data/purchase-approval-steps.ts` has 15 distinct skill ids)_
- [x] Skill dependency flow diagram surfaced on the Architecture page
  _(2026-12-31: the diagram from `/skills` is on `/architecture` too, and its boxes open with the keyboard. `architecture-skill-dependencies.test.tsx`)_
- [x] `bp_skill_version: "0.4.0"` bumped across all 15 source files
  _(2026-12-31: `skills-registry-facts.test.ts` compares each file with the suite version. The five supplemental packages keep theirs)_
- [x] All tests passing
  _(2026-12-31: [CI on `main` at `ff02eeb`](https://github.com/OKHP3/mermaid-diagram-bpmn/actions/runs/52904513034) ran the unit, skill and browser tests in Chromium, Firefox and WebKit. All passed)_

---

### V0.5 — Validation tooling `[DONE]`

Machine-checkable quality gates for the skill suite.

- [x] `skill:validate` CLI — conformance checks for SKILL.md frontmatter and required sections
  _(2026-12-31: check C12 asks for seven sections with text in each of the 15 core skills. A missing and an empty section are both tested)_
- [x] `validate-pns.mjs`: schema-enforced PNS completeness check
  _(checked 2026-12-23: the script exists in the `okhp3-process-narrative-authoring` skill. Its results on the shipped examples were not re-verified)_
- [x] Eval suite with pass/fail fixtures for all 15 skills (runs via `pnpm eval:run`)
  _(2026-12-31: `evals/skill-outputs` has a complete and a poor input for each skill, and the poor one has to be answered with the right finding. It runs the scripts of the skills, not an agent)_
- [x] Completeness scoring scripts present and documented for all 15 skill output types
  _(2026-12-31: `pnpm run score:outputs`, described in [output-completeness.md](output-completeness.md))_
- [x] All existing tests still passing
  _(2026-12-31: `pnpm run eval:test` in CI, next to the tests named under V0.4)_

---

### V0.6 — Mermaid plugin packaging `[DONE]`

Wire the prototype to Mermaid's external diagram API.
Completed 2026-08-04 via PRD-04. See `docs/mermaid-compatibility.md` for the full evidence record.

- [x] Mermaid plugin integration with a detector, parse diagnostics, custom layout, SVG and process text
  _(current verification: `bpmn-plugin-integration.test.ts` exercises real `mermaid@13.0.0`; runs in the CI gate)_
- [x] Theme variable binding — `getStyles()` reads live Mermaid theme vars at render time
  _(verified: `bpmn-plugin-integration.test.ts` — "FR-018: live theme-variable binding" describe block)_
  _(2026-12-23: the Mermaid 13 plugin takes colors from the host theme through `ctx.theme`, not through `getStyles()`)_
- [x] Plugin entry point (`@okhp3/mermaid-diagram-bpmn`) exported from package
  _(verified: `lib/bpmn-plugin/package.json` `exports` map; `scripts/run-plugin-smoke.mjs`: packed consumer checks without a browser shim; run `pnpm run plugin:build`, then the script)_
- [x] Demo page shows live Mermaid-rendered `bpmn-beta` output
  _(verified: `/mermaid-host-demo` route in public app; `mermaid-host-demo.test.tsx` component tests)_

**Deferred from V0.6** (resolved narrowly in V0.9):
- Native-ESM browser CDN proof is covered for the pinned version pair. _(2026-12-23: version 0.2.0 also has a script-tag file, checked by the packed consumer)_

---

### V0.7 - Parser formalization `[CURRENT]`

Keep the existing parser for the published external plugin. A new core parser
is conditional on maintainer direction and a separately scoped implementation
decision. The current Mermaid guide targets a co-located Chevrotain parser;
Langium remains supported for existing upstream diagrams. DEC-025 supersedes
the earlier Langium assumption in DEC-013. See the
[October 22 audit](external-review/2026-10-22-mermaid-compliance-closeout.md).

- [x] Confirm the core-versus-external path and syntax with the existing #8160/#7699 effort before scheduling a parser migration
  _(2026-12-31: #8160 is closed, and the effort is in #9252. Its author agrees that this plugin stays separate, with the keyword `process-map` (DEC-039). The owner decided the same day that 1.0 is a plugin of its own (DEC-041). No Mermaid maintainer has answered. The formal parser and the parity branch below are only needed if a core contribution is ever agreed, and 1.0 does not wait for them)_
- [ ] Formal parser covers all supported bpmn-beta syntax (nodes, flows, pools, lanes, directives), using current upstream guidance if a core contribution is agreed
- [x] Error recovery: invalid lines produce a diagnostic, not a crash
  _(verified 2026-12-23: `bpmn-parser-language.test.ts`; DEC-028)_
- [x] Parser snapshot tests covering all 5 canonical fixtures
  _(verified 2026-12-23: `bpmn-parser-corpus.test.ts` reads every file in `app/examples/`)_
- [x] Visual regression tests for SVG renderer output
  _(verified 2026-12-23: `bpmn-renderer-snapshots.test.tsx` (markup) and `visual-regression.spec.ts` (23 pixel baselines, renewed that day))_
- [ ] Parity branch established before replacing prototype parser
- [x] LSP support (hover, completion, diagnostics in VS Code)
  _(2026-12-31: shown by hand in VS Code 1.151.0, as code-server 4.151.0, with Mermaid's language server 13.0.0 and the packed plugin. [How to set it up](mermaid-compatibility.md#vs-code-december-31-2026). There is no ready-made extension)_

---

### V0.8 — Quality gates `[PLANNED]`

Hardening before community exposure.

- [x] Coverage of the BPMN 2.0.2 Descriptive sub-class published element by element (`app/docs/conformance.md`)
  _(2026-12-23: `app/docs/conformance.md`. It is a coverage table, not a conformance claim)_
- [ ] Accessibility audit — WCAG 2.1 AA on all rendered SVG output
  _(2026-12-31: [the audit](diagram-accessibility-audit-2026-12-31.md) of the drawing found one fault, now fixed, and `diagram-accessibility.spec.ts` repeats it in CI. The automated part passes in Chromium: axe on the site and the host demo, and `app/e2e/keyboard-focus.spec.ts`. Across the 16 examples and both site themes, 482 of 486 labels could be measured, and all of those have at least 4.5:1. This stays open until someone runs the [manual session](experience-evaluation.md#manual-accessibility-session) with a screen reader)_
- [x] Bundle size baseline documented (< 50 kB gzip target): the plugin build was under the target on 2026-12-23; `pnpm run plugin:build` prints the current sizes
  _(2026-12-29: `index.cjs` and the script-tag file are 45 kB. `index.mjs`, which ships with its spaces and line breaks, is 51.9 kB and over the target. 2026-12-31, for 0.4.1: `index.cjs` 48.9 kB, the script-tag file 50.2 kB and `index.mjs` 55.9 kB)_
- [x] Dependency audit: no critical CVEs, license compatibility verified
  _(verified 2026-12-23: `pnpm audit` found no known vulnerabilities; the dependency and license gates in `pnpm run check:release-gates` passed)_
- [ ] LLM benchmark prompts — identical prompts tested across ChatGPT, Claude, Gemini for bpmn-beta generation accuracy
  _(2026-12-31: the prompts, the method and the scoring script are in [`benchmarks/process-map-generation`](../benchmarks/process-map-generation/README.md). No model has been run, so this stays open)_
- [x] CONTRIBUTING.md, SECURITY.md, CODE_OF_CONDUCT.md added to repo root
  _(CONTRIBUTING.md and SECURITY.md were present; CODE_OF_CONDUCT.md added 2026-08-05 — Contributor Covenant 2.1)_
- [x] Shared shape library extracted — geometry constants, `escapeXml`, `truncateLabel`, `taskMarkerSvg`, `gatewayMarkerSvg` live in `bpmn-shapes.ts`; both plugin and renderer import from it (TD-003, TD-012 resolved 2026-08-05)
- [x] SVG renderer snapshot tests — 5 corpus fixtures snapshotted via `BpmnRenderer`; any shape/class/geometry change now fails CI (TD-005 resolved 2026-08-05)
- [x] Layout regression tests — 20 assertions on flat and pool/lane layouts; node positions formula-verified (TD-006 resolved 2026-08-05)
- [x] Typed `ParseError` class with `line`, `column`, `code` fields; all 5 parser throw sites updated; re-exported from `bpmn-parser.ts` (TD-010 resolved 2026-08-05)
- [x] Layout with one set of columns across lanes and pools, routed connectors and wrapped labels. Invariant tests replace the position formulas above, on the canonical examples and on 800 random diagrams (2026-12-23)
- [x] Mermaid 13 text output draws the diagram in character cells (2026-12-23)

---

### V0.9 — Community and upstream prep `[PLANNED]`

Prepare for external contribution and Mermaid engagement.

- [x] Package published to npm at `@okhp3/mermaid-diagram-bpmn`
  _Published 2026-08-06: `@okhp3/mermaid-diagram-bpmn@0.1.1` — exports map (ESM + CJS + types), `files` allowlist, `sideEffects: false`. Smoke test (12/12) CI-gated in `publish-npm.yml`. Confirmed live: `npm view @okhp3/mermaid-diagram-bpmn` returns `0.1.1`._
  _Warning (2026-12-23): the published `@okhp3/mermaid-diagram-bpmn@0.1.1` does not work on Mermaid 13 (`plugin.parse is not a function`), though npm installs it without a warning. Version 0.2.0 replaces it._
  _Published 2026-12-27: [plugin 0.2.0 on npm](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn/v/0.2.0)
  requires Mermaid 13. See the [GitHub release](https://github.com/OKHP3/mermaid-diagram-bpmn/releases/tag/v0.2.0)._
- [x] Works when loaded from a browser CDN via native ESM against the tested Mermaid build
  _Current source pair `mermaid@13.0.0` + `@okhp3/mermaid-diagram-bpmn@0.4.1` uses the locally built module in `app/public/browser-cdn-example.html`. The npm 0.1.1 release requires a legacy host. See `docs/mermaid-compatibility.md` for evidence._
- [x] At least 3 illustrative real-world process examples contributed (not purchase-approval)
  _Employee onboarding, Quote to Order, and Support Ticket Triage are browser-verified corpus fixtures; see `docs/capability-ledger.md` for supported/deferred semantics and evidence boundaries._
- [x] Mermaid issue **#7699** engaged with prototype link — comment posted 2026-08-05: https://github.com/mermaid-js/mermaid/issues/7699#issuecomment-5196155299
- [x] Repeatable DFKI #7699 source check — `pnpm run check:dfki-7699` compares the live issue state, updated timestamp, labels, and a deterministic fingerprint of all author-authored fenced examples against `docs/dfki-7699-source-baseline.json`; drift fails with review/update instructions. Automated source recheck 2026-11-24 found only the 2026-11-17 `Triage: AI Classified` label/timestamp change; proposal text and author-example fingerprint were unchanged. No newer DOI or preprint link was found in the issue or project references checked, but publication status remains unverified and no human review is claimed. The check cannot prove that no DOI or preprint exists.
- [x] Mermaid issues **#2623** and **#660** engaged with prototype link — comments posted 2026-08-05: https://github.com/mermaid-js/mermaid/issues/2623#issuecomment-5198000488 and https://github.com/mermaid-js/mermaid/issues/660#issuecomment-5198000626
- [x] Reply state confirmed via GitHub API: checked 2026-08-07 and re-checked 2026-08-21: no maintainer replies to any OKHP3 comment on #7699, #2623, or #660 at either check date. Key intelligence: (1) #7699 was formally approved by @pbrolin47/COLLABORATOR per a 2026-06-12 comment on #2623; (2) competitor @derari has posted a working prototype and signalled PR intent (2026-07-31) but has not yet opened a Mermaid PR as of 2026-08-21; (3) recommended action is to wait until @derari's PR materialises before deciding on a second comment. Full analysis in `app/docs/competitive-landscape.md` Phase D sections. Re-read 2026-12-31: still no answer from @knsv on these three. The discussion moved to #9252, see `docs/promotion-strategy.md`.
- [ ] BP-SKILL suite listed in public Agent Skills registries (agentskills.io is the spec site. It has no directory and takes no skill submissions)
- [x] Comparison matrix published: bpmn-beta vs. DFKI #7699, PlantUML, Mermaid flowchart — live at `/comparison` (2026-08-05)
- [~] Wider distribution push: LinkedIn first, then Show HN the day after. The current text, facts and dates are in `docs/promotion-strategy.md`. Posting is a human action; update this entry with post URLs and a response summary when published.
- [x] Release notes drafted for v0.9 → v1.0
  _(2026-12-31: [draft](release-notes-1.0-draft.md), with what must be true before it can be used)_

---

### V1.0 - A stable plugin of its own `[PLANNED]`

The first stable release. BPMN for Mermaid stays a plugin of its own, next to Mermaid.

> **Decided by the owner on 2026-12-31 (DEC-041).** Until then the first item was a pull request that proposes `bpmn-beta` as a core
> diagram type. Somebody else leads that proposal in [#9252](https://github.com/mermaid-js/mermaid/issues/9252), and this project gave
> the keyword up (DEC-039). 1.0 does not wait for Mermaid's maintainers.

- [ ] DSL spec v1.0 frozen: no breaking syntax changes without a new major version. The [draft release notes](release-notes-1.0-draft.md)
      have the proposed wording of the promise, and the pages that say "may change before 1.0" change with it
- [ ] Plugin 1.0.0 published to npm as a stable release, through the [release checklist](../app/docs/release-checklist.md)
- [ ] BP-SKILL v1.0 published as standalone npm package (`@okhp3/bp-skill`)
- [x] Full plugin documentation written for Mermaid maintainers
  _(2026-12-31: [for-mermaid-maintainers.md](for-mermaid-maintainers.md))_
- [ ] All v0.x completion criteria met, except the formal parser and the parity branch in V0.7. Those two belong to a core contribution

---

## Updating this file

When a criterion is met: change `[ ]` to `[x]`. When a version's last criterion is checked, update its status label from `[PLANNED]` to `[DONE]` and update the UI version string in:

1. `app/src/pages/AgentSkills.tsx`: the `forge-eyebrow` paragraph in Section A
2. `app/src/data/skills-registry.ts`: `BP_SKILL_VERSION` and the names of the two downloads
3. All 15 `skills/*/SKILL.md` source files — `bp_skill_version` in frontmatter (use `sed -i`)

If this file and `docs/strategy.md` disagree, this file wins for version criteria. Strategy and engagement notes live in `docs/strategy.md`.
