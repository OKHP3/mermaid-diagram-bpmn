# Accessibility audit of the drawn diagram, December 31, 2026

The drawings meet every WCAG 2.1 A and AA criterion that this audit could measure. Nobody has used one with a screen
reader for this audit, so that part is open.

## What was audited

The SVG that the plugin, built from the source of this date, draws in Mermaid 13.0.0, for all diagrams in `app/examples` and `docs/guide/examples`, in
Mermaid's 13 built-in themes and in `auto` on a light and a dark system. The drawing in the Workbench was audited in light
and dark. The browser was Chromium.

**npm 0.4.0 does not have all of this.** It lacks the fix below and the stronger pool, lane and step outlines. Both come with the next
release.

The pages of the site have a test of their own, `site-accessibility.spec.ts`, and are not part of this audit.

`app/e2e/diagram-accessibility.spec.ts` repeats every measurement below in CI.

## Result by criterion

| Criterion | Result | How it was checked |
|---|---|---|
| 1.1.1 Text alternatives (A) | Meets, after a fix | Every element and connector has a name in the tree that Chromium hands to assistive technology. The drawing has a title and a description |
| 1.3.1 Structure (A) | Meets, after a fix | Names say the kind, the label and, for a connector, both ends. The text drawing and the numbered steps give the same process as text |
| 1.3.2 Reading order (A) | Meets, by reading the code | Pools and lanes come first, then connectors, then elements in the order of the text. Each name makes sense alone. The numbered steps give the process in order |
| 1.4.1 Use of color (A) | Meets, by reading the code | Kinds differ by shape, line style and marker. No meaning depends on color alone |
| 1.4.3 Text contrast (AA) | Meets | Every label has at least 4.5:1 against what is painted under it. The lowest found was 5.61:1 |
| 1.4.11 Contrast of lines and shapes (AA) | Meets | Every outline, line and arrowhead has at least 3:1. The lowest found was 4.95:1 |
| 1.4.4 and 1.4.10 Zoom and reflow (AA) | Not a fault of the drawing | SVG scales without loss. A diagram is exempt from reflow, because it needs two dimensions |
| 1.4.5 Images of text (AA) | Meets | Labels are SVG text |
| 1.4.12 Text spacing (AA) | Meets | With the spacing of the criterion, no label is cut off at the edge of the drawing. A label can reach past its shape |
| 2.1.1, 2.4.3, 2.4.7 Keyboard and focus (A, AA) | Meets, where there is something to operate | Links and folding work with the keyboard: `story-links.spec.ts`, `folding.spec.ts` |
| 2.4.4, 4.1.2 Names of links and controls (A) | Meets | The automated rules of axe-core for WCAG 2.0, 2.1 and 2.2, A and AA, found nothing |

## What was wrong and is fixed

The drawing had `role="img"`, and every element in it had a name. ARIA treats what is inside an image as decoration, so a
screen reader may leave out all of those names and read only the title. Chromium passed them on anyway, which is why
earlier tests did not notice. The drawing is now a `graphics-document`, the role for a drawing with parts. Before, only a
drawing with links had it.

## What is still open

- **No person has listened to a diagram with a screen reader for this audit.** The [protocol](experience-evaluation.md) for
  that session is written. Until it is run, don't claim that diagrams work with a given screen reader.
- **The description is up to the author.** Without `accDescr`, the diagram only says how many elements it has. That is true
  and not helpful. Write `accTitle` and `accDescr` in every diagram.
- **A label on a connector is read twice:** in the name of the connector and as text.
- **Small targets.** The corner that opens a link or folds a sub-process is about 20 by 20 pixels. WCAG 2.1 AA has no rule for that.
  WCAG 2.2 AA asks for 24, or enough space around.
- **Your own colors are your own.** With `themeVariables`, colors are drawn as written, also when they are faint.
- Firefox and WebKit were not measured. Neither was a drawing converted to PNG or PDF.
