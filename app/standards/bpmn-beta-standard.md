# process-map Standard

**Version:** 0.1
**Owner:** OverKill Hill P³ / Jamie Hill
**Status:** Active — DSL unstable pre-v1.0

This document defines the technical and design standards that all DSL features, parser behavior, rendering, and documentation in BPMN for Mermaid must conform to.

---

## Dual-compliance requirement

This project has two co-equal hard requirements. **Failure on either side produces a failed document. Neither standard takes priority over the other.**

| Standard | Authority | Current state | Acceptance target |
|---|---|---|---|
| **Mermaid rendering** | Mermaid 13 `DiagramPlugin` contract | The source plugin and the playground draw the same scene | Plugin renders through `registerPlugins()` and `mermaid.render()` on `mermaid@13.0.0` |
| **BPMN 2.0.2 notation** | OMG BPMN 2.0.2 Formal Specification. The project draws a subset and claims no conformance class: see [`conformance.md`](../docs/conformance.md) | Elements in the documented subset are drawn in BPMN notation | Supported elements match the spec notation or cite an explicit decision-log exception |

When these two requirements create tension, open a `app/docs/decisions.md` entry and document the trade-off explicitly. Do not silently favor one over the other.

---

## Authoritative standards

**BPMN notation standard:**

| Resource | Location |
|---|---|
| Specification PDF | `app/standards/omg-bpmn-2.0.2-formal-specification.pdf` |
| Section-by-section compliance map | `app/standards/bpmn-spec-reference.md` |
| BPMN standard home | https://www.bpmn.org/ |
| OMG specification page | https://www.omg.org/spec/BPMN/2.0.2/PDF |

**Mermaid rendering standard:**

| Resource | Location |
|---|---|
| Plugin contract | `app/src/lib/bpmn-plugin.ts` |
| Compatibility reference | `docs/mermaid-compatibility.md` |
| Mermaid API docs | https://mermaid.js.org |
| Detector key | `DETECTOR_KEY` in `app/src/lib/bpmn-detector.ts` |

This project targets a documented BPMN 2.0 descriptive process-modeling subset. Any element outside that target requires a `app/docs/decisions.md` entry before implementation.

---

## 1. Identity standard

### 1.1 Project identity

- This is a personal project of Jamie Hill / OverKill Hill P³.
- It is not affiliated with any employer, the mermaid-js maintainers, Mermaid Chart, Mermaid.ai, OMG, ISO, or any standards body.
- The canonical disclaimer must appear in README and major public docs.

### 1.2 Name usage

| Context | Correct | Incorrect |
|---|---|---|
| DSL header keyword | `process-map` | `bpmn-beta`, `bpmn`, `BPMN`, `bpmn-diagram` |
| Public product name | BPMN for Mermaid | process-map tool, BPMN Beta |
| Repository name | `mermaid-diagram-bpmn` | anything else |
| Detector key constant | `process-map` | anything else |

### 1.3 Compliance claims

Always use:

> a documented BPMN 2.0 descriptive subset

Never use:

- BPMN 2.0 compliant
- full BPMN support
- standards-compliant BPMN

---

## 2. Architecture standard

### 2.1 Pipeline

The stages are fixed. They must not be merged or bypassed:

```text
detect → parse → layout → scene → output
```

| Stage | Module | Input | Output |
|---|---|---|---|
| Detect | `bpmn-detector.ts` | Raw text | `boolean` |
| Parse | `bpmn-parser.ts` (`parseSource`, `parse`) | Raw text | `BpmnDb`, issues, symbols, spans |
| Validate | `bpmn-validate.ts` | `BpmnDb` | BPMN warnings |
| Layout | `bpmn-layout.ts` and `bpmn-router.ts` | `BpmnDb` | `BpmnLayout` |
| Scene | `bpmn-scene.ts` | `BpmnDb` + `BpmnLayout` | Drawing primitives |
| Output | `bpmn-plugin.ts` or `bpmn-renderer.tsx` | Scene | SVG |

`bpmn-scene.ts` alone decides what an element looks like (DEC-028). `bpmn-styles.ts` builds the
playground's stylesheet from the scene's `PAINT` table.

### 2.2 BpmnDb as canonical store

The model between parse, layout and scene is a `BpmnDb`. The plugin passes it between host stages
as a plain object that can cross a worker boundary.

### 2.3 No bpmn-js dependency

The renderer is permanently hand-written SVG. Do not add `bpmn-js`, `bpmn-moddle`, or any bpmn-js ecosystem package as a runtime dependency.

### 2.4 No BPMN XML in the plugin

The plugin, the npm package and the site hold no XML code. Only `app/src/lib/exchange/` parses and writes BPMN 2.0 XML, for the script that the visual modeling skill carries (DEC-037). Do not import that folder from anywhere else, and do not extend it to execution settings without a decision-log entry.

### 2.5 Client-side only

All parsing, layout, and rendering must run in the browser with no server round-trip. Do not add backend routes for diagram processing.

### 2.6 Mermaid plugin contract

`bpmn-plugin.ts` exports one Mermaid 13 `DiagramPlugin`:

```ts
export const bpmnPlugin: Plugin = {
  kind: 'diagram',
  id: DETECTOR_KEY,          // 'process-map'
  configDefaults: {},        // options go in the section named after the id
  detector: detect,
  layoutKind: 'custom',
  formats: ['svg', 'ascii'],
  parse,                     // returns a model and diagnostics with ranges
  labels,
  layout,
  render,                    // writes through the host's SVG writer
  ascii,                     // the text view
};
```

No stage may need a DOM. The host escapes text and owns the theme.

`bpmn-language.ts` is the editor facet. It shares `bpmn-analyze.ts` with the plugin, so both report
the same problems.

---

## 3. DSL standard

The [DSL specification](../docs/dsl-spec.md) is the full definition of the language. This section is
a summary that stands on its own, because the process handoff package ships this file to agents
without the specification.

```text
process-map
accTitle: Order check

pool shop "Web Shop" {
  lane sales "Sales" {
    start:message s1 "Order received"
    task:user t1 "Check order"
    xor g1 "In stock?"
    task:service t2 "Reserve goods"
    task:send t3 "Decline order"
    end e1 "Reserved"
    end e2 "Declined"
  }
  s1 --> t1 --> g1
  g1 --> t2: "yes"
  g1 ==> t3: "no"
  t2 --> e1
  t3 --> e2
}

pool customer "Customer"
customer ~~> s1: "order"
```

| Topic | Rule |
|---|---|
| Header | The first statement is `process-map`. Front matter, directives and `%%` comments may come before it |
| Statements | `<keyword>[:<type>] <id> "<label>"`, or a flow. One per line |
| Ids | Unique letters, digits, `_` and `-` between them |
| Events | `start`, `intermediate`, `throw`, `end`; `boundary:<trigger> <id> "<label>" on <activityId> [non-interrupting]` |
| Triggers | `message`, `timer`, `conditional`, `signal`, `error`, `escalation`, `link`, `terminate`, `cancel`, `compensation`, `multiple`, `parallel-multiple`. Not every trigger is allowed in every position |
| Activities | `task`, `task:user`, `task:service`, `task:script`, `task:send`, `task:receive`, `task:manual`, `task:rule`, `subprocess` and `call` (with or without `{ }`), `call:task`, `call:user`, `call:manual`, `call:script`, `call:rule` |
| Markers | After the label of an activity: one of `loop`, `parallel`, `sequential`, and `compensation` |
| Gateways | `xor`, `and`, `or`, `event-gateway`, `complex` |
| Data and artifacts | `data`, `data:input`, `data:output`, `data:collection`, `store`, `note`, `group <id> "<label>" { }` |
| Flows | `-->` sequence, `--> ...: "label"` conditional, `==>` default, `~~>` message, `---` association, `..>` directed association |
| Pools and lanes | `pool <id> "<label>" { lane <id> "<label>" { } }`, one level of lanes, also in a `subprocess` or `call` block. A pool may have no block |
| Folding | `<id>@{ view: collapsed }` or `<id>@{ view: expanded }`, for a `subprocess` or `call` with a block (DEC-033) |
| Links | `click <id> href "<address>" "<what is there>"`, for an event, an activity or a gateway, since 0.3.0 (DEC-038) |
| Message flows | Between pools only, outside every block, never on a gateway |
| Directives | `title`, `accTitle:`, `accDescr:` or `accDescr { }` |

Every line is either understood or reported, with line and column, in one pass (DEC-028). A syntax
change needs a decision-log entry, the specification, examples and parser tests.

---

## 4. Rendering standard

### 4.1 CSS class names

Every shape carries a `bpmn-*` class. The list and the inks for each class are the `PAINT` table in
`bpmn-scene.ts`. Do not add a class without a `PAINT` entry. The families are:

| Prefix or class | Draws |
|---|---|
| `.bpmn-pool`, `.bpmn-pool-header`, `.bpmn-lane`, `.bpmn-group`, `.bpmn-frame` | Containers |
| `.bpmn-task`, `.bpmn-call`, `.bpmn-data`, `.bpmn-annotation` | Activities, data and notes |
| `.bpmn-event*` | Event rings, including `-end`, `-inner` and `-waiting` (non-interrupting) |
| `.bpmn-gateway*` | Gateway diamonds, markers and rings |
| `.bpmn-marker*`, `.bpmn-subprocess-marker` | Task and event markers |
| `.bpmn-flow-sequence`, `-conditional`, `-default`, `-message`, `-association` | Connectors |
| `.bpmn-arrow`, `-open`, `-line`, `.bpmn-message-start`, `.bpmn-condition`, `.bpmn-slash` | Connector ends |
| `.bpmn-chip`, `.bpmn-text*`, `.bpmn-title` | Label backgrounds and text |

### 4.2 SVG accessibility

The plugin's root `<svg>` carries `role="graphics-document"` (not `img`: a screen reader may leave
out what is inside an image, and every element here has a name), `aria-labelledby` pointing at a `<title>`
(`accTitle`, else `title`, else `BPMN diagram`) and `aria-describedby` pointing at a `<desc>`
(`accDescr`, else a count of elements and connections). Each item is a group with its own
`aria-label`, or an `<a>` with one when it has a link. `bpmn-folding.ts` makes the root a `group`,
so that its buttons can be reached. The playground uses a labelled group so that interactive nodes stay reachable.

### 4.3 No shared ids

Arrowheads and slashes are drawn as paths and polygons, not as SVG `<marker>` references, so two
diagrams on one page cannot collide.

---

## 5. Theming standard

### 5.1 Theme variable mapping

Inside Mermaid, colors come from the host theme, from the same variables as flowcharts. Faint outlines are the exception:

| Ink | Mermaid theme variable |
|---|---|
| `node` | `mainBkg` |
| `border`, `accent` | `nodeBorder`, or the plugin's own `stepBorder` where that is faint. See below |
| `ink` | `nodeTextColor` |
| `line` | `lineColor` |
| `text` | `textColor` |
| `frame` | `clusterBorder`, or the plugin's own `poolBorder` where that is faint. See below |
| `header` | `clusterBkg` |
| `chip` | `edgeLabelBackground` |

`fontFamily` and `fontSize` also come from the theme.

An outline with a contrast of 3:1 or more with `background` keeps the theme's color, apart from `theme: 'auto'` and
colors such as `oklch()`, both below. For a fainter one the plugin takes
the first of these that has 3:1:

1. the theme's color mixed half and half with `textColor`
2. `textColor`
3. black or white

A `background` that is transparent counts as white in a light theme and as black in a dark one. Under `theme: 'auto'` the
page picks the palette after the drawing is made, so a rule decides about pools and lanes, with a limit of 4.5:1. On a
transparent page it has nothing to measure and always takes the mix. Step borders stay as they are there, unless
`themeVariables` change them or the background.

These are drawn as written, faint or not:

| Set in `themeVariables` | Colors |
|---|---|
| `poolBorder`, `stepBorder` | Pools and lanes, or steps, in process maps alone |
| `clusterBorder`, `nodeBorder` | The same outlines, and those of other diagrams |
| `tertiaryBorderColor`, `primaryBorderColor` | The same, in themes that take the outline from them, such as `base` |

A page can set the first four in CSS too, for example `--mermaid-poolBorder`.

The inner ring of an event lies on the fill, and is a mark like the icons in a box. Where the border is under 3:1 there,
also one that an author set, the ring is drawn in `nodeTextColor`, or in black or white where that is faint too.

Mermaid cannot compute some colors, such as `oklch()`:

- On a solid page they are left to the browser, where the limit is 4.5:1.
- On a transparent page the browser cannot measure either. An outline that depends on such a color then takes `textColor`
  where that is known and clear, else black or white.
- Without CSS variables (`output.cssVariables: false`) nothing can measure them. With such a `background` the theme's
  outline is kept, and another such color is taken to be the theme's own.

Most outlines are measured once, when the diagram is drawn. A page that changes a background, a fill or a border in CSS
should set `--mermaid-poolBorder` and `--mermaid-stepBorder` to colors that are clear there.

### 5.2 CSS custom properties

Playground CSS custom properties are for the React app only. Do not rely on site-level CSS custom properties inside Mermaid's isolated SVG context.

---

## 6. Testing standard

| Test type | Required for | Typical location under `app/src/lib/__tests__/` |
|---|---|---|
| Detector unit tests | Every syntax pattern the detector handles | `bpmn-detector.test.ts` |
| DB unit tests | Every `BpmnDb` method | `bpmn-db.test.ts` |
| Parser tests | Every node type, flow type and diagnostic | `bpmn-parser.test.ts`, `bpmn-parser-language.test.ts` |
| Corpus tests | Every `examples/*.mmd` file | `bpmn-parser-corpus.test.ts` |
| Renderer tests | SVG output patterns | `bpmn-renderer.test.tsx`, `bpmn-renderer-snapshots.test.tsx` |
| Layout tests | Positions and layout rules | `bpmn-layout-regression.test.ts`, `bpmn-layout-invariants.test.ts` |
| Mermaid host tests | Plugin behavior | `bpmn-plugin-integration.test.ts` |
| Documented samples | Samples in docs and site pages | `app/src/__tests__/documented-samples.test.ts` |

All tests must pass before any commit that touches parser, layout, renderer, or plugin adapter code. Corpus tests must be updated when a new `.mmd` example is added.

---

## 7. Documentation standard

Before v0.1.0 package publication, all of the following must exist and be current:

- README project status and surfaces.
- DSL specification.
- Mermaid compatibility reference.
- BPMN notation/compliance reference.
- Contribution guide.
- Version checklist.
- Public project page alignment.

Documentation must distinguish four states: implemented, experimental, planned, and out of scope.
