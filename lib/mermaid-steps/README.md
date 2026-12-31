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
Each step leads to the next one unless it says otherwise.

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

Two requests in Mermaid ask for this. [Issue 2395](https://github.com/mermaid-js/mermaid/issues/2395) reports that a screen reader says nothing about how the boxes of a flowchart connect, and one comment there suggests that nested lists would carry the structure better. [Issue 5632](https://github.com/mermaid-js/mermaid/issues/5632) asks for descriptions of every diagram type, and a maintainer asked there that new types stay easy to add.

BPMN for Mermaid already reads its own diagrams as steps ([DEC-035](../../app/docs/decisions.md)). This package shows that the idea isn't tied to BPMN.

## Use it

Put the steps below every diagram that Mermaid draws on a page:

```js
import mermaid from 'mermaid';
import { stepsBelow } from './mermaid-steps/page.js';

await mermaid.registerPlugins([stepsBelow(mermaid)]);
await mermaid.run();
```

Or take the steps of one text, in Node or in a browser:

```js
import { createMermaid } from 'mermaid';
import { readAsSteps, stepsText } from './mermaid-steps/index.js';

const steps = await readAsSteps(createMermaid(), text, { depth: 1 });
console.log(steps ? stepsText(steps) : 'This type has no writer yet.');
```

`depth` says how many levels of groups to open. With `depth: 0`, the example above shows "3. Shipping. 3 steps inside, not shown." A group that the author draws closed (`S@{ view: collapsed }`) is closed in the steps too.

| Function | Gives |
|---|---|
| `readAsSteps(mermaid, text, options)` | The steps as data, or `undefined` for a type without a writer. An error in the text rejects with Mermaid's own message |
| `stepsText(steps)` | Plain text, one line for each step |
| `stepsHtml(steps, prefix)` | HTML with links between the steps. All text is escaped, and only web, mail and relative addresses become links |
| `writers` | One writer for each diagram type. Add yours to the map |
| `writeGraph(boxes, arrows, …)` | The steps of any boxes and arrows, for a writer of another type |

## How it works

`mermaid.prepare(text)` is public in Mermaid 13 and returns the model that Mermaid's own parser made. The writers read that model, so there is no second parser to keep in line and the drawing stays the same, byte for byte. The same text gives the same steps every time. There is no AI in it, and every word that isn't the author's is written in `src/`.

A new type takes one function that turns its model into steps. State diagrams took 43 lines, because the graph writer does the ordering and the sentences.

Three rules carry most of it:

1. **Order follows the arrows.** A step comes after what leads to it, except in a loop, which says "go back to".
2. **A subgraph is a step with steps in it.** If work leaves it and comes back further on, its name becomes a heading instead, as with a lane. Otherwise the reader would jump back and forth.
3. **Nothing is guessed.** A shape gets a word only where Mermaid's own list of shapes has one. A dotted line is mentioned only where the author mixes line styles.

## What it leaves out

- Colors, classes, icons beside words, animations and positions.
- When a participant of a sequence diagram is active.
- Every other diagram type. A nested diagram of such a type is named but not told.
- Other languages. All the words are English.

## What was tested

The tests run every case above, 400 random flowcharts where each arrow has to be told exactly once, and hostile labels. All 1,138 flowchart, swimlane, state and sequence examples in Mermaid's own repository (commit [8816152](https://github.com/mermaid-js/mermaid/tree/88161523)) were read by a script, and no box, message or labeled arrow was lost.

**No person has tried it with a screen reader yet.** Don't take it as proof that a page meets an accessibility standard.

```sh
node --test lib/mermaid-steps/test/*.test.ts
pnpm exec tsc -p lib/mermaid-steps
```
