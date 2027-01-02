# BPMN for Mermaid — mermaid-diagram-bpmn

A contributor-facing prototype and documentation workspace for a Mermaid-native `process-map` diagram type. GitHub `OKHP3/mermaid-diagram-bpmn` is canonical; Replit is the development and preview environment. See `AGENTS.md` for the authoritative guide.

## Related work

- Andreas Emrich (DFKI) filed [mermaid-js/mermaid#7699](https://github.com/mermaid-js/mermaid/issues/7699) on 2026-05-02 with a metadata-heavy DSL proposal. Our `process-map` syntax is a deliberately readable alternative. [#9252](https://github.com/mermaid-js/mermaid/issues/9252) proposes a first-party package with our old keyword, `bpmn-beta`, and is open. See `docs/strategy.md`.

## Run & Operate

Use `bash scripts/replit-pnpm.sh` in place of `pnpm` below. The launcher reads
the exact package manager from the root manifest and uses npm's cache. The
first run requires registry access. Older Corepack versions look for a
JavaScript entry point that native pnpm 12 no longer ships. Check the version
with `bash scripts/replit-pnpm.sh --version`. For an unattended installation,
run `CI=true bash scripts/replit-pnpm.sh install --frozen-lockfile`.

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/mermaid-diagram-bpmn run test` — run vitest unit + corpus tests
- Frontend workflow: `app: web` (preview at `/`)

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: exact root manifest pin
- **Frontend**: React + Vite + Tailwind CSS, with exact active catalog pins
- **Routing**: wouter
- **Test runner**: exact application Vitest pin (unit + corpus tests)
- **API/DB**: none; the application is static and browser-only

Current versions and supported-runtime exceptions are recorded in
`docs/technology-versions.md` and `docs/vendor-maintenance.md`.

## Where things live

- `app/src/lib/` — all library modules
  - `bpmn-detector.ts` — `detect(text): boolean`, `DETECTOR_KEY = 'process-map'`
  - `bpmn-db.ts`: `BpmnDb` with typed nodes, flows, pools, lanes, groups
  - `bpmn-parser.ts`: `parseSource(source)` returns the model and every issue; `parse(source)` returns the model
  - `bpmn-validate.ts`: warnings about BPMN rules
  - `bpmn-layout.ts`, `bpmn-router.ts`, `bpmn-text.ts`: columns, routed connectors, wrapped labels
  - `bpmn-scene.ts`: drawing primitives and the `PAINT` class table
  - `bpmn-ascii.ts`: the drawing in character cells, for Mermaid's text format and the playground's Text button
  - `bpmn-plugin.ts`: Mermaid 13 `DiagramPlugin`
  - `bpmn-language.ts`: editor support; `bpmn-analyze.ts`: diagnosis it shares with the plugin
  - `bpmn-diagnose.ts`: every error and warning with its line, for the playground and the intake page
  - `bpmn-renderer.tsx`: `<BpmnRenderer source={…} />`, draws the scene
  - `bpmn-styles.ts`: playground stylesheet built from `PAINT`
  - `example-info.ts`: names and descriptions of the examples
  - `bpmn-examples.ts` — `BPMN_EXAMPLES[]` with `?raw` imports from `examples/`
  - `__tests__/`: unit, corpus, layout, renderer and Mermaid host tests
- `app/examples/` — canonical `.mmd` fixture files
- `app/src/pages/` — Home, Playground, Architecture, DslReference, Roadmap, About
- `app/` is the web application package (`@workspace/mermaid-diagram-bpmn`); was previously `artifacts/mermaid-diagram-bpmn/`

## Architecture decisions

- **No bpmn-js dependency**: Drawing is hand-written SVG. Avoids coupling to a heavyweight library with different design goals.
- **process-map is the first word of a diagram** (DEC-039). `bpmn-beta`, the word until 0.3.0, is read with a warning. The project title is "BPMN for Mermaid" throughout.
- **Plugin-first path**: A Mermaid 13 `DiagramPlugin`, registered with `registerPlugins()`. Upstream is not decided.
- **Client-side only**: No backend routes for diagram rendering. Parser, layout, and renderer all run in the browser.
- **Descriptive subset**: Explicitly not full BPMN 2.0. The element set and what is missing are in `app/docs/conformance.md`.
- **BpmnDb as canonical store**: Parser populates a `BpmnDb`. Layout and scene read from it.
- **bpmn-* CSS class names**: All SVG shapes carry `.bpmn-event`, `.bpmn-task`, etc. class names. In the playground, colors come from `getStyles()`. In Mermaid, they come from the host theme.

## Product

- **Home**: Project thesis, strategic positioning, DSL preview, related GitHub issues
- **Playground**: Live two-panel `process-map` editor with real SVG rendering; examples from `app/examples/`
- **DSL Reference**: Syntax tables for elements, triggers, flows, pools and lanes, options and errors
- **Architecture**: Module workstream map with current file structure
- **Roadmap**: Current scope, what is missing, and the contribution path
- **About**: Key decisions, risk register, how to contribute

## User preferences

- Repo/package slug: `mermaid-diagram-bpmn` (matches future GitHub repo name)
- Public title: "BPMN for Mermaid"
- DSL header keyword: `process-map`
- No overclaiming BPMN 2.0 compliance
- Start with minimal vertical slice before expanding scope

## Gotchas

- A closing `}` must match an open `pool`, `lane`, `subprocess` or `group` block; blocks may also be written by indentation (DEC-027)
- Message flows (`~~>`) stand at the top level, outside every block with braces
- The `@theme inline` block in `index.css` requires all referenced CSS vars to be defined in `:root`/`.dark`
- Google Fonts import must be the first line in `index.css` before any other `@import`
- `**/*.test.ts` is excluded from the main tsconfig; tests run via `vitest.config.ts` independently
- `lib/api-client-react` was removed from `mermaid-diagram-bpmn`'s deps — do not re-add unless the frontend needs a real API

## Pointers

- Mermaid plugin guide: https://mermaid.ai/open-source/community/plugin-makers-guide.html
- Mermaid BPMN issue #7699: https://github.com/mermaid-js/mermaid/issues/7699
- OMG BPMN 2.0 spec: https://www.omg.org/spec/BPMN/
- Strategy and positioning: docs/strategy.md
