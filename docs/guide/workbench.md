# From a first sketch to a reviewed process

Use [BPMN for Mermaid](https://okhp3.github.io/mermaid-diagram-bpmn/) to draw what people do, test your understanding with them and keep the evidence for the next revision. You can finish a diagram entirely in the browser. An agent is optional. If you use one, you choose which files leave your device.

## Choose a starting point

| What you have | Where to begin | What to keep |
|---|---|---|
| Steps you can already explain | [Workbench in Split view](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=02-gateway&view=split) | Editable `.mmd` source and a picture for review |
| A rough brief, roles or questions | [Guided intake](https://okhp3.github.io/mermaid-diagram-bpmn/intake) | A process bundle with the brief, source and review record |
| Notes where the speaker or exact wording matters | [Transcript sessions](https://okhp3.github.io/mermaid-diagram-bpmn/sessions) | A saved session containing sources, proposed changes and review history |
| A reviewed process narrative (`pns.yaml`) | [Process skills](https://okhp3.github.io/mermaid-diagram-bpmn/skills/okhp3-visual-process-modeling) | Diagram, activity mapping and unresolved omissions |
| A website or tool that already uses Mermaid | [Embedding the plugin](embedding.md) | A compatible host, plugin and a checked diagram |

For an interactive tour choose **Guides → User guide** in the app. Try each diagram, expand its source, then open the matching Workbench example. **Print guide** includes all three diagrams and the agent requests.

## 1. Follow a purchase request

Open [Gateway decision](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=02-gateway&view=split). This fictional example has two possible endings. Trace each path before editing anything.

```mermaid
flowchart LR
  A([Request raised]) --> B[Review request] --> C{Approved?}
  C -->|Yes| D[Issue purchase order] --> E([Order issued])
  C -->|Default, labeled no| F[Notify rejection] --> G([Rejected])
```

This reading aid uses ordinary Mermaid so you can see it on GitHub. The [actual Workbench source](../../app/examples/02-gateway-decision.mmd) uses `process-map`. In the app, a thin circle starts the work, rounded rectangles show tasks, the X in the diamond means one path is taken, and a thick circle marks an ending.

1. Choose **Split** to see source and picture together. On a phone, alternate between **Source** and **Diagram**.
2. Find `task:user t1 "Review Request"`. Change the label to `"Check purchase request"`. Leave `t1` alone. The arrows refer to that ID.
3. Find `g1 ==> t3: "no"`. The double arrow marks a default route. The slash on the drawn connector carries the same meaning. A label alone does not create a default.
4. Confirm that only the yes path leads to an order. Ask the reviewer what a pending request means. If a manager has yet to decide, a rejection may be the wrong outcome. Record the question before adding a waiting rule.
5. Download **.mmd**. Give the reviewer an **SVG** and ask them to point out the first step that differs from actual practice.

**Try a repair.** Change `task:user` to `taks:user`. Choose the reported line to find the error. The canvas may show **Last version without errors** while SVG and text drawing controls are unavailable. Restore `task:user` and check the new picture. Warnings can remain on a diagram that draws. Read them before relying on it.

**Try a warning.** On its own line, add `end e3 "Rejection received"`. The Workbench still draws the process but reports a disconnected event. The diagram shows that someone sent a notification. Who confirmed receipt? Remove the extra event until someone can explain how receipt is known. Drawing an arrow just to clear a warning could introduce a false claim.

**Navigate a large diagram.** Focus the canvas. Use the arrow keys to pan, plus and minus to zoom, and zero to reset. You can also drag, click the canvas and then scroll to zoom, or choose **Fit to view**. In the guide on a phone, use **Fit whole diagram** for an overview and **Enlarge labels** to follow individual arrows.

## 2. Check the rule behind each shape

| What you hear | What to draw | What to ask |
|---|---|---|
| “Approve or reject” | An exclusive gateway, `xor`, with named alternatives | Can anything stay pending? What makes a decision final? |
| “Both jobs must finish” | [Parallel split and join](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=05-parallel&view=split) using `and` | If one fails, who retries it? |
| “We sent it to the supplier” | [Separate pools](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=03-pool-lane&view=split) with a `~~>` message | What proves receipt? Does confirmation travel back? |
| “Remind us after two days” | A [timer on the task](writing-diagrams.md) | Does work continue after the reminder or stop? |
| “Sometimes a person overrides it” | The known role and a documented decision or exception | Who has authority? Where is the evidence? |

The [illustrated syntax guide](writing-diagrams.md) has complete examples. A diagram records your understanding. It cannot enforce a rule or establish that a person approved it.

## 3. Choose a handoff

```mermaid
flowchart TD
  A{What must the reviewer see?}
  A -->|Brief and diagram| I[Guided intake]
  A -->|Source passages for each change| S[Transcript sessions]
  I --> H[Extract handoff and read HANDOFF.md]
  S --> T[Extract handoff and read SESSION-TASK.md]
  H --> B[Agent returns process-bundle.json]
  T --> R[Agent returns session-result.json]
  B --> P[Preview in Review result]
  R --> Q[Review each claim in the original session]
  P --> D{Accurate and supported?}
  Q --> D
  D -->|Yes| K[Apply the reviewed changes and download a copy]
  D -->|No or uncertain| U[Keep the previous version and request clarification]
```

The browser packages work for your agent. Review the files before giving the extracted folder to a tool you trust. A ZIP can include the entire source revision. Remove information the recipient should not see **before** capturing it. Downloading a package does not start an agent.

### A brief with open questions

Choose **Worksheets** beside any step number. Try the interview prompt and
open questions template, then use the readiness checklist and diagram type
picker for one reader question. In the fictional R17 exercise the logs show
when two messages crossed. They leave open who watched the ticket in between.

Choose **Add to brief** for each note or question you want to keep. Unadded
entries disappear when you change briefs, leave intake or reload. Download
the [worksheets](../guided-process-intake.md#process-worksheets) for offline use.

For a whiteboard photo or sketch, open **Use a photo or sketch** in **Process brief**. Give the source a label and copy the legible connections. Put each unclear branch in **Questions to resolve**. Select **Add notes to brief** to keep the text. The image stays in the tab and is excluded from downloads.

1. In **Guided intake**, try **Use purchase starter** with fictional data. For your own brief, describe the trigger, owner, scope, end conditions and evidence. Put missing thresholds in open questions.
2. In **People & steps**, assign owners and check the order of work. Keep exceptions separate from routine steps.
3. In **Agent handoff**, choose **Your agent environment** and **Download agent handoff**. Extract the ZIP, including any hidden skill folders. Open the extracted folder in your agent workspace. **Copy instructions** is available if the agent needs them pasted.
4. Ask the agent to **follow HANDOFF.md and return the review files**. If the view is on hold or another notation fits better, expect an updated bundle with the source unchanged and a question or recommendation. A supported BPMN view also includes a matching diagram.
5. In **Review result** select the returned `process-bundle.json` for the complete brief or `diagram.mmd` to update only the drawing. Check the preview, including questions and provenance. Choose **Apply imported copy** when ready.
6. Check the source diagnostics, outstanding questions and stakeholder review separately. Under **Record a stakeholder review**, enter who reviewed this version and what they actually confirmed. A changed brief or source needs a new review. Choose **Download this version**.

The purchase starter deliberately leaves gaps. A request for clarification can be the correct result. See the [bundle fields and limits](../guided-process-intake.md) for import details.

### A meeting with disputed facts

1. In **Sources**, paste a redacted transcript or import a `.txt`, `.md` or `.vtt` file. Set **Capture state** and choose **Add transcript revision**. Check speaker labels. Leave ambiguous speakers unknown.
2. In **Activations**, choose **Build draft**, **Find gaps** or **Update process**. If you start from a suggestion, choose **Queue this suggestion**. Confirm which source, mappings and brief the handoff includes before selecting **Download session handoff**.
3. Extract the folder. Ask your agent to **follow SESSION-TASK.md for this activation**. Keep the session open or use **Save session** before leaving.
4. Return to the original session. Under **Evidence review**, use **Import agent result** with `session-result.json`. Inspect the preview, then choose **Keep candidate for review**.
5. Compare every proposed fact with the cited passages. Record the reviewer and a note for each decision. Use **Accept fact**, **Reject fact** or **Keep unresolved**. Only a fully accepted candidate can be applied. Use **Create fresh retry** for corrections or stale results.
6. Choose **Apply reviewed candidate** when the accepted changes are ready. Use **Save session** to retain the evidence. In **Process & diagram**, **Download compatible process bundle** gives Guided intake a copy without the source passages and claim reviews.

**Practice review.** Imagine a buyer says “We send the order when the manager signs.” A colleague adds “Next quarter we might allow team leads to sign.” Accept the first statement only as reported current practice, with its citation. Keep the second as a proposal. Ask who can sign today. Neither statement establishes a spending limit.

The session remains in tab memory. Before closing or reloading, save the complete session. Use **Open saved session** to resume. A returned result by itself cannot reconstruct that session. See [session review rules](../transcript-sessions.md).

## 4. Save, recover and share

| Control | What the recipient gets |
|---|---|
| **Copy** | Editable diagram source on the clipboard |
| **.mmd** | An editable text file. Paste its contents into **Source** to resume |
| **SVG** | A scalable picture for a document or a host without the plugin, in the colors of the diagram's own `themeVariables` when it has them |
| **Text** | A text drawing for chat, a terminal or a code comment |
| **Read as steps** | The process as a numbered list, for a reader who doesn't read diagrams or can't see one. **Copy steps** takes it along as text |
| **Share** | A link that can contain the diagram source, and opens at the page and level you are looking at. It omits the intake brief and review evidence |

### Change the colors

1. Choose **Copy** to take the source.
2. Open [Mermaid Theme Builder](https://okhp3.github.io/mermaid-theme-builder/#apply), choose **Paste next diagram**, paste the
   source over the text there and pick a palette. It can't preview a process map, so it shows a note, but the colors
   carry over.
3. Choose **Copy code** there. Then open **Source** here and paste over the text.

The drawing and the **SVG** now use that palette. The colors sit in a header above `process-map`, so they stay with the
`.mmd` file and the shared link. To take only the colors, choose **Copy header** there and paste it above `process-map`.
To go back to the plain look, delete the `%%{init}%%` line, or `theme` and `themeVariables` in the front matter.

### One link for each reader

A process with sub-processes has a page and a level for each reader. Pick them under **Show** and **Open**, or open the
boxes you want in the drawing, then choose **Share**. Every link shows the same text, so there is nothing to keep in step.
For one of the Workbench examples, **Share** gives the address of that example, such as
[`/examples/order-to-cash`](https://okhp3.github.io/mermaid-diagram-bpmn/examples/order-to-cash). In a chat or a post it shows
the whole process, whichever page or level you share. A link from the address bar works too, but previews as the Workbench.
Try it with [Order to cash](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash):

| Reader | Sees | Link |
|---|---|---|
| Executive | The five stages, each one box | [`?example=15-order-to-cash&levels=0`](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&levels=0) |
| Credit supervisor | The credit check, with a lane for each role | [`?example=15-order-to-cash&page=credit`](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=credit) |
| Credit clerk | One task as numbered steps, open down to the actions | [`?example=15-order-to-cash&page=review&levels=1&steps=1`](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash&page=review&levels=1&steps=1) |

`page` is the id of a sub-process, and `levels` says how many levels are open in it. A recipient can still open and close
every box. If you rename the sub-process, the link shows the whole process.

To put a map of the business on top, with a link behind each box, see [One map, every reader](levels.md).

Standalone Workbench edits can put source into the address bar and browser history. Encoded text is readable by anyone who has the URL. For long source or sensitive work, keep a local file and use an appropriate private sharing method. See [Privacy](https://okhp3.github.io/mermaid-diagram-bpmn/privacy).

If you switch examples by accident, use **Undo example change**. In **Recover saved work**, choose **Restore draft** to open a copy. Check the contents before removing an older draft. Local storage can be cleared, disabled or full. Keep your own durable copy.

## 5. Continue with the right tool

- For the steps from interview to reviewed narrative, use [process capture](process-capture.md) and the [three worked examples](https://okhp3.github.io/mermaid-diagram-bpmn/walkthrough).
- For a prompt you can reuse, choose **Ask an agent** in the guide or supply the [agent reference](agents.md) and [task list](agent-tasks.json). Use the task that matches the material you have.
- For an audience without the plugin, share the reviewed SVG or text drawing. Verify that styling preserves decision labels and outcomes. Keep your original source when another editor marks BPMN unsupported.
- For a problem with syntax, recovery or import, use [troubleshooting](troubleshooting.md). Share a small fictional reproduction if you need public help.

### Where the other projects fit

You can finish the exercise here. Use [Diagram Truth](https://overkillhill.com/projects/diagram-truth/) to practice challenging a first draft. The [Skillz catalog](https://github.com/OKHP3/skillz) helps you discover related skills. Use the skills in your downloaded handoff when returning a result to the app. [Mermaid Theme Builder](https://okhp3.github.io/mermaid-theme-builder/) helps you choose a visual style for supported diagrams. Its document editor can leave `process-map` blocks untouched. Review the original in this Workbench or a host with the matching plugin. To see a palette on a process map, follow [Change the colors](#change-the-colors). The Workbench draws in the header's `theme`, such as `forest`, and the colors in its `themeVariables`, written as hex, `rgb()`, `hsl()` or a basic name such as `navy`. When a hand-written header sets only a few colors, Mermaid works out shades for the rest and the Workbench uses plain, readable ones, so the two can differ. Fonts and other settings change nothing here. Mermaid with the plugin reads all of it.
