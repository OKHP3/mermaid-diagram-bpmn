# Release Checklist — BPMN for Mermaid

Use this checklist before tagging and deploying any release.

---

## Pre-release: identity and brand

- [ ] Canonical disclaimer present in README and major docs
- [ ] No full BPMN 2.0 compliance claimed anywhere in UI or docs
- [ ] DSL keyword `process-map` used consistently, not `bpmn-beta` or `bpmn`
- [ ] Public title is "BPMN for Mermaid" — not "process-map tool" in any user-facing copy
- [ ] The Home page status ribbon reflects the prototype status, and the plugin guidance matches the npm release and its Mermaid compatibility

---

## Pre-release: Mermaid compatibility

- [ ] `MERMAID_VERSION_TARGET` in `bpmn-plugin.ts` is the Mermaid version that was tested, and `peerDependencies`
  in `lib/bpmn-plugin/package.json` allows it
- [ ] `docs/mermaid-compatibility.md` updated if Mermaid's `DiagramPlugin` contract changed
- [ ] `node scripts/run-plugin-smoke.mjs` passes: the packed package, installed next to that Mermaid version

---

## Pre-release: tests and typecheck

- [ ] `pnpm --filter @workspace/mermaid-diagram-bpmn run check:browser` — confirm Chromium can launch before local E2E work; if native libraries are missing, check `.replit` `[nix]` and run `playwright install --with-deps chromium`
- [ ] Run `pnpm --filter @workspace/mermaid-diagram-bpmn run test` and confirm all tests pass (2271 as of 2027-01-02).
- [ ] `pnpm --filter @workspace/mermaid-diagram-bpmn run typecheck` — zero errors
- [ ] No `console.log` in any lib module (test files excepted)

---

## Pre-release: DSL coverage

- [ ] Every element type in the support matrix has at least one corpus example
- [ ] Every new element type added since last release has unit tests
- [ ] DSL Reference page (`DslReference.tsx`) matches `docs/dsl-spec.md`
- [ ] Support matrix on Home page is accurate (implemented / experimental / planned)

---

## Pre-release: documentation

- [ ] `CHANGELOG.md` updated with all changes since last release
- [ ] `docs/roadmap.md` shows completed items as ✅ Shipped with date
- [ ] `docs/decisions.md` — any new decisions recorded
- [ ] `docs/technical-debt-register.md` — resolved items marked with ~~strikethrough~~ and date
- [ ] `docs/dsl-spec.md` is current

---

## Pre-release: Roadmap evidence review

Run `pnpm run check:roadmap-evidence` to confirm that
`app/src/pages/Roadmap.tsx` still links all six evidence sources:

- [ ] Mermaid issues [#7699](https://github.com/mermaid-js/mermaid/issues/7699),
  [#2623](https://github.com/mermaid-js/mermaid/issues/2623), and
  [#660](https://github.com/mermaid-js/mermaid/issues/660)
- [ ] Live plugin demo route: `/mermaid-host-demo`
- [ ] Published npm package:
  `https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn`
- [ ] DSL Reference route: `/dsl`
- [ ] Maintainer reviewed that each source still supports the nearby evidence claim;
  this review is separate from contribution-readiness status decisions
- [ ] `pnpm run check:roadmap-live-evidence` — all four external sources report
  reachable; an `UNVERIFIED` result is not a pass and needs a retry or manual review
- [ ] `pnpm --filter @workspace/mermaid-diagram-bpmn run test:e2e:roadmap-evidence`
  — browser confirms both internal evidence routes load

---

## Pre-release: public downloads

- [ ] `pnpm run check:public-downloads --only site,github,npm`: every file and package version that the site and
  the install commands name can be downloaded, with the right kind of content. `UNVERIFIED` is not a pass: run it again

The new version itself is not on npm yet, so it belongs to step 6 below. Name it on the site and in the guides only
after that: CI fails when an install command, package link, CDN address or "0.X.Y is on npm" names a version npm does not have. `lib/bpmn-plugin/README.md` is the exception,
because it ships inside the package.

---

## Pre-release: dependencies

- [ ] `package.json` declares only packages actually imported in `src/` (TD-001)
- [ ] No known critical/high CVEs in direct or transitive deps
- [ ] `pnpm-workspace.yaml` overrides are current and documented
- [ ] `pnpm run check:release-gates` — safety, license, SVG, accessibility, browser-scope, and reproducibility report is not `NO-GO`

---

## Pre-release: playground functionality

### Test A — Simple flow
- [ ] Paste a simple `process-map` diagram with start, tasks, gateway, end
- [ ] SVG renders correctly with proper BPMN notation
- [ ] Pan and zoom work

### Test B — Pools and lanes
- [ ] Load the pools/lanes example from the example selector
- [ ] Pool headers and lane labels render

### Test C — Error handling
- [ ] Type invalid syntax into playground
- [ ] Error message displays (not a blank canvas) — *(TD-004 resolved 2026-08-05; hardened 2026-08-07: parse-error badge (`data-testid="text-parse-error"`) and detail bar (`data-testid="text-parse-error-detail"`; announced through `problem-live-region`) render on invalid syntax; line number is carried from `ParseError.line` and surfaced in the message string and via `data-parse-error-line` attribute)*

### Test D: all examples
- [ ] Load each example from the selector
- [ ] All render without an error or a warning

---

## Release steps

The same steps by role, as a skill that an agent can follow with you: [`docs/release-process`](../../docs/release-process/README.md).
Where the two differ, this checklist decides.

1. Give the version in `CHANGELOG.md` its date. The version number itself is in `lib/bpmn-plugin/package.json`.
2. Run the checklist above.
3. Merge to `main`, once the checks of the pull request have passed and its review comments are answered. GitHub Actions
   then deploys the site to GitHub Pages.
4. Start "Publish to npm" by hand with "Dry run" on. It runs all checks and publishes nothing. Merge nothing that
   changes the package until the release is out. When that happens anyway, start the dry run again: the package that goes out has
   to be the one that was tested. A merge with only documents or site pages needs no new dry run.
   [The release skill](../../.agents/skills/bpmn-plugin-release/SKILL.md) has a command that tells the two apart.
   Its log has to name the new version. "There are no new packages that should be published" means that npm already has
   the number in `lib/bpmn-plugin/package.json`, and the run stays green all the same.
5. Create a GitHub Release with the tag `v0.X.Y` on `main` and the changelog entry as its text. Publishing the
   release starts the same workflow, and it publishes the package.
6. Run `npm view @okhp3/mermaid-diagram-bpmn version`, then install the package in an empty folder and draw an example.
   The "Open the published package" job of the publish workflow must be green. By hand: `pnpm run check:public-downloads --only release`.
7. Tell people on an older version what to do:
   `npm deprecate "@okhp3/mermaid-diagram-bpmn@<0.2.0" "For Mermaid 12.4.1 and earlier only. With Mermaid 13, use 0.2.0 or later."`
   A version with a bad fault gets a warning too, while the next one is prepared.
8. Correct the pages that name the version on npm: search the repository for the old version number, not only
   for "on npm". Dated records and lines such as "since 0.4.0" stay.

### Once: let this workflow publish

The workflow has no npm token. npm trusts the workflow itself, which it calls
[trusted publishing](https://docs.npmjs.com/trusted-publishers). Tokens are no alternative any more: those that can
publish live for at most 90 days, and npm plans to stop
[publishing with them](https://docs.npmjs.com/about-access-tokens) in January 2027.

On npmjs.com, open the package, then its settings, then "Trusted Publisher". Choose GitHub Actions and enter these
values. npm compares them letter by letter.

| Field | Value |
|---|---|
| Organization or user | `OKHP3` |
| Repository | `mermaid-diagram-bpmn` |
| Workflow filename | `publish-npm.yml` |
| Environment name | (empty) |
| Allowed actions | tick `npm publish`, which is off by default |

After the first release that worked this way, delete the repository secret `NPM_TOKEN`.

### When the release is out and npm doesn't have it

A dry run can't show that npm will refuse the package. That happened with 0.2.0: the release was public, npm answered 404,
and the same run went through once the settings above were in place.

| What the workflow run shows | What to do |
|---|---|
| "Not found", or an error about sign-in or permission, in the publish step | npm took nothing, so the version number is still free. Compare the Trusted Publisher settings with the table above, then run the failed job again, once |
| The same error again | Stop and write down the exact message. Don't use a token instead |
| A timeout or a server error in the publish step | npm may have taken it. Wait five minutes and run `npm view @okhp3/mermaid-diagram-bpmn version`. Run the failed job again only if the new version isn't there |
| The publish step is green, but its log says "There are no new packages that should be published" | npm already has the version in `lib/bpmn-plugin/package.json`. If that is an old number, nothing went out, and the maintainer decides what comes next |
| "Open the published package" fails, and the publish step passed | npm has the version. Don't publish again. Run `pnpm run check:public-downloads --only release` a few minutes later |
| npm says that the version already exists | Don't publish again. Wait five minutes and run `npm view @okhp3/mermaid-diagram-bpmn version`. If it shows the new version, go on with step 6. If not, stop and write down the message |
| Anything earlier fails, such as a test or the install | Network trouble: run it again. A fault in the code: correct it and publish it under the next number, because the tag is already public and keeps the fault |
