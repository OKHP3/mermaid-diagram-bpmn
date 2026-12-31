# Follow-up to the August 6 evaluation

Status on December 31, 2026 of every finding in the [vision audit and PRD](2026-08-06-vision-audit-and-prd.md) and the
[public page audit](2026-08-06-public-page-audit.md), and of the five items a second look on September 20 left open.
Checked against `main` at `ff02eeb` and the live project page.

## Short version

- All five items left open on September 20 are closed, except the part of accessibility that needs a person with a screen reader.
- The top nine steps of the August roadmap are done, with one exception: there is still no usage number.
- The live site contradicted its own privacy page. [Pull request 234](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/234), merged on December 31, fixes that.

## The five items open on September 20

| Item | Now | Evidence |
|---|---|---|
| Project page on overkillhill.com: dead ZIP link, plugin called "not yet implemented" | Fixed before this check | The page installs by `git clone`, names version 0.4.0 on npm and lists the plugin as shipped |
| Evaluation manifests with a wrong `validator_module` path | Fixed before this check | All four paths exist; `pnpm run eval:run` passes 14 of 14 fixtures |
| Chromium browser tests blocked at 49 of 57 | Fixed before this check | [CI on `main`](https://github.com/OKHP3/mermaid-diagram-bpmn/actions/runs/52904513034) passes in Chromium, Firefox and WebKit |
| WCAG 2.2 AA unproven for contrast, touch and keyboard | Fixed what could be measured | See below. Screen reader and real touch devices are still untested |
| Public copy says 15 skills, the repository has more | Settled | 15 is the pipeline. Five supplemental packages sit outside it, 20 in all. The README and the project page say so, and `/skills` now does too |

## Accessibility: what was measured and changed

The older gate runs the axe rules, which cannot tell whether a person can see the focus. Tabbing through the site in
Chromium, in both themes, found these faults. All are fixed, and `app/e2e/keyboard-focus.spec.ts` keeps them fixed.

| WCAG 2.2 | Found | Now |
|---|---|---|
| 2.4.7 Focus visible | The source editor showed no focus mark. Several skill controls used a half-transparent ring | One outline for the whole site |
| 1.4.11 Non-text contrast | Links and buttons relied on the browser's default mark, whose reported color has 1.02:1 to 1.54:1 on dark surfaces | At least 3:1 on every surface tested |
| 1.4.11 Non-text contrast | Field borders had 1.3:1 | At least 5.4:1 |
| 1.4.12 Text spacing | Long template file names on `/skills` were cut off | They wrap |

These passed before and still do: every control is reachable with Tab, nothing traps or covers the focus, and Escape closes
the header menus and returns the focus. Pages reflow at 320 px, and the test now checks that width instead of 360 px.
Across the 16 examples and both themes, 482 of 486 diagram labels could be measured. All 482 have at least 4.5:1.

Not proven: use with a screen reader, real touch devices, browser zoom, and keyboard behavior outside Chromium. The
[manual session](../experience-evaluation.md#manual-accessibility-session) covers these. Until it is done, the claim stays
"provisional" and is not a claim of WCAG conformance.

## The August roadmap

| # | Step | Status | Evidence |
|---:|---|---|---|
| 1 | Publish the plugin to npm | Done | npm lists 0.1.0 to 0.4.0 |
| 2 | Compare against sourced syntax only | Done | `/comparison` quotes a dated comment on Mermaid issue 7699; `check:comparison-evidence` and `check:dfki-7699` guard it |
| 3 | Show two products on Home, two-level menu | Done | `Home.tsx`, `Layout.tsx` |
| 4 | One status document, PRD-03 archived | Done | `docs/version-checklist.md`; PRD-03 carries an archive note |
| 5 | Report faulty models instead of drawing them silently | Done | `bpmn-validate.ts` and `bpmn-lint.ts`, for example `ORPHAN_NODE`, `UNBALANCED_GATEWAY`, `CROSS_POOL_SEQUENCE_FLOW`, `NO_START_EVENT` |
| 6 | Browser tests with strict security | Done | `host-demo.spec.ts` in three browsers |
| 7 | Labels on every shape, automated accessibility tests | Done | TD-011 and TD-017 are closed |
| 8 | One number that shows whether anyone uses it | Open | DEC-022 keeps the counter in the code switched off |
| 9 | A third worked example with message flows and lanes | Done | `/walkthrough/vendor-onboarding` |
| 10 | Langium grammar and a pull request to Mermaid | Replaced | DEC-025 keeps the parser and follows the maintainers' direction |

## The public page audit

| Fix asked for | Status |
|---|---|
| Dead ZIP command | Done earlier |
| Plugin shown as shipped | Done earlier |
| Link each skill to its own page | Done in the website repository with this follow-up |
| Same platform list everywhere, with VS Code | Done in the website repository with this follow-up |
| Creation date: April or May 2026 | Left alone. The page says May in the owner's own words |

The page also planned a formal submission to agentskills.io. The standard takes no skill submissions, as
[the record of its ownership](../agent-skills-standard-ownership-how-bp-skill-process-skills-began.md) explains, so the plan
is removed.

## A new finding: analytics

The August audit said the app had no analytics. It did: the page shell has loaded Google Analytics since June 26. On
December 31 the live privacy page, which says "No cookies", loaded the tag, sent two requests to Google and had two
`_ga` cookies readable. Pull request 234, merged later that day, removes the tag and corrects the page.

## Still open

1. Hold one screen reader session.
2. Decide whether a usage number is wanted at all. npm's public download count would need no code on the site.
