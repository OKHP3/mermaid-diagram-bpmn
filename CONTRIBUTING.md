# Contributing to BPMN for Mermaid

## Quick Start

```bash
pnpm install
pnpm --filter @workspace/mermaid-diagram-bpmn run dev
```

Then open the preview at `/`.

## Run tests

```bash
pnpm --filter @workspace/mermaid-diagram-bpmn run test
pnpm --filter @workspace/mermaid-diagram-bpmn run typecheck
```

Both should pass before submitting a PR. Both CI (pull requests) and the
deploy workflow enforce these checks as a gate. Run them locally before
opening a PR to catch issues early.

## Merging into `main`

`main` takes changes only when these five CI checks have passed on the newest commit:

- Type-check, test, and brand / generated-data checks
- Real-browser E2E in Chromium, Firefox and WebKit (three checks)
- Visual regression

This is a GitHub rule on the repository, and it applies to the owner too. If you rename one of these jobs in
`.github/workflows/ci.yml`, change the rule at the same time. Otherwise GitHub waits for a check that never comes.

- **Your change is meant to look different.** Run the workflow **Update visual baselines** on your branch. It commits
  new screenshots there and starts CI again. Don't commit screenshots from your own computer, because its fonts differ.
- **No checks start.** This happens when a pull request first pointed at another branch, or when a workflow made the last
  commit. Run the workflow **CI** on your branch.

## Optional pre-commit public-claims check

Before committing changes to public-facing copy, contributors can opt in to
the same content check that CI runs manually:

```bash
pnpm run check:content
```

This checks the canonical source list in `scripts/validate-content.mjs` for
stale test-count and Mermaid/plugin-version citations, missing required sources,
and retired public claims. The check remains available as a manual command, and
the required CI gate remains unchanged.

Contributors who want the check to run automatically before every commit can
explicitly install the local Git hook:

```bash
pnpm run content:hook:install
```

Installation is opt-in and only affects this checkout; it is not run by
`pnpm install` and is never installed for other contributors. A failed check
blocks the commit and prints the same remediation guidance as CI. The installer
will not overwrite an existing pre-commit hook. If this checkout already has
one, combine the checks manually or remove that hook first.

To undo the opt-in hook:

```bash
pnpm run content:hook:remove
```

Removal only deletes the unchanged hook created by the installer. It leaves an
unrelated hook alone and refuses to delete a managed hook that has been
modified, so custom hook changes are not silently lost.

When changing the validator itself, also run its failure-mode tests:

```bash
pnpm run check:content:test
```

Fix any flagged claim before committing. The output includes the source file
and line plus the local remediation guidance used by CI.

## Where things live

```text
app/
├── src/lib/          parser, layout, router, scene, renderer, plugin
├── src/pages/        playground and documentation pages
├── examples/         canonical .mmd fixture files
├── docs/             application documentation
└── standards/        BPMN reference material and compliance notes
```

## Brand and identity rules

See `AGENTS.md`. Do not claim full BPMN 2.0 compliance. The DSL
keyword is `process-map`. The old one, `bpmn-beta`, is only read (DEC-039). The public title is
"BPMN for Mermaid", not "process-map tool" or any name with "beta" in the
product title.

## Forge brand profile

`brand-styles/profiles/okhp3-forge.yaml` is the canonical record of the Forge
design token values. It was extracted from two source files and must stay in
sync with them:

| Source file | What it declares |
|---|---|
| `app/src/styles/forge-tokens.css` | Raw palette hex values, base radius (`--radius`), header/footer surfaces, font families, Mermaid render tokens. Generated: it is copied from OverKill Hill's `theme.css` by `.github/workflows/sync-forge-tokens.yml`, so change shared values there |
| `app/src/index.css` | Only the tokens this app adds, such as `--diagram-grid-size`, and the rendered grid size (`.forge-grid` `background-size`) |

**When you change either source file, you must also:**

1. Update the matching token value(s) in `brand-styles/profiles/okhp3-forge.yaml`
   under `tokens.color.foundation`, `tokens.typography`, or `tokens.geometry`.
2. Bump `style.version` (patch → minor if a token role changes meaning; minor →
   major if a token is removed).
3. Update `style.updated_on` to today's date (`YYYY-MM-DD`).
4. Run both the drift check and its failure-mode tests locally to confirm
   nothing was missed and the guard itself still works:

```bash
pnpm brand:check        # exits 0 when CSS matches the profile
pnpm brand:check:test   # exits 0 when each drift detector fires correctly
```

`brand:check` compares live CSS values against the profile's declared values
and exits non-zero if any have drifted, listing each mismatch with the exact
profile field to fix.

`brand:check:test` injects known-bad fixtures and asserts that `brand:check`
exits 1 for each one.  A broken drift detector (e.g. wrong selector, stale
regex) will fail here before it reaches CI.

**Both steps run in CI and both must pass before a pull request can merge.**
There is no `continue-on-error` exemption for either step.  If either exits 1
on your branch, fix the drift or the detector before requesting review.

> **Grid size note:** `--forge-grid-size` (`28px`, in `app/src/styles/forge-tokens.css`) is consumed by the
> `.forge-grid` class via `background-size: var(--forge-grid-size) ...`.
> The profile tracks this token under `tokens.geometry.grid.size`.  If you
> change the variable value, update the profile and bump the version.

## Generated data files

Two data files are auto-generated from the skills directory and must be
committed alongside any change that adds, removes, or renames a skill:

| File | Generator script | Regen command |
|---|---|---|
| `app/src/data/pns-transitions-auto.ts` | `scripts/extract-pns-transitions.mjs` | `pnpm run regen:generated` |
| `app/src/data/skill-deps-auto.ts` | `scripts/extract-skill-deps.mjs` | `pnpm run regen:generated` |

Run both verification commands locally before opening a PR:

```bash
pnpm check:generated       # exits 0 when committed files match the source
pnpm check:generated:test  # exits 0 when each drift detector fires correctly
```

`check:generated` re-runs the generators in `--check` mode and diffs the
output against the committed files.  It exits non-zero if any file is stale,
listing the first differing line.

`check:generated:test` injects a known-stale line into a temp copy of each
file and asserts that `check:generated` exits 1.  A broken detector (e.g.
a regex that no longer matches) will fail here before it reaches CI.

**Both steps run in CI and both must pass before a pull request can merge.**
There is no `continue-on-error` exemption for either step.  If either exits 1
on your branch, run `pnpm run regen:generated` and commit the updated files.

## Skill frontmatter validation

Every BP-SKILL in `skills/` must have a `SKILL.md` with valid frontmatter
(name, description ≥ 50 chars, produces field, directory matching name).
The same rule applies to agent skills in `.agents/skills/`.

```bash
pnpm skill:validate       # exits 0 when all SKILL.md files are valid
pnpm skill:validate:test  # exits 0 when each failure mode fires correctly
```

`skill:validate` parses every `SKILL.md` and reports the first violation
with a fix hint.

`skill:validate:test` injects known-bad SKILL.md fixtures (short description,
missing field, name/directory mismatch) and asserts that `skill:validate`
exits 1 for each one.  A detector regression will fail here before CI.
It also breaks each rule of the intake, record, validation and packaging scripts
once, in `scripts/process-record-rules.test.mjs`. Add a case there for a new rule.

**Both steps run in CI and both must pass before a pull request can merge.**
There is no `continue-on-error` exemption for either step.  Fix any reported
frontmatter issue before requesting review.

## Current implementation status

| Category | Elements |
|---|---|
| **Implemented** | The language in [`app/docs/dsl-spec.md`](./app/docs/dsl-spec.md): events with triggers, task types, sub-processes, call activities, five gateway kinds, sequence, conditional, default and message flows, associations, data, notes, groups, pools and one-level lanes |
| **Plugin** | Mermaid 13 `DiagramPlugin`, tested with a real host. 0.4.1 is on npm; 0.1.1 used the earlier API |
| **Unstable** | The DSL syntax may change before 1.0 |
| **Not implemented** | Event sub-processes, transactions, ad-hoc sub-processes, nested lanes, vertical layout |
| **Out of scope (v1)** | BPMN XML in the plugin or the site (a skill converts files, DEC-037), executable semantics, `bpmn-js` runtime dependency, choreography, conversation |

The [coverage table](./app/docs/conformance.md) compares this with BPMN 2.0.2 Table 2.1. The public claim is always "a documented BPMN 2.0 descriptive subset".

## Dual-compliance requirement

Every drawn element must satisfy both standards equally. Neither takes priority:

- **Mermaid**: the plugin must work through `mermaid.registerPlugins()` and `mermaid.render()` on the pinned Mermaid version.
- **BPMN 2.0.2 notation**: shapes, markers, and flows must match the OMG specification or cite an explicit project decision.

See [`app/standards/bpmn-spec-reference.md`](./app/standards/bpmn-spec-reference.md) for the element-by-element map.

## What we accept

- Bug fixes in the parser, layout engine, renderer, or plugin adapter
- New BPMN element types that are in-scope or explicitly approved by decision log
- New `.mmd` corpus examples accompanied by corpus test updates
- Documentation improvements
- Accessibility improvements
- Mermaid plugin compatibility fixes
- BP-SKILL agent skill improvements with matching eval or documentation updates

## What we don't accept

- `bpmn-js` runtime dependency. The renderer is intentionally hand-written.
- BPMN XML in the plugin, the npm package or the site. The converter for the skills lives in `app/src/lib/exchange/` (DEC-037)
- Backend server, user accounts, or cloud storage
- New element types beyond the current set (DEC-026) without an `app/docs/decisions.md` entry
- Breaking DSL changes without a minor version bump and decision log entry

## Adding a new element type

1. Record the decision in `app/docs/decisions.md` and update `app/docs/dsl-spec.md`.
2. Add the model fields in `app/src/lib/bpmn-db.ts`.
3. Add the keyword and checks in `app/src/lib/bpmn-parser.ts` (and `bpmn-validate.ts` for BPMN rules).
4. Add sizes and placement in `app/src/lib/bpmn-layout.ts`.
5. Draw it once in `app/src/lib/bpmn-scene.ts`, with its classes in `PAINT`. The plugin and the playground both use the scene.
6. Add an example to `app/examples/`, list it in `app/src/lib/example-info.ts`, and import its text in
   `app/src/lib/bpmn-examples.ts`. Then draw its link preview: `node scripts/draw-example-previews.mjs <id>` in `app/`.
7. Add tests in `app/src/lib/__tests__/`.
8. Update `app/docs/conformance.md`, `app/src/data/capability-registry.ts` and the DSL Reference page.
9. Verify the notation against `app/standards/bpmn-spec-reference.md`.

## DSL changes

Any change to the DSL syntax requires an `app/docs/decisions.md` entry, updated
`app/docs/dsl-spec.md`, updated examples, and parser tests.

## Project surfaces

| Surface | URL |
|---|---|
| Public project page | https://overkillhill.com/projects/bpmn-for-mermaid/ |
| GitHub repository | https://github.com/OKHP3/mermaid-diagram-bpmn |
| Public root app | https://okhp3.github.io/mermaid-diagram-bpmn/ |
| Public playground deep link | https://okhp3.github.io/mermaid-diagram-bpmn/playground |
| Replit development surface | https://replit.com/t/overkill-hill/repls/BPMN-for-Mermaid |
| Strategy doc | docs/strategy.md |
| Version checklist | docs/version-checklist.md |

## License

MIT. All contributions are under the same license.

Built by [OverKill Hill P³](https://overkillhill.com).
