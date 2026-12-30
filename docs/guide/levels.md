# One map, every reader

An executive, a supervisor and a clerk need the same process at different levels of detail. This page shows how to give
each of them a way in, without a second file to keep in step: a small Mermaid map on top, and one `bpmn-beta` text
behind it. The company is made up.

```mermaid
flowchart LR
  accTitle: How a made-up coffee roaster earns its money
  accDescr: Win the customer leads into order to cash, which has five stages. Buy green coffee leads into the shipping stage. Each stage opens its own process.

  subgraph L0["L0: how a coffee roaster earns its money"]
    win["Win the customer"]:::later --> take
    buy["Buy green coffee"]:::later --> ship
    subgraph L1["L1: order to cash"]
      take["Take the order"] --> credit["Check credit"] --> ship["Ship the order"] --> bill["Send the invoice"] --> collect["Collect the payment"]
    end
  end

  click take href "https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=take" "Open the stage" _blank
  click credit href "https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=credit" "Open the stage" _blank
  click ship href "https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=ship" "Open the stage" _blank
  click bill href "https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=bill" "Open the stage" _blank
  click collect href "https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=collect" "Open the stage" _blank
  classDef later stroke-dasharray:5 5
```

A stage opens its own process. A dashed box has no process behind it yet. The map shows the usual path only. What
happens when credit is refused is in the process.

## Pick your level

| Level | You are | Open |
|---|---|---|
| L0 and L1 | On the board, or an executive | The map above |
| L2 | A director, or the owner of the process | [The five stages](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&levels=0) |
| L3 | A manager or supervisor | [Check credit, with a lane for each role](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=credit&levels=0) |
| L4 and L5 | The person who does the work, or trains others | [Review the account, as numbered steps](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=review&levels=1&steps=1) |
| L6 | A developer | [Get the total, down to the system calls](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=total) |

Frameworks number the levels differently. Here a level names the box: open an L2 box and you see its L3 boxes.

## Make one for your process

1. Write the process once, with a sub-process for every box that somebody may want to open. See
   [levels of detail](writing-diagrams.md#levels-of-detail).
2. In the [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground), pick what a reader should see under
   **Show** and **Open**, then choose **Share**. Do this once for each reader.
3. Draw the map as a Mermaid flowchart, with one box for each stage and a `click` line with its link. The map needs no
   plugin, so it draws wherever Mermaid does. Some hosts switch off links in diagrams. Keep the plain links in a table
   below it.
4. Give a box on the map the same name as the sub-process that it opens.

Two things to know before you send the links:

- A link to your own diagram holds its whole text. Anyone with the link can read it. Make a new link after a change,
  because the old one keeps the old text.
- The playground warns when a sub-process can end in different ways and the level above ignores it. See
  [troubleshooting](troubleshooting.md).
