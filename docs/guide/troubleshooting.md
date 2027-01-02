# Troubleshooting

## Check a diagram

Paste the text into the
[playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground). It lists
every mistake, takes you to the line, and keeps the last correct drawing while
you type.

From a checkout of this repository:

```sh
node skills/okhp3-visual-process-modeling/scripts/validate-bpmn-beta.mjs diagram.mmd
```

`process-map check: PASS` means that every line was read and the flows can be
drawn. Warnings below it name what a BPMN reader would object to.

With the plugin installed, Mermaid's own command line does the same and also draws:

```sh
npx mermaid render diagram.mmd --format svg --plugin @okhp3/mermaid-diagram-bpmn --warnings > diagram.svg
```

## Symptoms

```mermaid
flowchart TD
  a{"What do you see?"}
  a -->|"An error message"| e["Go to the line it names"]
  a -->|"Code instead of a picture"| f["The host has not loaded the plugin"]
  a -->|"Another diagram type, or a parse error from Mermaid"| b["The first line is not process-map"]
  a -->|"Black shapes in an exported image"| g["The converter ignores CSS variables"]
```

| Symptom | Cause | Fix |
|---|---|---|
| `Line 3: "taks" is not a process-map keyword. Did you mean task?` | A line that the parser cannot read | Correct the line. One run reports every mistake in the file. |
| The page shows the diagram text as code | The host draws Mermaid with its own copy and has not loaded this plugin | Expected on GitHub, GitLab, Notion and Obsidian. View it in the playground or on a page that registers the plugin, or commit the SVG or the text drawing beside the source. |
| An element sits in a lane without a name | It was declared in the pool, outside its lanes | Move the declaration inside `lane ... { }` |
| Shapes are solid black in a PNG | The converter does not support CSS variables | Render with [`output: { cssVariables: false }`](embedding.md#make-a-png-without-a-browser), or convert through a browser |
| `plugin.parse is not a function` | npm installed plugin 0.1.1 next to Mermaid 13 | Install plugin 0.4.1. See [Embedding the plugin](embedding.md#install). |
| A list comes out instead of a text drawing | The drawing is wider than `maxWidth`, or than `--width` | Allow more width, shorten labels, or split the process |
| Flows cross more than they should | The order of declarations decides the order of rows | Declare elements and lanes in the order of the main path |
| The preview still shows the earlier diagram after an edit | The new source has an error, so the workbench keeps the last valid drawing | Switch to **Source** or **Split**, fix the reported line, then check the updated preview |
| A saved draft is missing or storage is unavailable | Recovery drafts live in this browser and can be blocked or exceed the browser storage limit | Download **.mmd** for a durable source copy. **Recover saved work** opens a copy of a listed draft. See the [workbench guide](workbench.md) |

## Errors that stop the drawing

| Error | Meaning | Fix |
|---|---|---|
| `UNKNOWN_STATEMENT` | Not an element and not a flow | See the [element tables](writing-diagrams.md#elements) |
| `UNDEFINED_NODE_REF` | A flow to an id that nothing declares | Declare the element, or correct the id |
| `DUPLICATE_ID` | Two elements have the same id | Rename one |
| `TRIGGER_NOT_ALLOWED` | BPMN does not draw this trigger in this position | See the [trigger table](../../app/docs/dsl-spec.md#31-events) |
| `BOUNDARY_WITHOUT_HOST` | A boundary event that sits on no activity | Add `on` and the id of the activity |
| `UNTERMINATED_LABEL` | A label without its closing quote | Add it |
| `LANE_OUTSIDE_POOL`, `NESTED_LANE`, `NESTED_POOL` | A block where it cannot be | Lanes stand directly in a pool or a sub-process, and pools at the top level |
| `UNCLOSED_BLOCK`, `UNEXPECTED_CLOSE_BRACE` | Braces that do not match | Add or remove one |
| `MESSAGE_FLOW_INSIDE_BLOCK` | A `~~>` flow inside a pool or lane | Move it to the top level, after the pools |
| `INVALID_VIEW` | `@{ }` with something other than a view, or after an id that is not a sub-process or call | Write `id@{ view: collapsed }` or `id@{ view: expanded }` |
| `INVALID_LINK` | A `click` line without an address in quotes, or for data, a note, a pool, a lane or a group | Write `click t1 href "stories.md#t1" "Why this step"`, with the id of an event, an activity or a gateway |

## Warnings that come with a drawing

| Warning | Meaning | Fix |
|---|---|---|
| `LINK_REFUSED` | A link that is not `http`, `https`, `mailto` or relative. The step is drawn without it | Use one of these |
| `CROSS_POOL_SEQUENCE_FLOW` | A sequence flow between two pools | Use `~~>` |
| `MESSAGE_FLOW_SAME_POOL` | A message inside one pool | Use `-->` |
| `MESSAGE_FLOW_ON_EVENT` | A message to an event that cannot receive one | Use `start:message`, `intermediate:message` or `boundary:message` |
| `FLOW_CROSSES_SUBPROCESS` | A sequence flow into the middle of a sub-process | Connect the sub-process itself |
| `BOUNDARY_EVENT_NO_OUTFLOW` | A boundary event that nothing follows | Connect it to the step that handles it |
| `DEFAULT_FLOW_ALONE` | `==>` as the only way out | Use `-->` |
| `DEFAULT_FLOW_TWICE` | Two `==>` out of one element | Keep one, and give the other a label with `-->` |
| `JOIN_NEVER_COMPLETES` | An `and` closes a choice that takes only one path, so it waits forever | Join the paths with `xor` |
| `OUTCOME_NOT_USED` | A sub-process ends in ways with different names, and nothing after it asks which one it was. Shown in the workbench, and by the command `bpmn-check` | Add a decision after the sub-process, or give the ends one name |
| `OUTCOME_NOT_NAMED` | A decision follows a sub-process that ends in several ways, and only some of those ends have a name. Shown in the workbench, and by the command `bpmn-check` | Name each end after the answer it gives |
| `LANE_IN_GROUP` | A lane inside a group. It is drawn outside the group | Put the group inside the lane, or a group in each lane |
| `NOTHING_TO_FOLD` | A `view` of an activity without contents | Give the sub-process a block, or remove the line |
| `FOCUS_NOT_FOUND` | A `focus` that is not the id of a sub-process with contents | Correct the id in front matter |
| `UNLABELED_BRANCH` | A path of a decision without its answer | Add `: "answer"`, or use `==>` for the default |

The [specification](../../app/docs/dsl-spec.md#9-errors-and-warnings) has the full list.

## Still stuck

[Report the problem](https://github.com/OKHP3/mermaid-diagram-bpmn/issues/new?template=diagram-problem.yml)
with the diagram text and what you expected to see, or
[ask how to draw it](https://github.com/OKHP3/mermaid-diagram-bpmn/issues/new?template=process-question.yml).
Issues are public, so change real names first.

## Intake and session handoffs

The **Guided intake** page at `/intake` captures a discovery draft with scope,
roles, known steps, exceptions and open questions. Its download is a focused
process handoff that an agent can use outside the browser. The site does not
run the agent. A returned process bundle or `.mmd` file must be imported and
reviewed before you apply a copy. The `.mmd` file carries diagram source, not
the whole process record.

**Transcript sessions** at `/sessions` keep transcript excerpts, source
revisions and claim-level reviews for a session. They prepare an external-agent
handoff and accept a returned session result. Compare each proposed fact with
its cited source before applying it. Save the complete session separately when
you need to retain its evidence and review history. A queued task or imported
receipt does not mean the browser ran an agent or verified the claims.

If a session result is rejected as stale, it was made for an earlier process
version or source revision. Start a fresh candidate from the current session
instead of applying the old result. See [Capturing a process](process-capture.md)
for the routes and the [workbench guide](workbench.md) for editing and exports.
