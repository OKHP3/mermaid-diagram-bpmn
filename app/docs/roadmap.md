# Roadmap — BPMN for Mermaid

> **Version numbers in this file follow `docs/version-checklist.md`, which is
> the authoritative source for what each version contains and whether it is
> complete. If the two files disagree, `docs/version-checklist.md` wins.**
>
> See DEC-021 in `app/docs/decisions.md` for the reconciliation decision.

---

## V0.1 — bpmn-beta prototype ✅ Done (2026-05-06)

The minimal slice proving the DSL, parser, and renderer concepts.
Delivered in three build increments:

- **Scaffold** (2026-04-25) — React + Vite + Tailwind CSS v4 + wouter + Vitest,
  detector module, home page, GitHub Pages CI/CD
- **Core Pipeline** (2026-05-05) — `BpmnDb` typed data store, stack-based DSL
  parser (4 flow types, 11 node types), heuristic auto-layout engine, hand-written
  SVG renderer with BPMN notation (`.bpmn-*` CSS classes), CSS-class-based theming,
  live two-panel Playground, DSL Reference / Architecture / Roadmap / About pages,
  unit tests for detector, db, parser (40 tests)
- **Pools, Lanes, Corpus, Pan/Zoom** (2026-05-06) — block syntax, stack-based
  context, pool/lane-aware layout, message flows (`~~>`), corpus tests for all 5
  fixtures (58 total tests), pan/zoom on playground, 5 canonical example files,
  decision log DEC-001 through DEC-020, 9 CVEs patched

---

## V0.2 — BP-SKILL pilot (4 skills) ✅ Done (2026-05-30)

The proof-of-concept agent skill layer before the full pipeline was designed.
See `docs/version-checklist.md` V0.2 for the full criterion list.

---

## V0.3 — BP-SKILL suite (15-skill pipeline) ✅ Done (2026-08-04)

The full lifecycle pipeline designed, documented, and surfaced in the app.
See `docs/version-checklist.md` V0.3 for the full criterion list.

---

## V0.6 — Mermaid Plugin Packaging ✅ Done (2026-08-04, via PRD-04)

Wire the prototype to Mermaid's external diagram API.
Completed across PRD-04 phases 1–4. See `docs/mermaid-compatibility.md` for
the full evidence record and `docs/capability-ledger.md` for the baseline.

- ✅ `registerExternalDiagrams()` integration — all 4 modules registered and
  exercised against real `mermaid.render()` in `bpmn-plugin-integration.test.ts`
- ✅ Live theme variable binding — FR-018 verified: `getStyles()` reads live
  Mermaid `themeVariables` at render time (not a static fallback)
- ✅ Plugin entry point (`@okhp3/mermaid-diagram-bpmn`) exported and packaged;
  `pnpm pack` produces a clean 6-file tarball; 12/12 smoke assertions pass
- ✅ Host demo page (`/mermaid-host-demo`) shows live Mermaid-rendered
  `bpmn-beta` output without `securityLevel: 'loose'`
- ✅ Plugin build, pack dry-run, and smoke test added as CI blocking steps
- ✅ `docs/mermaid-compatibility.md` is the authoritative claim document with
  evidence-tier table; every claim backed by a named test or corpus file

Not completed in this phase (still deferred):
- Native-ESM CDN proof for the pinned Mermaid/plugin pair (V0.9). Version 0.2.0 also has a script-tag file, a lazy entry and editor support

Resolved after initial V0.6 scope (now closed):
- Parser errors shown inline in the playground (TD-004) — `Playground.tsx` has been confirmed to
  show a parse-error badge and detail bar via `data-testid="text-parse-error"` and
  `data-testid="text-parse-error-detail"`; resolved 2026-08-05

---

## V0.4 — Content and interactivity ✅ Done (2026-12-31)

Make the suite genuinely usable and the UI interactive.
See `docs/version-checklist.md` V0.4 for the full criterion list.

---

## V0.5 — Validation tooling ✅ Done (2026-12-31)

Machine-checkable quality gates for the skill suite.
See `docs/version-checklist.md` V0.5 for the full criterion list.

---

## V0.7: Parser formalization (Current, conditional)

Retain the hand-written parser for the external plugin. Before scheduling a
core parser migration, coordinate with Mermaid #8160/#7699 on syntax and the
core-versus-external path. Current upstream guidance targets Chevrotain next to
the diagram, rather than a new Langium module in the shared parser package.
See `docs/version-checklist.md` V0.7 and DEC-025 for the decision boundary.
The [October 22 audit](../../docs/external-review/2026-10-22-mermaid-compliance-closeout.md)
records the source evidence and compatibility limits.

---

## V0.8 — Quality gates (Planned, after V0.7)

Hardening before community exposure.
See `docs/version-checklist.md` V0.8 for the full criterion list.

---

## V0.9 — Community and upstream prep (Planned)

Prepare for external contribution and Mermaid engagement.
See `docs/version-checklist.md` V0.9 for the full criterion list.

---

## V1.0: A stable plugin of its own (Planned)

The first stable release: a frozen syntax and a stable npm release. It does not wait for a place in Mermaid's core (DEC-041).
See `docs/version-checklist.md` V1.0 for the full criterion list.

---

## Permanently out of scope (v1)

- BPMN XML in the plugin or the site (a skill converts files, DEC-037)
- Full BPMN 2.0 execution semantics
- Choreography diagrams
- Conversation diagrams
- Event sub-processes and transactions
- bpmn-js runtime dependency

---

## Contribution readiness

| Module | Status | Safe to contribute? |
|---|---|---|
| `bpmn-detector.ts` | Stable | Yes |
| `bpmn-db.ts` | Stable | Yes (add stubs only) |
| `bpmn-parser.ts` | Active development | Coordinate first |
| `bpmn-layout.ts` | Active development | Coordinate first |
| `bpmn-renderer.tsx` | Active development | Coordinate first |
| `bpmn-scene.ts`, `bpmn-router.ts`, `bpmn-text.ts` | Active development | Coordinate first |
| `bpmn-plugin.ts` | Source-verified for Mermaid 13 | `bpmn-plugin-integration.test.ts`. `@okhp3/mermaid-diagram-bpmn` 0.4.0 is on npm; 0.1.1 has the earlier API and fails on Mermaid 13 |
| `bpmn-styles.ts` | Stable | Yes |
| `bpmn-examples.ts` | Stable | Yes (add examples) |
| Tests | Active | Yes — more is better |

---

*For the full forward-looking backlog (BL-001–BL-020), see
`docs/prototype-to-product-retrospective.md`.*
