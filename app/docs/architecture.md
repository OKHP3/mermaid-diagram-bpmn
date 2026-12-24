# Architecture: bpmn-beta Prototype

---

## Module map

```
bpmn-beta text
      |
  bpmn-detector.ts     detect(text): is this a bpmn-beta diagram?
      |
  bpmn-parser.ts       parseSource(text): model, issues, symbols, spans
      |
  bpmn-db.ts           BpmnDb: nodes, flows, pools, lanes, groups, titles
      |                bpmn-validate.ts: warnings about BPMN rules
  bpmn-layout.ts       one column grid; bpmn-router.ts routes connectors;
      |                bpmn-text.ts wraps labels
  bpmn-scene.ts        drawing primitives and the PAINT table
      |
      +-- bpmn-plugin.ts       Mermaid 13 DiagramPlugin: SVG, and text through bpmn-ascii.ts
      +-- bpmn-renderer.tsx    playground SVG, styled by bpmn-styles.ts
```

One scene feeds both SVG outputs, so they cannot disagree (DEC-028). The layout is a pure function of
the source. `bpmn-ascii.ts` keeps its arrangement and finds new distances in character cells (DEC-029).

Editors use a second path: `bpmn-analyze.ts` turns the parser's result into diagnostics and symbols.
The plugin and `bpmn-language.ts`, the facet for Mermaid's language service, both use it.
`bpmn-diagnose.ts` passes its result to the playground and the intake page, with the advice from `bpmn-lint.ts`.

---

## File locations

All modules are in `app/src/lib/`. The list above is complete for the BPMN engine, apart from
`bpmn-shapes.ts` (shared dimensions), `bpmn-error.ts` (`ParseError`), `bpmn-lint.ts` (workbench
advice) and `bpmn-examples.ts`, which imports the files in `app/examples/`.

The npm package source is in `lib/bpmn-plugin/`. It builds `app/src/lib/bpmn-plugin.ts`.
The package also has `lazy`, `detector`, `language` and script-tag entries in 0.2.0.
Version 0.1.1 is on npm and uses the earlier Mermaid API. Version 0.2.0 is a source candidate
for `mermaid@13.0.0` and is not yet published.

---

## Key design decisions

### No bpmn-js dependency (DEC-002)

**Status:** Accepted

BPMN shapes are implemented from scratch as hand-written SVG in React. No bpmn-js runtime dependency. Rationale: bundle size, license friction, and divergent design goals. bpmn-js is a full BPMN editor runtime; we only need shape rendering.

### DSL header keyword = `bpmn-beta` (DEC-003)

**Status:** Accepted

`beta` belongs only in the DSL header keyword. The project title is "BPMN for Mermaid" everywhere else. This avoids coupling the public project name to a stability qualifier.

### aria-roledescription key = `BPMNDiagram` (DEC-004)

**Status:** Accepted

Used as the detector key and the ARIA role description on the SVG root element.

### Layout engine (DEC-028)

All pools and lanes share one column grid. Connectors are orthogonal and routed around shapes. The
DSL has no coordinate hints. This replaces the hybrid proposed in DEC-001.

### Parser (DEC-028, DEC-025)

The parser is hand-written and reports every line it does not understand. No Langium port is
planned. A core parser depends on maintainer direction; current guidance targets Chevrotain.
DEC-013's Langium premise is superseded.

### GitHub Pages as canonical public playground URL (DEC-018)

**Status:** Accepted (2026-05-07)

Deploy the React playground from `app/` to GitHub Pages at `https://okhp3.github.io/mermaid-diagram-bpmn/`. The Replit app is the development environment. The GitHub Pages deployment is the shareable public demo URL.

---

## BpmnDb

`BpmnDb` holds the model. It has `add` and `get` methods for nodes, flows, pools, lanes and groups,
and setters and getters for the title and the accessibility texts. See `app/src/lib/bpmn-db.ts`.
The API is not yet stable.

---

## CSS classes

Every shape carries a `bpmn-*` class. The `PAINT` table in `app/src/lib/bpmn-scene.ts` is the list.
