# Troubleshooting

## Check a diagram

From a checkout of this repository:

```sh
node skills/okhp3-visual-process-modeling/scripts/validate-bpmn-beta.mjs diagram.mmd
```

`BPMN Compliance: PASS` means the structure is sound. Otherwise each issue
names a rule and the element involved.

No checkout? Paste the text into the
[playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground). It shows
parse errors next to the editor.

## Symptoms

```mermaid
flowchart TD
  a{"What do you see?"}
  a -->|"Nothing, or a tiny empty box"| b["The text is not read as bpmn-beta"]
  a -->|"Shapes, but a flow is missing"| c["A flow line was dropped"]
  a -->|"Shapes stacked in one column"| d["Most flows were dropped"]
  a -->|"An error message"| e["See the error table"]
  a -->|"Code instead of a picture"| f["The host has not loaded the plugin"]
  a -->|"Black shapes in an exported image"| g["The converter ignores CSS variables"]
```

| Symptom | Cause | Fix |
|---|---|---|
| Nothing is drawn, or a small empty box | The first line is not `bpmn-beta`, or the text uses another syntax | Make `bpmn-beta` the first line. Compare with the [template](agents.md#template). |
| A flow is missing | A chain (`a --> b --> c`), a missing quote, or an id that is not declared | One flow per line. Check every id against the declarations. |
| Shapes are stacked in one column with no arrows | Every flow line was dropped, usually because all of them are chains or use `->` | Use `-->` and write one flow per line |
| A shape is missing | The declaration has no quotes around the label, or the keyword is not in the syntax | `task t1 "Label"`. See the [element tables](writing-diagrams.md#elements). |
| An element sits outside its lane | It was declared outside the lane's braces | Move the declaration inside `lane ... { }` |
| The page shows the diagram text as code | The host draws Mermaid with its own copy and has not loaded this plugin | This is expected on GitHub, GitLab, Notion and Obsidian. View it in the playground or on a page that registers the plugin. |
| Shapes are solid black in a PNG | The converter does not support CSS variables | Convert through a browser, or take a screenshot |
| `npm install` gives 0.1.1 and `registerPlugins` rejects it | 0.1.1 is for Mermaid 12.4.1 | Build 0.2.0 from this repository. See [Embedding the plugin](embedding.md#install-the-020-candidate). |
| The text drawing is wider than the terminal | Text output does not shrink to fit | Shorten labels or split the process |
| Flows cross more than they should | The layout does not minimize crossings | Reorder the declarations, or the lanes, to follow the main path |

## Parse errors

| Error | Meaning | Fix |
|---|---|---|
| `LANE_OUTSIDE_POOL` | A `lane` block is not inside a `pool` block | Wrap the lanes in a pool |
| `NESTED_LANE` | A lane is declared inside another lane | Lanes go one level deep. Use a second lane beside it. |
| `NESTED_POOL` | A pool is declared inside another pool | Close the first pool before opening the next |
| `MESSAGE_FLOW_INSIDE_BLOCK` | A `~~>` flow is written inside a pool or lane | Move it to the top level, after the pools |
| `UNEXPECTED_CLOSE_BRACE` | A `}` has no matching `{` | Remove it, or add the missing opening line |

## Validator rules

| Rule | Meaning |
|---|---|
| `VR-003` | A flow starts at an id that is not declared |
| `VR-004` | A flow ends at an id that is not declared |
| `VR-005` | An exclusive gateway has fewer than two outgoing flows |
| `VR-006` | An exclusive gateway has an unlabeled path that is not its single default flow |

## Still stuck

Open an issue at
[github.com/OKHP3/mermaid-diagram-bpmn/issues](https://github.com/OKHP3/mermaid-diagram-bpmn/issues)
with the diagram text and what you expected to see.
