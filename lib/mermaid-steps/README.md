# Mermaid steps

A Mermaid diagram in numbered steps, for a reader who can't use the picture. It covers flowcharts, swimlanes, state diagrams and sequence diagrams, it runs on Mermaid 13 as it is, and it has no dependencies.

**Status:** an experiment in this repository. It isn't on npm, and nothing else here uses it yet.

## What a reader gets

This flowchart:

```mermaid
flowchart TD
  A([Order arrives]) --> B{In stock?}
  B -->|Yes| C[Pick and pack]
  B -->|No| D[Order more]
  D --> B
  subgraph S[Shipping]
    C --> E[/Print the label/]
    E --> F[Hand to the courier]
  end
```

reads like this:

```text
Flowchart
Read from top to bottom. When a step doesn’t say where to go, go on to the next one.

1. Order arrives.
2. Decide: In stock? Yes: go to step 3.1. No: go to step 4.
3. Shipping.
  3.1. Pick and pack.
  3.2. Print the label (input or output).
  3.3. Hand to the courier. This path ends here.
4. Order more. Go back to step 2.
```

As HTML it's a list inside a list, and every "go to step 3.1" is a link to that step. Somebody with a screen reader can follow one way out of a decision, come back and follow the other.

## Why it exists

Two open issues in Mermaid describe the gap. [Issue 2395](https://github.com/mermaid-js/mermaid/issues/2395) reports that a screen reader says nothing about how the boxes of a flowchart connect, and one comment there suggests that nested lists would carry the structure better. [Issue 5632](https://github.com/mermaid-js/mermaid/issues/5632) opens the subject for every diagram type and names plain text, HTML and a better SVG as the ways to close it. This package tries the first two. A reply in that issue asks that new types stay easy to add.

BPMN for Mermaid already reads its own diagrams as steps ([DEC-035](../../app/docs/decisions.md)). This package shows that the idea isn't tied to BPMN.

## Use it

The files in `src` are TypeScript that needs no build. A bundler such as Vite takes them as they are, and so does Node from version 22.18. Copy the folder, or point at it.

Put the steps below every diagram that Mermaid draws on a page:

```ts
import mermaid from 'mermaid';
import { stepsBelow } from './mermaid-steps/src/page.ts';

await mermaid.registerPlugins([stepsBelow(mermaid)]);
await mermaid.run();
```

Or take the steps of one text, in Node or in a browser:

```ts
import { createMermaid } from 'mermaid';
import { readAsSteps, stepsText } from './mermaid-steps/src/index.ts';

const steps = await readAsSteps(createMermaid(), 'flowchart LR\n  A --> B', { depth: 1 });
console.log(steps ? stepsText(steps) : 'This type has no writer yet.');
```

`depth` says how many levels of groups to open. With `depth: 0`, step 3 above reads "Shipping. 3 steps inside, not shown. This path ends here." A group that the author draws closed (`S@{ view: collapsed }`) is closed in the steps too.

| Function | Gives |
|---|---|
| `readAsSteps(mermaid, text, options)` | The steps as data, or `undefined` for a type without a writer. An error in the text rejects with Mermaid's own message |
| `stepsText(steps)` | Plain text, one line for each step |
| `stepsHtml(steps, prefix)` | HTML with links between the steps. All text is escaped, and only web, mail and relative addresses become links |
| `writers` | One writer for each diagram type. Add yours to the map |
| `writeGraph(boxes, arrows, options)` | The steps of any boxes and arrows, for a writer of another type |

## How it works

`mermaid.prepare(text)` is public in Mermaid 13 and returns the model that Mermaid's own parser made. The writers read that model, so there is no second parser to keep in line, and the drawing stays the same. The same text gives the same steps every time. There is no AI in it, and every word that isn't the author's is written in `src`.

A new type takes one function that turns its model into steps. State diagrams took 42 lines, because the graph writer does the ordering and the sentences.

Four rules carry most of it:

1. **Order follows the arrows.** A step comes after what leads to it. Only a loop goes back, and it says so. In a state diagram a jump into the middle of a composite state can go back too.
2. **A subgraph is a step with steps in it.** If work leaves it and comes in again further on, its name becomes a heading instead, as with a lane. Otherwise the reader would jump back and forth.
3. **A step is silent only when it leads to the next line** and there is nothing else to say about its arrows.
4. **Very little is inferred.** A shape gets a word only where Mermaid's own list of shapes has one, and a dotted line is mentioned only where the author mixes line styles. The one exception is a dotted message in a sequence diagram: it reads as "replies to" when the other side asked something before it.

## What it leaves out

- Colors, classes, icons beside words, tooltips of links inside a label, animations and positions.
- When a participant of a sequence diagram is active.
- Every other diagram type. A nested diagram of such a type is named but not told.
- Line breaks in a label, which read as a space, and pictures in a label without an `alt` text.
- Sequence numbers that are turned on in the settings and not by `autonumber`, and the menus of participants.
- Other languages. All the words are English.

## What was tested

- **1,500 random flowcharts**, once with labels and once without, with lanes, groups in groups, arrows to groups and every kind of line. Each arrow has to be told where it starts, with its label and the step it leads to, and one that starts at a heading has to be told in the notes. A step may be silent only when the next line is where it leads, and no step may say "go back" without a loop.
- **Mermaid's own examples:** the 1,178 flowcharts, swimlanes, state and sequence diagrams under `e2e/diagrams` at commit [8816152](https://github.com/mermaid-js/mermaid/tree/88161523). Every word that Mermaid draws is looked for in the steps. In 1,172 of them all were there. The other six lack parts of an icon's name, a link's tooltip or an animation number, which are left out on purpose. `test/examples.mjs` repeats this with a copy of that repository.
- **Hostile labels and addresses**, and a page where the drawing changes while its steps are being written. That page is simulated, not a browser.

**Nobody has tried it with a screen reader yet**, so it isn't proof that a page meets an accessibility standard.

```sh
node --test lib/mermaid-steps/test/*.test.ts
pnpm exec tsc -p lib/mermaid-steps
```
