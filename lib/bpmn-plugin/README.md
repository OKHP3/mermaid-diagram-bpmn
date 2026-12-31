# @okhp3/mermaid-diagram-bpmn

[![npm version](https://img.shields.io/npm/v/@okhp3/mermaid-diagram-bpmn.svg)](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn)
[![npm downloads](https://img.shields.io/npm/dm/@okhp3/mermaid-diagram-bpmn.svg)](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn)
[![license](https://img.shields.io/npm/l/@okhp3/mermaid-diagram-bpmn.svg)](./README.md#license)

Business process diagrams for [Mermaid](https://mermaid.js.org/), from plain text. Events, tasks,
gateways, sub-processes, pools, lanes and messages in a documented BPMN 2.0 descriptive subset. No XML
and no BPMN runtime.

```
process-map
title Purchase approval

start s1 "Request received"
task:user t1 "Review request"
boundary:timer b1 "2 days" on t1
xor g1 "Approved?"
task:send t2 "Remind manager"
end e1 "Approved"
end e2 "Rejected"

s1 --> t1 --> g1
b1 --> t2 --> t1
g1 --> e1: "yes"
g1 ==> e2: "no"
```

[Try it in the playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground)

## Versions

| This package | Mermaid |
|---|---|
| 0.4.x, 0.3.x and 0.2.x | 13 |
| 0.1.1 | 12.4.1 or earlier. It does **not** work with Mermaid 13, although npm allows that install. |

Since version 0.4.0 a diagram starts with `process-map`. The old first word, `bpmn-beta`, is still read. Version 0.3.0
added folding, sub-processes that open with a click, the process as numbered steps, links from a step to a page, and
lanes inside sub-processes and calls. The [change log](https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/CHANGELOG.md) has the details.

## Use it

```sh
npm install mermaid@13 @okhp3/mermaid-diagram-bpmn
```

Installing the package does not switch it on. Register it once, before you render:

```js
import mermaid from 'mermaid';
import { bpmnPlugin } from '@okhp3/mermaid-diagram-bpmn';

await mermaid.registerPlugins([bpmnPlugin]);
const { svg } = await mermaid.render('my-process', source);
```

It needs no browser. The same code runs in Node, in a worker and in a page.

### In a page that rarely shows a process

The lazy entry is about half a kilobyte. Your bundler puts the rest in a file of its own, which loads with
the first `process-map` diagram.

```js
import { bpmnLazy } from '@okhp3/mermaid-diagram-bpmn/lazy';

await mermaid.registerPlugins([bpmnLazy]);
```

### With script tags

Add the plugin before or after Mermaid's own script. There is nothing to register.

```html
<script src="https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@okhp3/mermaid-diagram-bpmn@0.4.1"></script>
<pre class="mermaid">
process-map
start s1 "Begin"
end e1 "Done"
s1 --> e1
</pre>
```

As a module, `dist/index.mjs` is one file without imports. You can serve a copy of it yourself:

```html
<script type="module">
  import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.esm.min.mjs';
  import { bpmnPlugin } from './bpmn-plugin.mjs';

  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
  await mermaid.registerPlugins([bpmnPlugin]);
  await mermaid.run();
</script>
```

### Let readers open and close sub-processes

Since 0.3.0.

```js
import { bpmnFolding } from '@okhp3/mermaid-diagram-bpmn/folding';

await mermaid.registerPlugins([bpmnPlugin, bpmnFolding]);
await mermaid.run();
```

A folded sub-process opens with a click, Enter or Space, one level at a time. The minus on its corner closes it.
Your text does not change. It works with `mermaid.run()` and `mermaid.mount()`, and with the lazy entry too. The
script tag above brings it along. Set `'process-map': { foldToggle: false }` to switch it off.

### As numbered steps

Since 0.3.0. For a reader who can't see the drawing, or doesn't read BPMN, the same text also gives numbered steps:

```js
import { bpmnSteps, stepsText } from '@okhp3/mermaid-diagram-bpmn/steps';

console.log(stepsText(bpmnSteps(source, { depth: 1 })));
```

The steps use fixed English phrases and your own labels. A folded sub-process is one step, and an open one has its
steps inside. `depth` and `focus` work as they do for the drawing. Groups and the type of a task are left out.
A step with a link carries it as `step.link`, with an address that is safe to follow.

### On the command line, and in CI

Mermaid's own command line loads the package by name:

```sh
npx mermaid render process.mmd --format svg --plugin @okhp3/mermaid-diagram-bpmn > process.svg
npx mermaid render process.mmd --format ascii --plugin @okhp3/mermaid-diagram-bpmn
```

The second command draws the process in characters, for a terminal, a code comment or a pull request. This is
the example from the top of this page:

```text
                        Purchase approval
                 ╭─ user ───────────╮    Approved?
      ( )───────►│  Review request  ├──────►<X>─ yes ─────►(●)
Request received ╰─────────((timer))╯        /           Approved
                         ▲     │     2 days  └─ no ─────┐
                         └─────┼─────────────┐          │
                               │             │          │
                               │     ╭─ send ┴────────╮ │
                               └────►│ Remind manager │ └─►(●)
                                     ╰────────────────╯  Rejected
```

Add `--charset ascii` for plain `+--+` boxes. With `--width 80`, a drawing that is wider than that becomes a
list, one line for each element and flow. `--width 1` always gives the list, which is easy to compare in a diff.

A file with a mistake ends with exit code 1 and says where the mistake is:

```text
process.mmd: Error at line 2, column 1: "taks" is not a process-map keyword. Did you mean task?
2 | taks t1 "Check"
  | ^^^^
```

Add `--warnings` to see where a diagram bends the rules of BPMN, such as a sequence flow between two pools.

`@mermaid-js/plugin-autoload` finds the package too, through the `mermaid` key in its `package.json`.

### In your editor

Any editor that speaks the Language Server Protocol can show mistakes while you type, complete keywords and
ids, rename an element everywhere, and jump to where it is declared. Install Mermaid's language server next
to this package:

```sh
npm install --save-dev @mermaid-js/language-server @okhp3/mermaid-diagram-bpmn
```

Start it with `mermaid-language-server --stdio` and allow plugins, which are off by default:

```json
{ "initializationOptions": { "mermaid": { "plugins": true } } }
```

Add `"markdown": true` next to `plugins` to check the Mermaid fences inside Markdown files too.
[Mermaid's instructions](https://github.com/mermaid-js/mermaid/tree/develop/packages/language-server) have
the settings for Neovim, Helix and VS Code.

For CodeMirror or Monaco in a page of your own, install `@mermaid-js/language-service` and pass the facet in yourself:

```js
import { createLanguageService } from '@mermaid-js/language-service';
import { detector } from '@okhp3/mermaid-diagram-bpmn/detector';
import { language } from '@okhp3/mermaid-diagram-bpmn/language';

const service = createLanguageService({
  facets: [{ type: language.id, id: language.id, detector, facet: language }],
});
```

### Check a folder of diagrams

Since 0.4.0. The package brings a command of its own that reads diagrams without drawing them:

```sh
npx @okhp3/mermaid-diagram-bpmn docs README.md
```

It finds every `process-map` diagram in `.mmd`, `.mermaid` and Markdown files, and prints one line for each problem, with
the file and the line. Besides mistakes in the text, it says when two levels of a process disagree: a sub-process that
can end as "Credit approved" or "Credit refused", in a process that goes on as if there were one answer.

It exits with 1 when there is something to fix, so a pull request can wait for it. Advice on style never fails it, and
with `--errors-only` a warning doesn't either. It can't tell that a yes and a no were swapped. Only somebody who knows
the process can.

## Options

```js
mermaid.initialize({ 'process-map': { rankSpacing: 60 } });
```

| Option | Default | Effect |
|---|---|---|
| `fontSize` | From the theme | Size of element labels in pixels. Shapes scale with it. |
| `rankSpacing` | `36` | Least space between columns |
| `nodeSpacing` | `22` | Least space between rows |
| `useMaxWidth` | `true` | Scale down to the width of the page |
| `depth` | All levels | Since 0.3.0. How many levels of sub-process to draw open. `0` folds them all |
| `focus` | None | Since 0.3.0. ID of a sub-process or call to draw as a page of its own |

Colors come from the Mermaid theme, from the same variables as flowcharts. Every built-in theme works,
`theme: 'auto'` and the hand-drawn look included.

Since 0.4.1, outlines are made darker, or lighter on a dark page, where the theme keeps them faint. To choose their
color, set `clusterBorder` (pools and lanes) or `nodeBorder` (steps) in `themeVariables`. `poolBorder` and `stepBorder`
do the same for process maps alone.

## The language

| Element | Write |
|---|---|
| Events | `start`, `intermediate`, `throw`, `end`, with a trigger such as `start:timer` or `end:message` |
| Events on a task | `boundary:timer b1 "2 days" on t1`, with `non-interrupting` at the end if the task goes on |
| Tasks | `task`, `task:user`, `task:service`, `task:script`, `task:send`, `task:receive`, `task:manual`, `task:rule` |
| Other activities | `subprocess`, `subprocess sp1 "Name" { ... }`, `call`, `call:user` |
| Lanes inside sub-processes and calls | Since 0.3.0. Use `lane` blocks inside the activity for the roles within it |
| Levels of detail | Since 0.3.0. `sp1@{ view: collapsed }` draws a sub-process folded. Its contents stay in the text and are still checked |
| Links | Since 0.3.0. `click t1 href "stories.md#t1" "Why this step"` opens a page from an event, an activity or a gateway, and from its numbered step |
| Repeated work and undoing | A word after the label: `task:user t1 "Check Each Line" parallel`, or `sequential`, `loop`, `compensation` |
| Gateways | `xor`, `and`, `or`, `event-gateway`, `complex` |
| Data and notes | `data`, `store`, `note`, `group g1 "Name" { ... }` |
| Participants | `pool p1 "Name" { lane l1 "Name" { ... } }`, or `pool p1 "Name"` for one whose process is not shown |
| Flows | `-->` sequence, `==>` default, `~~>` message, `---` association, `..>` data. All take `: "label"`. |

The [DSL specification](https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/app/docs/dsl-spec.md) has
every keyword, option, error and warning.

Every line is either understood or reported. Nothing in the text is skipped in silence, so a diagram never
loses a step without telling you.

## Good to know

- This is an independent project. It is not part of Mermaid and not affiliated with OMG.
- It draws BPMN notation. It does not read or write BPMN XML, and it does not run processes.
- The syntax can still change before 1.0.
- Until 0.3.0 a diagram started with `bpmn-beta`. Mermaid may get a BPMN diagram of its own with that word
  ([proposal](https://github.com/mermaid-js/mermaid/issues/9252)), so this package moved to `process-map`. The old
  word is still read, with a warning. `npx @okhp3/mermaid-diagram-bpmn docs --new-keyword` changes it in a folder of
  files. A site that looks for the diagram type has to look for `process-map` instead of `BPMNDiagram`.

## Build from source

```sh
git clone https://github.com/OKHP3/mermaid-diagram-bpmn.git && cd mermaid-diagram-bpmn
pnpm install --frozen-lockfile
pnpm run plugin:build
pnpm --dir lib/bpmn-plugin pack
```

Then, in your project, with the path of that tarball:

```sh
npm install --save-exact mermaid@13.0.0 /path/to/okhp3-mermaid-diagram-bpmn-0.4.1.tgz
```

`MERMAID_VERSION_TARGET` is the Mermaid version that a build was tested with:

```js
import { MERMAID_VERSION_TARGET } from '@okhp3/mermaid-diagram-bpmn';
console.log(MERMAID_VERSION_TARGET); // '13.0.0'
```

## License

MIT © OverKill Hill P³
