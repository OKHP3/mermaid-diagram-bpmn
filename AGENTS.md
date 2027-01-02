# Agent Guide: BPMN for Mermaid

This file is the canonical agent guide for this repository. Read it before
editing files. `CLAUDE.md` and `.github/copilot-instructions.md` point here.
`replit.md` contains Replit-specific notes and is useful context, but this file
is authoritative when the two disagree.

When this guide is silent on language, file naming, stray files, `.gitignore` or
general guardrails, follow Sections 0, 1, 2.1, 3, 4 and 7 of
[OverKill Hill's `AGENTS.md`](https://github.com/OKHP3/OverKill-Hill/blob/main/AGENTS.md).
This guide wins where the two differ. When you add a deliberate difference, call it
an override and give the reason.

## Project identity

**Confirmed:** This is the `OKHP3/mermaid-diagram-bpmn` Git repository. It is a
pnpm monorepo containing a React playground application and a BP-SKILL suite.
The public project name is **BPMN for Mermaid**. The DSL header is
`process-map`.

**Confirmed purpose:** The project provides a readable, text-first DSL for a
documented BPMN descriptive subset. The browser application parses the DSL,
lays out the model, and renders SVG. The repository also contains 15 portable
business process skills, context templates, evaluation fixtures, and a static
skills browser.

**Inferred mission:** Make process diagrams and related process documentation
easy to author, review, version, and reuse in Mermaid-oriented workflows.

**Confirmed direction (DEC-041):** Version 1.0 is a stable plugin of its own, with a
frozen syntax and a stable npm release. It does not wait for a place in Mermaid's
core. This is a direction, not a current production guarantee.

## Current status

The project is a working prototype and documentation site, not a finished
product or a BPMN execution platform. Version 0.4.1 is on npm and needs
Mermaid 13. Version 0.1.1 uses the earlier Mermaid API and fails on Mermaid 13.

- The parser, `BpmnDb`, validation, layout, router, scene, React renderer,
  detector, and Mermaid plugin are present under `app/src/lib/`. Every source
  line is read or reported (DEC-028). A diagram starts with `process-map`. The old first word,
  `bpmn-beta`, is read with a warning (DEC-039), and so is the spelling proposed for Mermaid itself (DEC-027). The element set follows DEC-026.
- `bpmn-language.ts` is the editor facet for Mermaid's language service, shipped
  as the package's `/language` entry. `bpmn-analyze.ts` is the diagnosis it
  shares with the plugin. `bpmn-diagnose.ts` gives the playground and the intake
  page every error and warning with its line.
- The playground and documentation routes are present under `app/src/pages/`.
- Guided process intake and agent handoff are available at `/intake`. The
  version 1 process bundle wraps the existing PIR 0.1 contract, scope, diagram
  source and a reported review. Skills execute in the user's agent environment,
  not in the browser. See `docs/guided-process-intake.md` for import, recovery,
  handoff packaging and verification boundaries.
- Guided intake worksheets use the four Markdown references listed in
  `app/src/data/process-worksheets.json`. Edit the originals in the interview
  and visual modeling skills. Keep their downloads, the blank fillable PDF,
  the suite ZIP and all four agent handoffs aligned. Only explicit additions
  enter `scope.evidence` or `pir.open_questions`. Worksheet decisions never
  set computed scores or grant approval.
- Transcript sessions at `/sessions` retain source revisions in tab memory,
  prepare external-agent handoffs, and require claim-level evidence review before
  applying candidate changes. See `docs/transcript-sessions.md`. Phase 4B supports
  externally prepared Notion snapshots and reported agent execution receipts;
  see `docs/session-bridge-pilot.md`. Live provider feeds and in-browser AI remain
  outside the implemented scope. Hash bindings detect mismatches, not authenticity.
- The public claim is always "a documented BPMN 2.0 descriptive subset". See
  `app/docs/conformance.md`.
- `app/src/lib/bpmn-plugin.ts` implements Mermaid's DOM-free DiagramPlugin API.
  It uses the host SVG writer and supports review text through the ASCII format.
  `app/src/lib/__tests__/bpmn-plugin-integration.test.ts` is a CI check
  which runs real `mermaid@13.0.0` against the canonical corpus. Both the
  application and packed consumer use strict mode. The browser example pairs
  a pinned CDN host with the locally built module. Version 0.1.1 uses the
  legacy API. Check `docs/mermaid-compatibility.md` before making
  compatibility or publication claims.
- The 15 source skills and six evaluation suites are present. Generated skill
  and context copies are present under `app/public/`.
- The application is intended to be static and browser-only. GitHub Pages is
  deployed by `.github/workflows/deploy-gh-pages.yml`.

The following baseline notes describe the current repository state:

- `pnpm run skill:validate` checks the 15 core BP-SKILL packages, the
  supplemental packages and the nine context templates. `pnpm run
  skill:validate:agents` checks the `.agents/skills` packages.
- `pnpm run check:generated` confirms that the generated data files are current.
- The Pages deployment workflow (`deploy-gh-pages.yml`) runs typecheck, app
  tests, skill tests, and skill validation before the build step.
- Test counts and bundle sizes change. Run the commands below to see them.
  `docs/capability-ledger.md` records dated baselines.

Treat these as evidence-backed risks. Do not silently describe them as fixed.

## Scope and non-goals

The application is deliberately client-side and static. Do not add any of the
following without an explicit project decision:

- backend routes, API services, databases, or server-side diagram processing
- login, authentication, user accounts, payment processing, or cloud storage
- AI API calls or LLM inference inside the application
- BPMN XML in the plugin, the npm package or the site. Only `app/src/lib/exchange/`
  reads and writes it, for the skills (DEC-037). Nothing else imports that folder
- `bpmn-js`, `bpmn-moddle`, or another BPMN runtime dependency
- unpinned production CDN dependencies
- executable BPMN semantics or claims of full BPMN 2.0 conformance

The BP-SKILL suite is a separate deliverable in the same repository. Skills
must remain portable, conform to the Agent Skills format, use lowercase
hyphenated directory names, and avoid embedding copyrighted external standards
content.

## Repository map

There are no nested Git repositories or separate projects inside this checkout.

```text
app/                         React/Vite static application package
  src/lib/                   parser, database, detector, layout, renderers
  src/pages/                 application routes and walkthroughs
  src/components/            React components
  src/__tests__/             application-level Vitest tests
  src/lib/__tests__/         parser, database, renderer, and corpus tests
  data/                      hand-authored and generated application data
  examples/                  canonical process-map .mmd fixtures
  docs/                      application architecture and product documents
  standards/                 DSL, parser-safety, and BPMN references
  public/                    static assets plus generated skill/context files
  scripts/generate-skill-files.mjs
                             generator for public skill and context files
  scripts/pns-template.mjs   source of the blank PNS template
  .replit-artifact/artifact.toml
                             required Replit registration file
scripts/                     root validation and packaging scripts package
  src/parse-yaml-minimal.mjs shared YAML helper used by root scripts
skills/                      15 core BP-SKILL packages plus supplemental ones
context/                     nine source variable-layer templates
evals/                       six evaluation suites; skill-outputs covers all 15 core skills
benchmarks/                  how well language models write process-map, how well they follow a process and act in it
                             in four forms, and a comparison of answers with and without the process skills
docs/                        repository-level documentation; notation-review/ is the kit for BPMN practitioners
lib/bpmn-plugin/             the npm package, built from app/src/lib/
fixtures/plugin-smoke/       clean-install consumer of the packed plugin
standards/                   pointer page to app/standards/
brand-styles/                Forge style profiles that brand:check reads
artifacts/mockup-sandbox/    design mockups; not built, tested or deployed
.claude-plugin/              marketplace file that installs the process skills as one plugin
.agents/skills/              48 skills for agents working in this repository
.agents/memory/              dated lessons from earlier agent sessions
.agents/prompts/             reusable audit prompts, run only when asked
.github/workflows/           GitHub Pages deployment workflow
```

The root workspace declares `app`, `lib/*`, `lib/integrations/*`, and
`scripts` package patterns. Current packages are `app`, `scripts`, and
`lib/bpmn-plugin`. The consumer fixture under `fixtures/plugin-smoke` is
installed separately and is not a workspace importer.

## Architecture and data flow

The analyst workbench at `/playground` provides Diagram, Source, and Split views
through the optional `view` query parameter. Both panels stay mounted so canvas
gestures and SVG export remain available. `useWorkbenchDrafts` saves edits in
versioned browser-local records, one writer per mounted editor. Restoring opens
a copy and never silently replaces another tab's source. Keep recovery, storage
failure, example switching, and shared URL regression coverage when changing it.
The privacy page documents local retention and source-bearing shared URLs.

Preserve this application pipeline:

```text
process-map text
  -> bpmn-detector.ts
  -> bpmn-parser.ts        (BpmnDb, issues; bpmn-validate.ts warns)
  -> bpmn-fold.ts          (what a reader sees of it; the text is checked whole)
  -> bpmn-layout.ts        (bpmn-router.ts, bpmn-text.ts)
  -> bpmn-scene.ts         (what every element looks like)
  -> bpmn-plugin.ts (Mermaid SVG) or bpmn-renderer.tsx (playground SVG)

bpmn-layout.ts -> bpmn-ascii.ts (the same arrangement in character cells, for the plugin's text format and the playground)
bpmn-fold.ts -> bpmn-steps.ts   (the same process as numbered steps, for `/steps` and the playground)

bpmn-parser.ts -> bpmn-analyze.ts -> bpmn-plugin.ts and bpmn-language.ts (editors)
                                  -> bpmn-diagnose.ts (playground and intake, with bpmn-lint.ts advice)
```

`bpmn-folding.ts` is the one file that meets the page: a Mermaid extension, shipped as
`/folding`, that opens and closes sub-processes with a click or the keyboard (DEC-034).

`bpmn-steps.ts` writes what the drawing shows as numbered steps (DEC-035). Its words come from fixed phrases
and the author's labels, never from a model. Each new element or flow kind needs its phrase there too.

`bpmn-plugin.ts` is a DOM-free Mermaid 13 `DiagramPlugin`, registered with
`mermaid.registerPlugins([bpmnPlugin])`. It and the React renderer draw the same
scene, so a shape is changed in one place.

`app/src/lib/exchange/` converts between BPMN 2.0 XML and process-map text (DEC-037). It uses the parser, the fold
and the layout above. `app/scripts/build-bpmn-exchange.mjs` bundles it into the one-file script
`skills/okhp3-visual-process-modeling/scripts/bpmn-exchange.mjs`. After a change to any of these sources, run
`pnpm run regen:generated`. `check:generated` fails until then.

The authorities for syntax are:

- `app/docs/dsl-spec.md`
- `app/src/lib/bpmn-parser.ts`
- `app/standards/bpmn-beta-standard.md` and `app/standards/parser-safety-checklist.md` for engineering rules

Use syntax such as `task:user t1 "Review Request"`, `start s1`, and `t1 --> g1`.
Do not introduce flowchart metadata syntax as process-map syntax. The one exception
is `id@{ view: collapsed }` and `id@{ view: expanded }`, which fold a sub-process or
call (DEC-033). Names, types and shapes never go in `@{ }`. A link is the flowchart line
`click t1 href "address" "Why this step"` (DEC-038), never a callback. Samples in the
docs and site pages are checked by `app/src/__tests__/documented-samples.test.ts`.

## Technology and runtime

The declared and checked-in stack is:

- Current stable Node LTS pinned in `.node-version` for CI; Replit provides Node 24
- pnpm 12 pinned in the root `packageManager` with separate toolchain and application lockfile documents
- TypeScript, React, and Vite pinned exactly in manifests and the workspace catalog
- Tailwind CSS 4 through the Vite plugin
- wouter for client-side routing
- Vitest for application tests, pinned in `app/package.json`
- ESM JavaScript for root validation and packaging scripts

CI tests maintenance scripts with the exact stable Python in `.python-version`.
Replit still provisions Python 3.11 because current bugfix-support modules are
unavailable there. Python files support repository and skill maintenance;
there is no Python web application or pip manifest.
Older notes mention Express and Drizzle; the current application architecture
does not use a backend, API, or database.

See `docs/vendor-maintenance.md` for the active maintenance policy and exceptions,
`docs/technology-inventory.md` for the dated inventory,
and `docs/technology-versions.md` / `.json` for generated package/action evidence.
Manifests and the lockfile take precedence over dated prose version lists.

## Commands

Run from the repository root after dependencies are installed:

In Replit, substitute `bash scripts/replit-pnpm.sh` for `pnpm` below. The
artifact and post-merge hook use npm to launch the exact native pnpm version
from the root manifest. See `replit.md` for the first install.

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm --filter @workspace/mermaid-diagram-bpmn run dev
pnpm --filter @workspace/mermaid-diagram-bpmn run test
pnpm --filter @workspace/mermaid-diagram-bpmn run typecheck
pnpm --filter @workspace/mermaid-diagram-bpmn run skill:generate
pnpm run skill:validate
pnpm run skill:test
pnpm run check:generated
pnpm run check:scope
pnpm run eval:run
pnpm run skill:plugin
pnpm run skill:plugin:check
pnpm run skill:plugin:test
pnpm run check:plugin-install
pnpm run check:plugin-install:test
pnpm run check:standards-licensing
pnpm run check:standards-licensing:test
pnpm run eval:test
pnpm run score:outputs <file or folder>
pnpm run benchmark:score <answers folder>
pnpm run benchmark:following <answers folder>
pnpm run benchmark:acting <logs folder>
pnpm run technology:check
pnpm run technology:test
pnpm run vendor:update
pnpm run vendor:check
pnpm run vendor:test
pnpm run vendor:watch
pnpm run vendor:bpmn-alarm
pnpm run brand:check
pnpm run brand:check:test
pnpm run forge-tokens:test
pnpm run plugin:smoke
pnpm run session:bridge:test
pnpm run check:roadmap-live-evidence:test
pnpm run check:public-downloads
pnpm run check:public-downloads:test
pnpm run count:public-skills
pnpm run count:public-skills:test
node scripts/test-delegation-controller.mjs
node --test scripts/check-release-gates.test.mjs
```

Phase 3's analyst study and manual assistive technology protocol is maintained
in `docs/experience-evaluation.md`. The development-only
`app/scripts/measure-experience.mjs` records repeated local production-preview
measurements to an explicit absolute output path. Keep raw reports and private
participant records in the owner's approved project artifact home. Automated
checks do not count as analyst sessions or screen reader observations.

The application build generates `app/public/skills/`,
`app/public/context/`, and `app/dist/public/`. The first two are generated
static inputs and the last is build output. Do not hand-edit them. When
canonical sources change, regenerate and review the generated diff, then
follow the repository's existing policy for whether generated files are
committed.

`pnpm run technology:check` inventories tracked manifests and locked packages,
then queries npm, Node, Python, and action release sources. It needs network
access and accepts `--output <markdown-path>`, `--json <json-path>`, and `--ci`.
Failed lookups fail the audit and remain explicit in its report. The audit uses
Node built-ins and Git without installing application dependencies. Offline
regression tests run with `pnpm run technology:test` and in CI. The weekly
workflow retains reports as artifacts. The daily coordinated updater proposes
exact stable dependency/runtime pins after the release-maturity window and full
CI; Dependabot proposes GitHub Actions updates. See `docs/vendor-maintenance.md`.
Runtime, fixture, CDN, and compatibility migrations follow the maintenance plan.
The hourly Mermaid release watcher reports fresh releases immediately and
  dispatches the coordinated updater after the same maturity window when a newer
  candidate is needed. The automation does not merge updates or publish new application versions.
The same hourly workflow runs `vendor:bpmn-alarm`, which opens one issue when Mermaid ships a BPMN or process diagram of its own.
The other commands may also require the installed dependency tree.

CI runs the offline Roadmap response-classification tests. Rate limits, server
errors, unresolved redirects, and network failures remain `UNVERIFIED` with
exit code 2; definitive HTTP 404/410 responses remain `UNAVAILABLE` with exit
code 1. A live probe is separate from these mocked regression tests.

Each fixed route and each skill page has its own HTML file in the build, so that direct links answer 200 and link previews work.
A new fixed route in `App.tsx` needs an entry in `app/scripts/page-previews.mjs`; a test compares the two.
The skill pages come from the skill registry.
Each Workbench example has a page under `/examples/` too, from `app/src/lib/example-info.ts`, with its own picture in `app/public/previews/`.
After changing an example, run `node scripts/draw-example-previews.mjs <id>` in `app/`. A test fails until then.
It can't see a change to the layout or the shapes, so draw all of them again after one.
The check after each deployment opens every one of them.

`check:public-downloads` opens every file the site, the install commands and npm offer
(PRD-06). Its list comes from the skill registry and the linked pages. A new file in
`app/public/` outside `skills/` and `context/` must be added to `OTHER_SITE_FILES` in the
script, or the build check in CI fails. Use `--only site,github` until a new version is on npm.

`skill:plugin` packs 18 of the skills as one plugin folder in `dist/bp-skill`, for the Claude and Copilot directories.
It is build output, so never commit it to main. `.claude-plugin/marketplace.json` and `skills/.claude-plugin/plugin.json` are the other way in: they let Claude Code and
Copilot CLI install the same skills straight from `skills/` on `main`. Don't edit them by hand. After adding a skill, run `node scripts/build-skill-plugin.mjs --marketplace`;
`skill:plugin:check` fails until then. The marketplace name, `bpmn-for-mermaid`, is part of every install, so don't change it. The package's name, version, README and left-out skills are in `scripts/skill-plugin/`.
Submitting it is the owner's step. See `docs/skill-catalog-listings.md`.

`check:plugin-install` installs those skills from `main` on GitHub with the newest Claude Code and Copilot CLI, and compares the lists.
It needs a network connection, so CI runs only its offline test. The real one runs after each deployment and once a week.

`check:standards-licensing` looks for signs that text from a paid standard was copied: long quotations,
lettered clauses and named APQC PCF elements. It can't see a paraphrase. See `docs/bp-skill-contributing.md`.

`scripts/session-bridge.mjs` uses Node 24+ and no dependencies to prepare one
Notion snapshot from a complete connector fetch result, or record a reported
external-agent execution against a session result. It never invokes providers
or agents. Require an explicit absolute artifact output and preserve existing
files. Use observed fetch time, not conversion time. The UI and saved-session
reader share `app/src/lib/session-bridge.ts` validation with this helper.

`public-downloads-check.yml` opens the site, GitHub and npm downloads every Monday. CI also runs `check:public-downloads --only npm`. It fails when an install command, package link
or CDN address on a public page needs a version that npm does not have, or when any document
outside `archive/` says such a version "is on npm". Only
`lib/bpmn-plugin/README.md` may name the next version early, because it ships inside the package.

`check:scope` looks for restricted names, abbreviations and colors in text files and
file names, except in `node_modules`, `dist`, `coverage` and `.local`. The terms are
stored as hashes in `scripts/restricted-terms.mjs`. If it fails, reword the line in
general terms. If the match is random text, such as a checksum, teach the script to
skip that format and add a test. If ordinary code happens to use the same letters, give the
identifier a longer name.

The optional delegation program is documented in `docs/delegation/README.md`.
Its controller and regression checks use Node built-ins. Runtime registries,
worker receipts, and logs stay under ignored `.local/`; the committed manifest
is a reusable template. CI checks its scheduler and receipt rejection gates.
Candidate task records do not authorize implementation or external publication.

The deployment workflow uses this sequence:

1. install with `pnpm install --frozen-lockfile`
2. generate application skill files
3. build with `BASE_PATH=/mermaid-diagram-bpmn/`
4. upload `app/dist/public` to GitHub Pages

## Change conventions

- Work in small, localized steps. Ask before a large refactor.
- Preserve unrelated user changes and never use destructive version-control
  commands.
- Do not add dependencies unless the user explicitly requests them.
- Use US English in new user-facing copy, documentation, comments, and
  identifiers. Do not use em dashes in new content.
- Use existing Forge theme tokens and utility classes for new UI. Never edit
  `app/src/styles/forge-tokens.css` by hand. It is a copy of the `@forge-tokens`
  block in OverKill Hill's `assets/css/theme.css`, brought in by
  `.github/workflows/sync-forge-tokens.yml`. Put tokens that only this app needs
  in `app/src/index.css`, and do not repeat a shared value there.
- Use PascalCase filenames for React components, camelCase filenames for React
  hooks, and kebab-case for other authored files unless a tool requires another
  name.
- Preserve the public title `BPMN for Mermaid` and the DSL keyword `process-map`.
- Do not claim full BPMN 2.0 compliance, executable semantics, or a production
  Mermaid plugin unless the repository evidence supports the claim.
- Do not add employer or unrelated corporate branding to this personal project.

When changing the parser or renderer, add or update focused tests and examples.
For a DSL change, update the parser tests, canonical examples, and
`app/docs/dsl-spec.md`. Check both the rendering contract and BPMN notation
against the standards files. Add each new element, arrow or marker to
`app/src/lib/__tests__/support/random-vocabulary.ts` too. `content-kept.test.ts`
sends 300 random diagrams through every converter and fails when one loses
something without a note. For a longer run, set `KEPT_SEEDS=5000`.

## Generated and canonical files

Canonical sources that may be edited intentionally:

- `skills/*/SKILL.md`
- `context/*.md`
- `app/src/data/skills-registry.ts`
- source files under `app/src/`

Generated or derived files that must not be hand-edited:

- `app/src/styles/forge-tokens.css`
- `app/public/skills/`
- `app/public/context/`
- `app/src/data/pns-transitions-auto.ts`
- `app/src/data/skill-deps-auto.ts`
- `skills/okhp3-visual-process-modeling/scripts/bpmn-exchange.mjs`
- `app/public/pns-template.yaml`
- `app/public/previews/` and `app/scripts/example-previews.json`
- `.claude-plugin/marketplace.json` and `skills/.claude-plugin/plugin.json`
- `app/public/bp-skill-readme.md`
- `app/public/skill-dependency-flow.md`
- `app/dist/`

People and agents who want to use the platform, not change it, should read
`docs/guide/` (start at `docs/guide/README.md`; agents at `docs/guide/agents.md`).
Every complete example in the guide is parsed by `guide-examples.test.ts`, so
update the guide when the syntax changes. The figures in `docs/guide/figures/`
are rendered from `docs/guide/examples/` through the built plugin.
The in-app guide at `/guide` reads the Workbench examples and
`docs/guide/agent-tasks.json`. Keep the tasks, `docs/guide/workbench.md`,
`docs/guide/agents.md` and `app/public/llms.txt` aligned with the intake
and transcript handoff contracts. Check the printed guide, mobile diagrams,
downloads and the first-visit browser tests after changing those paths.

This repository owns the 15 core BP-SKILL packages, the two reverse-direction
extensions, and `okhp3-process-version-comparison`. The comparison extension
uses the shared PNS helpers and lives outside the 15-skill application catalog.
Check ownership before editing supplemental packages. After changing
`okhp3-recurring-task-capture` here, copy it to Skillz, which owns it.
`docs/skill-ownership.md` lists which repository owns which skills and how to
compare the two with `pnpm run check:skill-mirror`. Add `--strict` to fail
on differences in any existing copy, including changes confined to `SKILL.md`.
Check missing packages separately against the intended distribution list.

### Agent skills, memory and prompts in `.agents/`

This guide wins over anything in `.agents/`.

Seven packages there are copies of the BP-SKILL packages in `skills/`: as-is
capture, decision models, elicitation, future state, gap analysis, intake and
publication handoff. Edit `skills/`, copy the package over, then run
`pnpm run check:agent-skill-copies`. CI runs it and fails when a copy differs.
`okhp3-recurring-task-capture` and `okhp3-skill-promotion` belong to Skillz, so
the check leaves them out.

After adding or changing a package there, refresh its catalog with
`python3 .agents/skills/okhp3-skill-cataloger/scripts/gen-skills-readme.py --skills-dir .agents/skills --mode project`.
Add `--check-current` to find out-of-date tables without writing. `--check` doesn't
notice an out-of-date version or description.

`bpmn-plugin-release` there is generated from `docs/release-process/pns.yaml`, so correct the record and write the skill again.
`docs/release-process/README.md` has the commands. Use the skill when a release of the npm package is due.

Text files are stored with LF line endings (`.gitattributes`). Do not commit
CRLF: it changes file hashes and makes mirrored skills look different when
their content is the same.

After intentional changes to `skills/` or `context/`, run the application
`skill:generate` command. Before proposing skill changes, run the root skill
validation and skill test commands and report any pre-existing failures.

## Security and operations

- `main` accepts a change only after the five CI checks pass. Never push to it directly.
  See `CONTRIBUTING.md`, "Merging into `main`", also for new screenshots.
- Never invent or commit credentials, tokens, or private configuration.
- `scripts/push-notion-diagram.mjs` requires a `NOTION_TOKEN` secret and a
  `NOTION_PAGE_ID` setting, and is a development-only integration. Stop and ask
  before using a missing secret. Never commit the page id or a Notion link.
- Keep `app/.replit-artifact/artifact.toml` because Replit requires it.
- Keep build output, dependency directories, test reports, and paste-buffer
  artifacts out of version control.
- The canonical deployment workflow is
  `.github/workflows/deploy-gh-pages.yml`. Do not rename it or describe it as
  `deploy.yml` without changing the workflow and its documentation together.

## Guidance maintenance

Update this file when the repository structure, commands, deployment model,
architecture boundaries, or validation gates change. Base changes on files or
checks in the repository. Label important statements as confirmed, inferred,
or unknown when evidence is incomplete. Keep `CLAUDE.md` and
`.github/copilot-instructions.md` as short pointers instead of creating
duplicate long guides.

Known documentation drift remains in some historical `app/docs/` files,
including references to the former `artifacts/` path and older workflow names.
Treat current source, manifests, workflow files, and this guide as the source
of truth until those documents are separately reconciled.

## Imported Claude Cowork project instructions
