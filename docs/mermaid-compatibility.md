# Mermaid compatibility

## Current vendor pins

Current adapter target: `mermaid@13.0.0`.
Current CDN target: `mermaid@13.0.0` with the local `bpmn-plugin.mjs` and `bpmn-folding.mjs` assets.

## Mermaid 13 migration, December 22, 2026

| Distribution | Host | What to use |
| --- | --- | --- |
| npm 0.4.1 | 13.0.0 | `npm install mermaid@13 @okhp3/mermaid-diagram-bpmn`, or the [browser example](../app/public/browser-cdn-example.html) with its neighboring generated module. |
| npm 0.1.1 | 12.4.1 | Pin the legacy pair. The published peer range predates the API change and permits an incompatible major. |

The [v13 migration guide](https://mermaid.ai/open-source/config/migration.html) replaces the v12 parser and renderer contract. The [failed update](https://github.com/OKHP3/mermaid-diagram-bpmn/actions/runs/51116539067/job/157850625765) identified the missing plugin parse function. Updating a version constant alone leaves the old loader unusable.

The adapter implements the [diagram plugin interface](https://mermaid.ai/open-source/community/plugin-makers-guide.html). Each parse returns a serializable model, source ranges and diagnostics. Layout and drawing are the workbench's own engine. A render receives its own theme and writes escaped text and geometry through Mermaid's SVG writer.

### What the package offers a Mermaid 13 host

| Way in | How | Checked by |
| --- | --- | --- |
| Main entry | `registerPlugins([bpmnPlugin])` | `bpmn-plugin-integration.test.ts`, packed consumer |
| Lazy entry | `registerPlugins([bpmnLazy])` from `/lazy` | Packed consumer |
| Folding in the page (since 0.3.0) | `registerPlugins([bpmnPlugin, bpmnFolding])` from `/folding` | `bpmn-folding.test.ts`, `folding.spec.ts` in three browsers, packed consumer |
| Numbered steps (since 0.3.0) | `bpmnSteps(source)` from `/steps`. Needs no registration | `bpmn-steps.test.ts`, `read-as-steps.spec.ts` in three browsers, packed consumer |
| Script tag | `dist/browser.js` queues itself on `globalThis.mermaidPlugins` | Packed consumer |
| Command line | `mermaid render --plugin @okhp3/mermaid-diagram-bpmn` | Packed consumer |
| Discovery | The `mermaid` key in `package.json`, read by `@mermaid-js/plugin-autoload` | Packed consumer reads the manifest the same way. The real `autoload` 13.0.0 was run by hand on 2026-12-23. |
| CommonJS | `require('@okhp3/mermaid-diagram-bpmn').bpmnPlugin` | Packed consumer |
| Editors | The `language` key in the same manifest, read by `@mermaid-js/language-server` when a client allows plugins | `bpmn-language.test.ts`, packed consumer loads the facet. The real server 13.0.0 was run over its protocol by hand on 2026-12-23. |

### VS Code, December 31, 2026

Run by hand in VS Code 1.151.0 (code-server 4.151.0, Node 24), with `@mermaid-js/language-server` 13.0.0 and this package,
packed from source, in the `devDependencies` of the open folder:

- `taks t9 "Typo"` was underlined, and the Problems panel said: `"taks" is not a process-map keyword. Did you mean task?`
- Hovering over the id `review` said "User task: Review request" and the line where it is declared.
- Completion after `review --> ` offered the ids of the diagram.

Neither Mermaid's server nor this package comes as a VS Code extension. Use a small one of your own, with the
`vscode-languageclient` example in the README of the [language server](https://www.npmjs.com/package/@mermaid-js/language-server) and `initializationOptions: { mermaid: { plugins: true } }`.
Its `package.json` also has to declare the language `mermaid` for `.mmd` files.

The peer range is `^13.0.0`: the oldest tested version up to the next major. `scripts/sync-mermaid-target.mjs` keeps it while the tested version is inside it.

### What is tested against the contract

- Every canonical example renders through both registration APIs, twice with the same bytes, and without a warning.
- Every model survives `structuredClone`, so a host can lay out and draw in a worker.
- Hostile text stays text in titles, names, labels and descriptions.
- `theme: 'auto'` writes both palettes, scoped to the diagram. Options and titles are read from front matter.
- A diagram with several mistakes reports each at its own position, and an editor reports the same ones.

Stock Markdown hosts such as GitHub need Mermaid to load an external plugin, which they do not do. There is no claim of upstream inclusion, executable semantics or complete BPMN coverage. The host demo uses `mermaid/slim` with default strict security. Run the production build before previewing the CDN example.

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
