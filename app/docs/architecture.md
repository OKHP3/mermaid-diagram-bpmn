# Architecture: bpmn-beta Prototype

---

## Module map

```
bpmn-beta DSL text
       │
       ▼
 ┌─────────────┐
 │  Detector   │  detect(text): boolean — matches "bpmn-beta" header
 └──────┬──────┘
        │
        ▼
 ┌─────────────┐
 │   Parser    │  parse(source): BpmnDb — stack-based block parser
 └──────┬──────┘
        │
        ▼
 ┌─────────────┐
 │   BpmnDb    │  Typed store: nodes, flows, pools, lanes, accessibility
 └──────┬──────┘
        │
        ├──────────────────┐
        ▼                  ▼
 ┌─────────────┐   ┌───────────────┐
 │Layout engine│   │  getStyles()  │  CSS block injected into SVG <defs>
 └──────┬──────┘   └───────┬───────┘
        │                  │
        └──────┬───────────┘
               ▼
        ┌─────────────┐
        │  Renderer   │  <BpmnRenderer source={…} /> → SVG
        └─────────────┘
```

---

## Current file structure (prototype)

```
artifacts/mermaid-diagram-bpmn/src/lib/
  bpmn-detector.ts      detect(text): boolean; DETECTOR_KEY = 'BPMNDiagram'
  bpmn-db.ts            BpmnDb class — typed nodes, flows, pools, lanes
  bpmn-parser.ts        parse(source): BpmnDb; stack-based block parser
  bpmn-layout.ts        layoutGraph(db, metrics?): BpmnLayout; layered layout with orthogonal routing
  bpmn-shapes.ts        shared shape geometry, route tracing and arrowheads
  bpmn-text.ts          drawText(model, layout): string; the diagram in character cells
  bpmn-plugin.ts        Mermaid 13 DiagramPlugin: parse, layout, SVG and text
  bpmn-renderer.tsx     <BpmnRenderer source={…} />; SVG with bpmn-* CSS classes
  bpmn-styles.ts        getStyles(BpmnThemeOptions): string; injected into <defs>
  bpmn-examples.ts      BPMN_EXAMPLES[] with raw .mmd imports; experimental flag

artifacts/mermaid-diagram-bpmn/examples/
  01-linear-process.mmd
  02-gateway-decision.mmd
  03-pool-lane-collaboration.mmd
  04-multi-event.mmd
  05-parallel-split.mmd
```

---

## Proposed npm package layout (plugin v1)

```
packages/mermaid-bpmn-beta/
  src/
    index.ts              registerExternalDiagrams() entry point
    bpmnDiagram.ts        diagram descriptor object
    detector.ts
    grammar/              Langium grammar (replaces hand-written parser)
    parser/
    db/
    renderer/
    styles.ts
  examples/
  tests/
  docs/
```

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

### Layout engine = coordinate-hint hybrid (DEC-001)

**Status:** Proposed (pending PoC validation)

Default to row-major auto-placement within lanes; allow optional `@[row,col]` annotation per node. Cross-lane flows handled by level-assignment across lane boundaries.

### Parser strategy = hand-written prototype → Langium plugin (DEC-013)

**Status:** Proposed

Keep the hand-written line parser as the prototype/playground engine for DSL iteration. Port to Langium when packaging for npm publication. Add a parity test corpus asserting both parsers produce equivalent ASTs for the canonical example set.

Rationale: The hand-written parser is faster to iterate during DSL design. Langium is required only for upstream PR acceptance (JISON is deprecated in Mermaid). Treating them as serial rather than parallel concerns avoids paying Langium tax during the volatile DSL phase.

### GitHub Pages as canonical public playground URL (DEC-018)

**Status:** Accepted (2026-05-07)

Deploy the React playground from `artifacts/mermaid-diagram-bpmn` to GitHub Pages at `https://okhp3.github.io/mermaid-diagram-bpmn/`. The Replit app is the development environment. The GitHub Pages deployment is the shareable public demo URL.

---

## How the layout works

`layoutGraph()` plans the diagram on a logical grid and assigns coordinates last. It is
framework-free and deterministic, and it serves three consumers: the workbench renderer,
the Mermaid 13 SVG output and the Mermaid 13 text output.

1. **Rank.** Every node gets one column, shared by all lanes and pools. A depth-first walk
   from the start events marks return flows, and the longest path over the remaining flows
   sets the column. A message flow keeps its receiver at or after its sender, so a
   collaboration reads left to right across pools. An annotation takes the column of the
   element it describes.
2. **Band and row.** Each lane, or pool without lanes, is one horizontal band. Nodes that
   share a column inside a band stack on separate rows. The longest branch after a split
   continues on its row, and shorter branches step down.
3. **Route.** Each flow is routed on grid lines. A forward flow runs along a free row, drops
   from a gateway corner, or turns once in the channel between two columns. When nodes block
   the rows, it travels through the channel between two rows. A return flow loops under its
   row and enters the target from below. A message flow drops straight to its receiver when
   the column is free and steps around nodes when it is not. Cells already used by an
   unrelated flow count as blocked.
4. **Tracks.** Flows in one channel get separate tracks unless they fork from one source or
   join into one target. A flow that departs along a row turns before a flow that arrives
   along the same row turns in, which keeps unrelated flows off each other's lines. When
   two flows cross between the same rows and ask for opposite orders, one of them steps
   through the row channel and the two cross once. Row channels order the stubs that reach
   them from the rows above and below in the same way.
5. **Ports.** When flows both enter and leave a shape through the same edge, the two groups
   get separate points on it: a flow that travels down attaches right of center, one that
   travels up left of it. A gateway corner that receives a flow sends its branch out through
   the side instead.
6. **Measure.** Labels are wrapped with the caller's text measurer. Tasks grow to fit their
   text. Columns, rows and channels grow to fit shapes, tracks and wrapped flow labels. Event and gateway
   labels move to the side that no flow uses.

The metrics are a parameter. `PIXEL_METRICS` drives the SVG renderers. `CELL_METRICS` puts
every coordinate on a whole character cell, and `bpmn-text.ts` draws the result with box
characters.

`bpmn-layout-regression.test.ts` asserts the properties a reader relies on for fifteen
diagrams: horizontal and vertical segments only, no flow through a node, no line shared by
unrelated flows, no overlapping shapes, pools of one width, lanes that fill their pool, and
labels drawn in full.

Known limits: the engine does not minimize crossings between rows, and a branch that rejoins
far downstream stays on the row where it started. Reordering declarations changes row order.

---

## BpmnDb API (stable surface)

```typescript
class BpmnDb {
  addNode(node: BpmnNode): void
  addFlow(flow: BpmnFlow): void
  addPool(pool: BpmnPool): void
  addLane(lane: BpmnLane): void
  setAccTitle(title: string): void
  setAccDescription(desc: string): void

  getNodes(): BpmnNode[]
  getFlows(): BpmnFlow[]
  getPools(): BpmnPool[]
  getLanes(): BpmnLane[]
  getAccTitle(): string | undefined
  getAccDescription(): string | undefined
}
```

---

## CSS class naming convention

All SVG shapes carry `bpmn-*` class names. Colors come from a `<style>` block injected into SVG `<defs>` via `getStyles()`, not from inline props.

| Class | Shape |
|---|---|
| `.bpmn-event` | Start event ring |
| `.bpmn-event-inner` | Inner ring of an intermediate event |
| `.bpmn-event-end` | End event thick ring |
| `.bpmn-task` | Task rounded rect |
| `.bpmn-task-marker` | Task subtype icon (stroke) |
| `.bpmn-gateway` | Gateway diamond |
| `.bpmn-gateway-marker` | XOR/AND marker lines |
| `.bpmn-gateway-or-marker` | OR marker circle |
| `.bpmn-flow-sequence` | Sequence flow line |
| `.bpmn-flow-default` | Default flow line |
| `.bpmn-flow-message` | Message flow dashed line |
| `.bpmn-pool` | Pool outer rect |
| `.bpmn-pool-header` | Pool label strip |
| `.bpmn-lane` | Lane rect |
| `.bpmn-lane-header` | Lane label strip |
| `.bpmn-text` | Node label text |
| `.bpmn-text-muted` | Edge label text |
| `.bpmn-text-label` | Pool/lane rotated header label |
| `.bpmn-arrow` | Filled arrowhead |
| `.bpmn-arrow-open` | Open arrowhead (message flows) |
| `.bpmn-slash` | Default flow slash marker |
