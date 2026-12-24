# Changelog

All notable changes to BPMN for Mermaid are documented here.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
Versioning: [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (pre-1.0)

---

## [Unreleased]

### Added
- `scripts/score-reference-models.mjs` counts how much of the 22 official BPMN reference models the syntax can write: 72.9% of the drawn elements today. `app/docs/conformance.md` has the figures, with every element of the OMG's Descriptive sub-class.
- User guide in `docs/guide/`: quick start, syntax with a drawing for each construct, plugin embedding, process capture, troubleshooting and a one-page agent reference. Every complete example is parsed by a test.
- `llms.txt` at the site root, an index of the guide for AI agents.
- `.gitattributes` and `.editorconfig`: text is stored with LF line endings on every platform.
- `docs/skill-ownership.md` and `pnpm run check:skill-mirror`, which compares the BP-SKILL packages with their mirror in `OKHP3/skillz`.
- `bpmn-layout.ts`: lane-aware layered layout. All lanes and pools share one set of columns. Sequence flows advance the column, and a message receiver sits at or after its sender.
- Orthogonal flow routing through channels between rows and columns, with separate tracks for flows that share a channel. A flow never passes through a node, and unrelated flows are kept off each other's lines.
- Separate connection points on a task edge that flows both enter and leave, so an arriving message never runs along a departing one.
- Wrapped labels in tasks, annotations, pool and lane headers, on flows, and beside events and gateways. Shapes, rows and columns grow to fit the text. No label is truncated.
- `bpmn-text.ts`: the Mermaid 13 text format (`format: 'ascii'`) draws the diagram in character cells with pools, lanes, typed tasks, gateways, arrowheads, dotted message flows and branch labels. Unicode by default, 7-bit ASCII on request, with East Asian wide characters kept in column.
- Layout invariant tests for the ten canonical examples, ten harder diagrams and 400 seeded random diagrams, plus a pinned text drawing.

### Fixed
- The parser refuses a line it cannot read and names it, with a hint where it can give one: `Line 3 is not a bpmn-beta statement: taks:user t1 "Approve payment". Did you mean "task"?` It used to skip the line, so the process was drawn without that step and looked complete.
- The parser refuses two elements, two pools or two lanes with one ID. The plugin refuses a flow to an ID that is not declared. Both used to lose a shape or an arrow without a word.
- The skill `okhp3-visual-process-modeling` teaches the syntax that the parser reads. Its examples used another syntax, and its own validator rejected them. A test now checks every example in the skill.
- The handoff prompt of the workbench showed agents an arrow (`->`) and a comment (`#`) that do not exist in the language.
- Code on the site shows the characters to type. The font joined `-->`, `==>` and `~~>` into single arrows.
- The syntax page lists `intermediate`, `subprocess`, `note` and `---`, which it did not mention or called deferred.
- Trace comments are `%% pns:act-001`. The old form, `# pns:act-001`, worked only because the parser skipped unknown lines. The reverse skill still reads it in older diagrams.
- No page claims a BPMN conformance class. The project is based on BPMN 2.0.2 and has 14 of the 24 elements in the Descriptive sub-class.
- Clause numbers in `app/standards/bpmn-spec-reference.md` match the specification.
- The skill validator `validate-bpmn-beta.mjs` now accepts `intermediate`, `subprocess`, `note`, the `---` association and one unlabeled default flow at an exclusive gateway. It rejected all of them while the parser accepted them.
- Two handoffs that cross between the same pair of rows no longer share a stretch of line. One of them now steps through the channel between the rows, so the two cross once.
- Return flows from two rows of one column no longer share a stub in the channel between those rows. Row channels now order their tracks the way column channels do.
- A gateway corner that receives a return no longer also sends a branch: the branch leaves through the side.
- Opposite flows between two shapes run as two parallel lines. A flow that travels down attaches right of center, one that travels up left of it. This applies to events and gateways as well as tasks.
- A flow label that wraps to several lines reserves its height above the row or channel it sits on. It no longer runs outside the drawing or over the row above.
- The text format prints a title only when the source sets one.

### Changed
- Events follow BPMN: a start event is one thin ring, an intermediate event a thin double ring, an end event one thick ring. The tinted inner disc of the start event and the second ring of the end event are gone.
- Text annotations draw the BPMN open bracket instead of a folded-corner note.
- Send tasks show a filled envelope and receive tasks an open one. Collapsed subprocesses show the boxed plus marker.
- Message flows start with an open circle and end with an open arrowhead. Default flows keep their slash.
- Pool and lane names read bottom to top in a narrow header. Pools share one width, and lanes fill their pool.
- Gateway labels sit above the diamond and move below when a flow leaves through the top.
- Default shape sizes: tasks 132 by 64, events 36, gateways 48.
- The workbench renderer and the Mermaid 13 plugin draw every flow as one path with its own arrowhead. The workbench no longer uses shared SVG marker ids.
- The host demo shows diagrams at their natural size and the process text in a fixed-width block.
- Refreshed the Linux visual baselines, including pages whose baselines predated the current navigation.

### Removed
- `truncateLabel`, `taskMarkerSvg`, `gatewayMarkerSvg` and the truncation constants from `bpmn-shapes.ts`.

---

## [0.1.0] — 2026-08-04

### Added
- `bpmn-plugin.ts` — `ExternalDiagramDefinition` entry point for `mermaid.registerExternalDiagrams()`; implements `draw`, `parser.yy`, scoped marker IDs, and live Mermaid theme variable binding
- `docs/mermaid-compatibility.md` — full contract compliance reference for both `mermaid-js/mermaid` and `mermaid-js/mermaid-live-editor`
- `AGENTS.md` — AI agent and contributor guidance (project identity, architecture constraints, module governance)
- `CHANGELOG.md` — this file; backfilled from development history
- `CONTRIBUTING.md` — contributor onboarding guide with brand profile, generated data, skill validation, and CI gate documentation
- `LICENSE` — MIT
- `docs/ROADMAP.md` — canonical versioned roadmap (migrated from retrospective)
- `docs/DEPLOYMENT.md`, `docs/RELEASE_CHECKLIST.md`, `docs/PRODUCT_BRIEF.md`, `docs/LEGAL.md` — supporting documentation
- `docs/technical-debt-register.md` — prioritized known-debt register (TD-001–TD-017)
- `docs/version-checklist.md` — authoritative version criteria and completion gate

### Changed
- `bpmn-detector.ts` — added optional `config?: MermaidConfig` second parameter to match `DiagramDetector` type signature
- `bpmn-db.ts` — added `setDiagramTitle`, `getDiagramTitle`, `setDiagramId`, `bindFunctions`, `getConfig` to satisfy Mermaid `DiagramDB` interface
- `bpmn-styles.ts` — added `MERMAID_FALLBACK_THEME` (concrete hex values for Mermaid SVG context); added `buildMermaidTheme()` mapping Mermaid themeVariables to `BpmnThemeOptions`
- `ci.yml` — added `check:generated:test`, `skill:validate:test` as required CI gates alongside `brand:check:test`
- `deploy-gh-pages.yml` — all CI quality gates (typecheck, unit tests, skill tests, generated data, skill validation, brand check) now run before the build step; a failing test can no longer reach the public GitHub Pages URL
- Both `package.json` files bumped from `0.0.0` to `0.1.0`

### Tests (373 total)
- Node-link guards for all 11 `OFFBOARDING_NODE_LINKS` routes (verify each maps to a real skill id)
- `aria-current="step"` on mobile lifecycle pill (desktop + mobile, active + inactive)
- External-link icon guards for Walkthrough and both example pages
- Purchase Approval and Employee Offboarding timeline end-marker rendering
- `getStyles` / `buildMermaidTheme` confirms Mermaid export path uses resolved hex values (not CSS custom properties)
- `.bpmn-text-muted` fill confirmed as `lineColor` (not `textColor`) with `opacity: 0.7`
- Brand check drift tests: `--forge-grid-size` CSS variable, `.forge-grid background-size` in index.css (12 drift tests total)
- PNS section number pure-data pairing guard (13 sections, 5 spot-checks)

---

## [0.0.3] — 2026-05-06

### Added
- Pools and lanes (experimental) — pool/lane block syntax, stack-based parser context, pool/lane-aware layout mode
- Message flows (`~~>`) with top-level constraint enforcement
- Corpus tests for all 5 canonical examples (18 tests, 58 total)
- Pan/zoom on playground preview — scroll-wheel zoom (15%–800%), drag-to-pan, control toolbar, reset
- 5 canonical `.mmd` example files covering all v1 element categories
- `bpmn-examples.ts` with `?raw` imports and `experimental` flag
- `docs/decisions.md` — DEC-001 through DEC-020 decision log
- `docs/dsl-spec.md` — standalone DSL specification
- Status ribbon ("The Forge — Contributor Prototype") on Home page
- Support matrix (Implemented / Experimental / Planned / Out-of-scope) on Home page

### Fixed
- 9 CVEs patched via `pnpm-workspace.yaml` version overrides (`lodash`, `picomatch`, `path-to-regexp`, `postcss`)
- Open Graph image updated for social preview

---

## [0.0.2] — 2026-05-05

### Added
- `bpmn-layout.ts` — heuristic topological left-to-right auto-layout engine
- `bpmn-renderer.tsx` — hand-written SVG React component with BPMN notation; `.bpmn-*` CSS class names
- `bpmn-styles.ts` — `getStyles(BpmnThemeOptions)` injected into SVG `<defs>`; `LIGHT_THEME` for playground
- `bpmn-db.ts` — typed `BpmnDb` class with `BpmnNode`, `BpmnFlow`, `BpmnPool`, `BpmnLane` interfaces
- `bpmn-parser.ts` — stack-based line parser; 4 flow types; 11 node types
- Live two-panel Playground with example selector
- DSL Reference page — full syntax tables
- Architecture page — module workstream map
- Roadmap page — in-scope/deferred split + 7-step contribution path
- About page — decision log summary, risk register, how to contribute
- Unit tests for detector, db, and parser (40 tests)
- GitHub Actions CI/CD → GitHub Pages deployment

---

## [0.0.1] — 2026-04-25

### Added
- Project scaffold — React 19 + Vite 7 + Tailwind CSS v4 + wouter + Vitest 3.x
- `bpmn-detector.ts` — `detect(text): boolean`; `DETECTOR_KEY = 'BPMNDiagram'`
- Home page — project thesis, design principles, related Mermaid issues (#7699)
- `replit.md` — project overview and user preferences
- `docs/README.md` — internal documentation index
- Monorepo structure with `pnpm-workspace.yaml`
