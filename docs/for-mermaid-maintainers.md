# BPMN for Mermaid, for Mermaid maintainers

What this plugin is, how it uses the plugin contract, and what could be reused. It asks for nothing. Written December 31, 2026,
for the source after version 0.4.0, with Mermaid 13.0.0.

## In short

- `@okhp3/mermaid-diagram-bpmn` is a third-party `DiagramPlugin` for a documented BPMN 2.0 descriptive subset. MIT license.
- It uses the keyword `process-map`. It leaves `bpmn-beta` to the first-party diagram proposed in
  [#9252](https://github.com/mermaid-js/mermaid/issues/9252).
- It still reads text that starts with `bpmn-beta`, with a warning. Mermaid asks its own diagrams first, so a first-party
  `bpmn-beta` takes over as soon as it ships.
- It has no runtime dependencies, touches no DOM while drawing, and needs no change in Mermaid.

## How it uses the contract

| Part | File | Notes |
|---|---|---|
| Detector | `bpmn-detector.ts` | First word of the diagram, after front matter, directives and comments |
| Parse | `bpmn-parser.ts`, `bpmn-validate.ts`, `bpmn-analyze.ts` | Written by hand. Every line is read or reported, with offsets into the source. Many problems in one pass |
| Model | `bpmn-db.ts`, `BpmnModel` in `bpmn-plugin.ts` | Plain data that survives `structuredClone` |
| Layout | `bpmn-layout.ts`, `bpmn-router.ts`, `bpmn-text.ts` | Its own engine. One column grid across all lanes and pools, right-angled connectors |
| Drawing | `bpmn-scene.ts`, then `render` in `bpmn-plugin.ts` | A list of shapes, written through the host's SVG writer. Colors come from the theme |
| Text drawing | `bpmn-ascii.ts` | The `ascii` format, from the same layout |
| Editor facet | `bpmn-language.ts` | Errors, hover, completion, rename, outline. No layout code |
| Package manifest | `mermaid` key in `lib/bpmn-plugin/package.json` | Read by `plugin-autoload` and the language server |

All of it is in [`app/src/lib`](../app/src/lib). [The compatibility record](mermaid-compatibility.md) has what was tested and how.

## What it covers

[Coverage by element](../app/docs/conformance.md) lists each element of the BPMN descriptive subset and how it is written.
The [language specification](../app/docs/dsl-spec.md) has the syntax. Nothing executes, and there is no BPMN XML in the
package.

Known limits: the direction is left to right only. Lanes have one level. The layout can't be adjusted by hand.

## What was hard, and may save someone time

- **Lanes and columns.** Laying out each lane by itself puts steps that belong together in different places. One set of
  columns for all pools fixed that. The router then keeps connectors out of unrelated shapes.
- **Labels on connectors** need space reserved in the layout. Placed afterward, they cover something.
- **`role="img"` hides the parts.** ARIA lets a screen reader skip names inside an image, so a drawing with named elements needs
  `graphics-document`. See the [accessibility audit](diagram-accessibility-audit-2026-12-31.md).
- **Some theme colors are faint.** `clusterBorder` is under 3:1 against the page in 9 of the 13 themes. This plugin darkens it for pools
  and lanes, unless the author set the color.
- **A label that looks like a number** has to stay text, also when the model goes through YAML or JSON.

## What can be reused

- The examples in [`app/examples`](../app/examples), as fixtures.
- The layout checks in [`app/src/lib/__tests__/support`](../app/src/lib/__tests__/support), which test 800 random diagrams for overlaps,
  connectors through shapes and labels on top of things.
- The contrast and accessible name test in [`app/e2e/diagram-accessibility.spec.ts`](../app/e2e/diagram-accessibility.spec.ts).
- The coverage table and the findings on the reference models of the BPMN interchange group.

## How to try it

```sh
npm install mermaid@13 @okhp3/mermaid-diagram-bpmn
npx mermaid render process.mmd --format svg --plugin @okhp3/mermaid-diagram-bpmn > process.svg
```

The [Workbench](https://okhp3.github.io/mermaid-diagram-bpmn/playground) needs no installation. To run the tests, see
[CONTRIBUTING.md](../CONTRIBUTING.md).
