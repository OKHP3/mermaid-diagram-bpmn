# One map, every reader

An executive, a supervisor and a clerk need the same process at different levels of detail. This page shows how to give
each of them a way in, without a second file to keep in step: a small Mermaid map on top, and one `process-map` text
behind it. The company is made up.

```mermaid
flowchart LR
  accTitle: How a made-up coffee roaster earns its money
  accDescr: Win the customer and buy green coffee lead into order to cash, which has five stages. Each stage opens its own process.

  subgraph L0["L0: how a coffee roaster earns its money"]
    win["Win the customer"]:::later --> L1
    buy["Buy green coffee"]:::later --> L1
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

The level names the box, not the page: open an L2 box and you see its L3 boxes.

| Level | A box is | In the example | Who reads it | Open |
|---|---|---|---|---|
| L0 | The company's value chain | How a coffee roaster earns its money | Board, executives | The map above |
| L1 | An end-to-end process | Order to cash | Executives, sponsor of the process | The map above |
| L2 | A stage | Check credit | Executives, directors, owner of the process | [The five stages](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&levels=0) |
| L3 | A step in the workflow, in the lane of a role | Review the account | Managers, supervisors | [Check credit](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=credit&levels=0) |
| L4 | A step in one person's task | Add up what's overdue | The person who does it, trainers | [Review the account, as numbered steps](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=review&levels=0&steps=1) |
| L5 | A single action | Leave out disputed invoices | New hires, auditors | [Review the account, with its actions](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=review&levels=1&steps=1) |
| L6 | A system operation | Request open invoices from the ledger | Developers, integration teams | [Get the total](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=total) |

Go below L3 only where somebody will read it. A fold lets one branch go to L6 while its neighbors stop at L3.

The numbers are for people. They are not part of the `process-map` text, because the nesting already says the level and a
typed number would go stale.

## How other frameworks number the same thing

The three guides below agree on L1 to L3. They differ at the top, and from L4 down. APQC's framework starts one number
higher.

| This page | [Signavio](https://www.signavio.com/wiki/process-discovery/business-process-mapping-levels/) | [Advaiya](https://advaiya.com/insights/blogs/bpmn-process-levels-explained-a-practical-guide-to-l1-l5-modeling-for-enterprise-operations) | [Creately](https://creately.com/guides/business-process-mapping-levels/) | [APQC](https://www.apqc.org/sites/default/files/files/PCF%20Collateral/Understanding%20the%20PCF%20Elements%20%20-%20FINAL.pdf) |
|---|---|---|---|---|
| L0 | 0, value chain | Not numbered | Not numbered | 1, category |
| L1 | 1, end-to-end process | L1, process landscape | 1, overview | 2, process group |
| L2 | 2, subprocess | L2, high-level map | 2, process map | 3, process |
| L3 | 3, detailed map | L3, BPMN flow | 3, workflow | 4, activity |
| L4 | 4, work instructions | L4, procedure | 4, process detail | 5, task |
| L5 | 5 to 7, where needed | L4, field by field | 5, work instructions | None |
| L6 | 5 to 7, where needed | L5, technical execution | None | None |

This is our reading of their pages in December 2026, not a mapping that they publish. The APQC column is the loosest. It
sorts work by function, so an end-to-end process such as order to cash cuts across its categories.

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
