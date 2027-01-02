# A generator and layout checks for Mermaid's own BPMN diagram

Two files for the port described in [mermaid-js/mermaid#9252](https://github.com/mermaid-js/mermaid/issues/9252).
They import nothing, so each one can be copied as it is. The license is MIT.

| File | What it gives |
|---|---|
| [`random-bpmn.ts`](random-bpmn.ts) | `randomBpmn(seed)`: a valid, finished model, its text in the spelling of that spec, and what a parser should find in it |
| [`geometry-checks.ts`](geometry-checks.ts) | `checkDrawing(drawing, options)`: a list of what is wrong with a layout, by rule |
| [`upstream-pack.test.ts`](upstream-pack.test.ts) | How this project tries both, with a planted fault for every rule |

## Use

```ts
const { text, nodes, groups, edges } = randomBpmn(seed);
// Parse `text`. Expect no diagnostic, and the same nodes, groups and edges.
// Lay it out, and pass the result on as centers, corners and points.
expect(checkDrawing(drawing, { expected: { nodes: nodes.map(n => n.id) } })).toEqual([]);
```

A failing seed gives the same diagram every time.

## The rules

| Rule | What must hold | In the spec |
|---|---|---|
| `overlap` | Nodes do not overlap, apart from an event on the border of its activity | yes |
| `attach` | An attached node is centered on its side of the host, or beside it at its gap | yes |
| `attach-lane` | An attached node is in its host's lane, whatever BPMN groups are around them | yes |
| `lane-in-pool` | A lane lies inside its pool | yes |
| `pools-overlap` | Pools do not overlap | yes |
| `edge-through-node` | A flow or message passes through no node other than its ends | yes |
| `message-through-pool` | A message crosses no third pool | yes |
| `finite` | Every coordinate is a number, and every edge has a line | no |
| `missing` | Everything expected is drawn, and so is every `parent` a node or group names | no |
| `lanes-overlap` | Lanes do not overlap | no |
| `node-in-group` | A node or BPMN group lies inside what is around it. An event on the border of its activity may stand out | no |
| `edge-end` | An edge starts and stops on the outline of its ends | no |
| `shared-line` | Two edges do not run on one line, unless they are of one kind and leave the same node or reach the same node | no |

`skip` leaves a rule out, except `finite`, which the others need. Points may form slanted lines or sampled curves.
A `parent` is a pool, a lane or a BPMN group in `groups`.

## What was run

On 2026-12-31 and 2027-01-01, over seeds 0 to 399 (6,482 nodes, 1,551 pools and lanes, 148 groups, and
9,579 flows, messages and associations):

- Every text keeps the grammar table and the clean rules of the spec, by a reader in the test that was written from
  the issue.
- Every process has a start and an end, every step can be reached from a start and gets to an end, and every gateway
  splits or joins.
- This project's parser finds the same model in its own spelling, with no error or warning.
- This project's layout breaks none of the rules. Until 2027-01-01, a message ran through a pool between its ends in 87
  of the 130 drawings with three or more pools. Now it goes around.
- The BPMN branch of [akdkara/mermaid-bpmn](https://github.com/akdkara/mermaid-bpmn/tree/feature/7699_bpmn-diagram), at
  68735c7, reads every text without a diagnostic and finds the same model. Its drawings break none of the rules in the
  spec. In 200 of them, two lines that have nothing to do with each other share a stretch (`shared-line`, not in the spec).

Over seeds 0 to 2,999, 8 drawings of this project also have two edges on one line. The first is seed 924.

## Limits

- The models leave out link, cancel and compensation events, and the contents of sub-processes.
- Labels are not checked. The checks this project uses for itself, in
  [`../support/layout-checks.ts`](../support/layout-checks.ts), do that for its own layout.
- Sampled curves closer than 3 pixels may count as one line, and small curves rounded to whole pixels may be missed.
- The text is always `LR`. The checks do not depend on the direction.
