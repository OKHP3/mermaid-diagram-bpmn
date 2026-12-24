# Mermaid compatibility

## Current vendor pins

Current adapter target: `mermaid@13.0.0`.
Current CDN target: `mermaid@13.0.0` with the local `bpmn-plugin.mjs` asset.

## Mermaid 13 migration, December 22, 2026

| Distribution | Host | What to use |
| --- | --- | --- |
| 0.2.0 source candidate | 13.0.0 | Build and pack the checkout, or use the [browser example](../app/public/browser-cdn-example.html) with its neighboring generated module. |
| Published npm 0.1.1 | 12.4.1 | Pin the legacy pair. The published peer range predates the API change and permits an incompatible major. |

The [v13 migration guide](https://mermaid.ai/open-source/config/migration.html) replaces the v12 parser and renderer contract. The [failed update](https://github.com/OKHP3/mermaid-diagram-bpmn/actions/runs/51116539067/job/157850625765) identified the missing plugin parse function. Updating a version constant alone leaves the old loader unusable.

The new adapter implements the [diagram plugin interface](https://mermaid.ai/open-source/community/plugin-makers-guide.html). Each parse returns a serializable model, source ranges and diagnostics. Layout reuses the workbench engine. A render receives its own theme and writes escaped text and geometry through Mermaid's SVG writer. Directional polygons and paths replace marker references. Pool headers read horizontally. The text format lists participants, steps and connectors for review. It does not replace the editable DSL.

- The real host suite registers through both public APIs, renders all ten canonical examples, and checks that every label is drawn in full, accessibility metadata, themed output, the drawn process text and recovery after an error.
- The packed consumer runs under Node without browser globals or a DOM shim. Its 23 checks cover ESM, the CommonJS plugin export, the exact host, SVG output, escaped and wrapped labels and the drawn process text.
- The host demo uses `mermaid/slim` with default strict security. The CDN sample uses the full pinned browser ESM distribution and a same-origin plugin from the same checkout. Run the production build before previewing it.
- The source build and browser example do not publish new bytes to npm. Stock Markdown hosts need explicit plugin support. There is no claim of upstream inclusion, executable semantics or complete BPMN coverage.

Local Windows verification used Node 26.15.1 and pnpm 12.30.1. All 87 focused Playwright cases passed across Chromium, Firefox and WebKit under the Pages subpath. This evidence covers the host demo, installation path, first visits and CDN success and failure. Linux CI, user studies and manual assistive-technology observations have separate evidence requirements.

## Earlier evidence

The [November 3 CI run](https://github.com/OKHP3/mermaid-diagram-bpmn/actions/runs/41567449202) and the sections below describe earlier versions. Their counts, build targets, DOM workarounds and security settings apply to those runs only.

## November 3, 2026 migration evidence

Replit Free tested Mermaid 12.2.0 with the existing `bpmn-beta` external diagram
registration. The integration suite, production build, packed-plugin smoke,
CDN asset check, and Chromium tests passed. Firefox and WebKit executables were
absent there; GitHub CI supplies the complete three-browser and visual checks.
The earlier records below remain evidence for their original versions only.
See the PR and CI results for the final reviewed source revision.

## Historical compatibility record

## September 20, 2026 compatibility refresh

The application and current source adapter target Mermaid 11.17.2. The exact
pin is in `app/package.json`; `MERMAID_VERSION_TARGET` in
`app/src/lib/bpmn-plugin.ts` must match it. The packed consumer fixture uses
the same Mermaid version. No Mermaid 12 compatibility claim is made.

The application suite passes 868 tests locally, including the real
`registerExternalDiagrams()` and `mermaid.render()` integration checks. Those
checks exercise flat and pool/lane corpus examples, live theme binding and
invalid-input diagnostics. The complete suite remains required in CI.

The source integration tests use happy-dom and `securityLevel: "loose"` because
its SVG parsing differs from a browser. This setting is limited to that test
harness. The real-browser host demo and standalone CDN example retain strict
security. CI tests Chromium, Firefox and WebKit and compares Linux visual
baselines. Their run results are the evidence for browser compatibility.

The standalone CDN example pins Mermaid 11.17.2 together with the already
published `@okhp3/mermaid-diagram-bpmn@0.1.1`. Updating the application and test
fixture does not publish new plugin bytes to npm. The CDN checker verifies
both exact URLs; Chromium E2E exercises the published pair in strict mode.

The packed smoke fixture tests the current source package separately. Its
results must not be presented as evidence that npm received a new release.

## Evidence locations

- `app/src/lib/__tests__/bpmn-plugin-integration.test.ts`: real Mermaid source integration.
- `fixtures/plugin-smoke/smoke.mjs`: clean installed package boundary.
- `app/e2e/host-demo.spec.ts`: real-browser host and standalone CDN rendering.
- `app/public/browser-cdn-example.html`: exact published CDN pair.
- `.github/workflows/ci.yml`: full tests, package smoke, three-browser E2E and visuals.
- `.github/workflows/deploy-gh-pages.yml`: validated Pages build and Chromium checks.

Historical August evidence used Mermaid 11.4.1. It is not evidence for this
new target. See current CI runs and the release manifest for the reviewed
source revision and retained limitations.
