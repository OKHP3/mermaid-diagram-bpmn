# Embedding the plugin

How to draw `process-map` diagrams in your own page, site generator or script.
The diagram type is a Mermaid plugin. Mermaid does the hosting, this package
adds the diagram.

## Which version to use

| You have | Use | Status |
|---|---|---|
| Mermaid 13.0.0 | `@okhp3/mermaid-diagram-bpmn@0.4.1` from npm | Published. The examples on this page use this version. |
| Mermaid 12.4.1 | `@okhp3/mermaid-diagram-bpmn@0.1.1` from npm | Published. Older API and older layout. |

The [levels of detail example](writing-diagrams.md#levels-of-detail) needs plugin
0.3.0 or later, or the playground. Plugin 0.2.0 supports expanded sub-processes
and calls but cannot fold them, set `depth` or `focus`, or draw lanes inside them.

A host that bundles its own Mermaid, such as GitHub, GitLab, Notion or
Obsidian, will not draw `process-map` unless that host loads the plugin. Mermaid
never loads a plugin because diagram text asks for it.

## How a render works

```mermaid
sequenceDiagram
    participant Page as Your page
    participant M as Mermaid 13
    participant P as process-map plugin
    Page->>M: registerPlugins([bpmnPlugin])
    Page->>M: render(id, text)
    M->>P: detector(text)
    P-->>M: true when the text starts with process-map
    M->>P: parse(text)
    M->>P: layout(model)
    M->>P: render(model, layout)
    M-->>Page: svg, or text when format is ascii
```

The plugin needs no browser document. It runs in a page, in Node, and in a
worker.

## Install

```sh
npm install --save-exact mermaid@13.0.0 @okhp3/mermaid-diagram-bpmn@0.4.1
```

## Draw every diagram on a page

```typescript
import mermaid from 'mermaid';
import { bpmnPlugin } from '@okhp3/mermaid-diagram-bpmn';

mermaid.initialize({ startOnLoad: false });
await mermaid.registerPlugins([bpmnPlugin]);
await mermaid.run();
```

`mermaid.run()` finds each element with the class `mermaid` and replaces its
text with a drawing.

On a page that rarely shows a process, register the lazy entry instead. It is
about half a kilobyte, and the rest loads with the first `process-map` diagram.

```typescript
import { bpmnLazy } from '@okhp3/mermaid-diagram-bpmn/lazy';

await mermaid.registerPlugins([bpmnLazy]);
```

Script tags, the command line and editors are in the
[package guide](../../lib/bpmn-plugin/README.md).

## Draw one diagram from a string

```typescript
const { svg } = await mermaid.render('expense-claim', source);
document.querySelector('#target').innerHTML = svg;
```

## Let readers open and close

In a page, a reader can open a folded sub-process where it stands. This needs plugin 0.3.0
or later. Register the extension beside the plugin, or beside the lazy entry:

```typescript
import { bpmnPlugin } from '@okhp3/mermaid-diagram-bpmn';
import { bpmnFolding } from '@okhp3/mermaid-diagram-bpmn/folding';

await mermaid.registerPlugins([bpmnPlugin, bpmnFolding]);
await mermaid.run();
```

A click, Enter or Space opens one level, and the minus on the corner closes it. Your source stays as it is. It
works with `mermaid.run()` and `mermaid.mount()`. The picture from `mermaid.render()` does not open, and neither
does a BPMN diagram inside another diagram. `'process-map': { foldToggle: false }` switches it off for a site or, in front
matter, for one diagram. Try it in the
[browser example](https://okhp3.github.io/mermaid-diagram-bpmn/browser-cdn-example.html).

## Get a text drawing

The same source and the same layout, drawn in character cells for a terminal,
a chat reply, a log or a code comment.

```typescript
const { text } = await mermaid.render('expense-claim', source, { format: 'ascii' });
console.log(text);
```

Box-drawing characters are the default. For plain 7-bit output, pass
`ascii: { charset: 'ascii' }` in the render options. With `ascii: { maxWidth: 80 }`,
a drawing that is wider than 80 characters becomes a list, one line for each
element and flow.

## Make a PNG without a browser

Mermaid 13 writes its colors as CSS variables, and many converters cannot read those. Ask Mermaid for
plain colors before you render:

```typescript
mermaid.initialize({ startOnLoad: false, output: { cssVariables: false } });
```

The SVG then works in librsvg, which `sharp` uses, in resvg and in LibreOffice. All three were checked on 2027-01-01 with
plugin 0.4.1 and Mermaid 13.0.0. For one drawing, pass
`{ config: { output: { cssVariables: false } } }` to `render` instead. The setting has no effect in front matter or
outside `output`. Leave it out for a page, where the variables let the drawing follow the page's theme.

## What you can rely on

| Property | Detail |
|---|---|
| Same input, same output | Layout is deterministic. No randomness, no clock. |
| No network | The plugin loads nothing at render time |
| Strict mode | Works under Mermaid's default `securityLevel: 'strict'` |
| Accessibility | `accTitle` and `accDescr` become the picture's title and description |
| Theme | Colors come from the active Mermaid theme |

## What to plan for

- The keyword is `process-map`, from version 0.4.0 on. Until 0.3.0 it was `bpmn-beta`, and a BPMN diagram of Mermaid's own has been proposed under that word ([#9252](https://github.com/mermaid-js/mermaid/issues/9252), open on 2026-12-30). Both words still draw here. Once Mermaid ships its own, a text that starts with `bpmn-beta` goes to Mermaid's, whichever is registered first. A [test with a stand-in](../../app/src/lib/__tests__/bpmn-beside-mermaid.test.ts) checks that `process-map` still draws the same beside it. `npx @okhp3/mermaid-diagram-bpmn docs --new-keyword` changes the word in a folder of files. Run it before you write any diagrams for Mermaid's own, because it changes every diagram that starts with `bpmn-beta`.
- Put this plugin's options under `process-map`. The old section `bpmn` still counts here, so a spacing set there for Mermaid's own BPMN diagram would also move the shapes in yours.
- The syntax can still change before a stable release.
- Tools that do not support CSS variables, such as some SVG-to-PNG converters, may draw solid black shapes and no connectors. [Write plain colors](#make-a-png-without-a-browser) for them.

More detail: [`lib/bpmn-plugin/README.md`](../../lib/bpmn-plugin/README.md) and
the [plugin page](https://okhp3.github.io/mermaid-diagram-bpmn/plugin).
