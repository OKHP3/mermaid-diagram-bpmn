# Embedding the plugin

How to draw `bpmn-beta` diagrams in your own page, site generator or script.
The diagram type is a Mermaid plugin. Mermaid does the hosting, this package
adds the diagram.

## Which version to use

| You have | Use | Status |
|---|---|---|
| Mermaid 13.0.0 | `@okhp3/mermaid-diagram-bpmn` 0.2.0, built from this repository | Release candidate. Not on npm yet. Everything in this guide describes it. |
| Mermaid 12.4.1 | `@okhp3/mermaid-diagram-bpmn@0.1.1` from npm | Published. Older API and older layout. |

A host that bundles its own Mermaid, such as GitHub, GitLab, Notion or
Obsidian, will not draw `bpmn-beta` unless that host loads the plugin. Mermaid
never loads a plugin because diagram text asks for it.

## How a render works

```mermaid
sequenceDiagram
    participant Page as Your page
    participant M as Mermaid 13
    participant P as bpmn-beta plugin
    Page->>M: registerPlugins([bpmnPlugin])
    Page->>M: render(id, text)
    M->>P: detector(text)
    P-->>M: true when the text starts with bpmn-beta
    M->>P: parse(text)
    M->>P: layout(model)
    M->>P: render(model, layout)
    M-->>Page: svg, or text when format is ascii
```

The plugin needs no browser document. It runs in a page, in Node, and in a
worker.

## Install the 0.2.0 candidate

From a checkout of this repository:

```sh
pnpm install --frozen-lockfile
pnpm run plugin:build
pnpm --dir lib/bpmn-plugin pack
```

In your project, with the path to the tarball that the last command printed:

```sh
npm install --save-exact mermaid@13.0.0 /path/to/okhp3-mermaid-diagram-bpmn-0.2.0.tgz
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

## Draw one diagram from a string

```typescript
const { svg } = await mermaid.render('expense-claim', source);
document.querySelector('#target').innerHTML = svg;
```

## Get a text drawing

The same source and the same layout, drawn in character cells for a terminal,
a chat reply, a log or a code comment.

```typescript
const { text } = await mermaid.render('expense-claim', source, { format: 'ascii' });
console.log(text);
```

Box-drawing characters are the default. For plain 7-bit output, pass
`ascii: { charset: 'ascii' }` in the render options.

## What you can rely on

| Property | Detail |
|---|---|
| Same input, same output | Layout is deterministic. No randomness, no clock. |
| No network | The plugin loads nothing at render time |
| Strict mode | Works under Mermaid's default `securityLevel: 'strict'` |
| Accessibility | `accTitle` and `accDescr` become the picture's title and description |
| Theme | Colors come from the active Mermaid theme |

## What to plan for

- The keyword is `bpmn-beta`. A first-party Mermaid BPMN package is planned upstream under the same keyword, and Mermaid gives first-party diagram types priority over plugins. If that package ships, this plugin's keyword may need to change. Any change will be documented here.
- The syntax can still change before a stable release.
- Tools that do not support CSS variables, such as some SVG-to-PNG converters, may draw the picture without its colors. Render through a browser when you need a bitmap.
- Text output does not shrink to a maximum width. A wide process draws wide.

More detail: [`lib/bpmn-plugin/README.md`](../../lib/bpmn-plugin/README.md) and
the [plugin page](https://okhp3.github.io/mermaid-diagram-bpmn/plugin).
