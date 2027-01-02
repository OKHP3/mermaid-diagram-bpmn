# Decision Log: bpmn-beta

Durable governance log. Decisions are numbered in the order they were captured.  
Statuses: **Accepted** · **Proposed** · **Pending** · **Resolved** · **Superseded**

> **Canonical record:** This document is the single source of truth for project decisions.
> The public About page links here and intentionally does not repeat decision summaries.
> Contributors should update this log whenever a decision or its rationale changes.

---

## DEC-001: Layout engine = coordinate-hint hybrid

**Status:** Superseded by DEC-028 (2026-12-23). Placement is fully automatic. The `@[row,col]`
hints below were never implemented.

Default to row-major auto-placement within lanes; allow optional `@[row,col]` annotation per node to override placement.

**Rationale:** Pure auto-layout produces acceptable results for simple linear and gateway flows. Pool/lane diagrams with cross-lane dependencies benefit from hint-driven placement. A hybrid avoids forcing authors to specify coordinates for every node.

---

## DEC-002: bpmn-js = hard no for v1 runtime

**Status:** Accepted

Implement BPMN shapes from scratch as hand-written SVG. No bpmn-js runtime dependency in v1.

**Rationale:** bpmn-js is a full BPMN editor runtime, not a shape renderer. It brings ~1.5 MB of JavaScript, a different license stack, and design goals (interactive editing, BPMN XML) that conflict with the read-only SVG rendering target. Bundle size, license friction, and the divergent design goals all point to a clean hand-written renderer.

---

## DEC-003: Header keyword = `bpmn-beta`

**Status:** Superseded by DEC-039 (0.4.0)

The DSL detection keyword is `bpmn-beta`. The word `beta` belongs only in the first line of a diagram source file, and nowhere else in the project name, URLs, or documentation.

**Rationale:** Calling the project "BPMN for Mermaid beta" would couple the public project name to a stability qualifier that may become stale. The `bpmn-beta` header is a Mermaid convention (cf. `%%{init}%%` directives) and signals experimental status to tooling without marking the project name permanently.

---

## DEC-004: aria-roledescription key = `BPMNDiagram`

**Status:** Superseded by DEC-039: the key is `process-map` (0.4.0)

`DETECTOR_KEY = 'BPMNDiagram'` is used as both the Mermaid detector key and the ARIA `aria-roledescription` value on the SVG root element.

---

## DEC-005: GitHub issue #7699 verification

**Status:** Resolved (2026-05-05)

Issue #7699 is real, filed 2026-05-02 by Andreas Emrich (DFKI), status Triage, no PR yet. Related forthcoming paper: Emrich, A., Hollax, J. (2025). "Domain-Specific Languages for Business Process Modeling: Mermaid Diagrams for BPMN", DFKI. Author has stated intent to implement.

**Strategic implication:** See DEC-012.

---

## DEC-011: Project slug = `mermaid-diagram-bpmn`

**Status:** Accepted

`mermaid-diagram-bpmn` is the durable Replit and GitHub project slug. This partially resolves earlier naming debates (DEC-006 and DEC-007).

---

## DEC-012: Engagement strategy for Mermaid issue #7699

**Status:** Executed (2026-08-05)

Engage on #7699 publicly within 7 days of prototype stabilization. Frame `bpmn-beta` as a complementary readable alternative to the Emrich proposal, not a competing fork. Offer the prototype URL, the DSL spec, and the comparison framing. Do not adopt the Emrich syntax. Do not propose merging the two efforts before syntax disagreements are surfaced.

**Rationale:** The prototype is the differentiator. Emrich has academic weight but not running code. Public, generous, direct: "I built a different DSL approach because I prioritize readability; here it is, what do you think?" Mermaid maintainers and the community get to weigh in on syntax tradeoffs before either implementation is locked.

**Execution record:** Comment posted 2026-08-05.
- URL: https://github.com/mermaid-js/mermaid/issues/7699#issuecomment-5196155299
- Content: introduced `@okhp3/mermaid-diagram-bpmn@0.1.0`, linked live demo and GitHub repo, side-by-side syntax comparison vs the Emrich proposal, referenced `mermaid@11.4.1` integration test (16 assertions), cited arXiv 2507.11356 (Brissard, Cuppens, Zouaq) on conciseness and LLM process modeling quality, asked three open questions on maintainer appetite before committing to Langium grammar.
- Next action: await maintainer response; do not follow up unless addressed directly. Use any response to inform DEC-013 (Langium vs. hand-written parser decision).

**Follow-on outreach — issues #2623 and #660:** Comments also posted 2026-08-05 to the two earlier BPMN request issues.
- #2623 (opened ~2022 — "BPMN support", motivated by Mermaid rendering in Notion): https://github.com/mermaid-js/mermaid/issues/2623#issuecomment-5198000488 — introduced prototype, linked live demo and repo, noted Notion distribution angle, asked same open questions on distribution path and maintainer appetite.
- #660 (original 2018 BPMN request): https://github.com/mermaid-js/mermaid/issues/660#issuecomment-5198000626 — brief pointer acknowledging age of issue, linking current prototype and live playground.

---

## DEC-013: Parser strategy = hand-written prototype → Langium plugin

**Status:** Superseded by DEC-025 (2026-10-22). The proposal below is retained
as historical context and does not authorize a parser migration.

Keep the hand-written line parser as the prototype/playground engine for DSL iteration. Port to Langium when packaging for npm publication. Add a parity test corpus asserting both parsers produce equivalent ASTs for the canonical example set.

**Rationale:** The hand-written parser is faster to iterate during DSL design. Langium is required only for upstream PR acceptance (JISON is deprecated in Mermaid). Treating them as serial rather than parallel concerns avoids paying Langium tax during the volatile DSL phase.

---

## DEC-014: Pools/lanes implementation timing

**Status:** Pending (target: 2026-05-19)

**Question:** Ship pools/lanes before LinkedIn announce, or announce v0.1 as linear-only with pools/lanes on roadmap?

**Recommendation:** Ship pools/lanes first if achievable in 2–4 weeks of evening hours. Without them, the prototype cannot honestly claim Descriptive Conformance subset coverage and the Mermaid community will flag it within a day.

---

## DEC-018: GitHub Pages as canonical public playground URL

**Status:** Accepted (2026-05-07)

Deploy the React playground from `artifacts/mermaid-diagram-bpmn` to GitHub Pages at `https://okhp3.github.io/mermaid-diagram-bpmn/`. The Replit app is the development/authoring environment. GitHub Pages is the shareable public demo URL.

**Rationale:** GitHub Pages is free, fast, and trusted by the open-source community. It also anchors the project visibly in the GitHub ecosystem, which is the primary target audience for a Mermaid contribution proposal.

---

## DEC-019: No inline `style` props on SVG shapes

**Status:** Accepted

All colors, stroke widths, and fills are expressed via `bpmn-*` CSS class names. The `getStyles(BpmnThemeOptions)` function emits a single `<style>` block injected into SVG `<defs>`. Theme changes require only changing the options object, not the renderer.

---

## DEC-021: `docs/version-checklist.md` is authoritative for version numbering

**Status:** Accepted (2026-08-04)

`docs/version-checklist.md` is the single authoritative source for version
numbers and completion criteria across this project. `app/docs/roadmap.md`
previously maintained a conflicting v0.0.x / v0.1.0 scheme that diverged from
the V0.x numbering in the checklist. As of this decision, `app/docs/roadmap.md`
has been rewritten to reference V0.x numbers exclusively and defers all
completion criteria to `docs/version-checklist.md`.

**Rationale:** The two schemes described the same milestones under different
labels with no cross-reference, making it impossible to determine which version
a given commit belonged to. The checklist explicitly states "When this file and
other files disagree, this file wins." Adopting that as a project-wide rule ends
the ambiguity and prevents further drift.

**How to apply:** When adding a new milestone to `app/docs/roadmap.md`, assign
the V0.x number from `docs/version-checklist.md`. Do not introduce a parallel
version scheme in roadmap, changelog, or UI copy.

---

## DEC-020: `experimental` flag on BpmnExample entries

**Status:** Superseded by DEC-028 (2026-12-23). The layout limitations it warned about are gone, and so are the flag, the badge and the callout.

The `BpmnExample` interface carries an optional `experimental?: boolean` field. Examples marked experimental display a flask badge in the Playground tab selector and a warning callout explaining known layout limitations. This lets pool/lane examples live in the live selector without misleading users about rendering quality.

---

## DEC-022: Privacy-respecting analytics — keep dormant

**Status:** Accepted (2026-08-21)

The production analytics endpoint (`VITE_ANALYTICS_ENDPOINT`) is intentionally left unset. Analytics infrastructure remains in the codebase but is fully dormant: every tracking call is a no-op until an operator supplies the build variable.

**What GoatCounter would measure (if activated):**
- Count of successful SVG exports from the Playground (`playground-export-svg`)
- Count of plugin install-command copies (`plugin-copy`)
- Count of successful BP-SKILL suite ZIP downloads (`suite-download`)
- Count of successful context-layer starter-pack ZIP downloads (`starter-pack-download`)

These four counts would answer: "Are exports and downloads being used at all, and which one is most popular?" They would inform feature investment priority between the playground, plugin, and downloadable packs.

**What GoatCounter would NOT measure:**
- Unique visitors, sessions, or retention
- Page views, navigation paths, or time-on-site
- Search terms, referrers, or any external-site behaviour
- Any personal identifiers, IP addresses, or device fingerprints
- Anything beyond the four named actions above

**Why dormant is the right call now:**
The four events are narrow enough that, before the project has an audience, the counts would be statistically meaningless and would not change any decision. Activating analytics before there is a baseline question — "are people using X enough to justify Y investment?" — adds operational overhead (account maintenance, privacy-notice accuracy checks) for no return. The infrastructure should be activated only when a specific, named product question cannot be answered any other way.

**How to activate later:**
1. Create a free GoatCounter account at https://www.goatcounter.com/.
2. Add the `/count` endpoint as the GitHub Actions repository secret `VITE_ANALYTICS_ENDPOINT`.
3. Verify the four event names appear in GoatCounter within one production deploy cycle.
4. Update this entry's status to Accepted (activated) and record the activation date.

**Alternatives considered:**
- Enable now: rejected — no baseline question, cost not justified.
- Remove the infrastructure: not chosen — the implementation is already written, tested, and documented; removal would lose zero-PII tracking capability that may become useful. Revisit if the infrastructure becomes a maintenance burden.


---

## DEC-025: External parser retained; core parser follows current upstream direction

**Status:** Accepted (2026-10-22 documentation reconciliation)

Keep the existing parser, public `bpmn-beta` keyword, and `BPMNDiagram` detector
id for the published external plugin. Packaging does not require Langium, and
the current Mermaid guide targets Chevrotain for new core diagrams. DEC-013's
Langium premise is superseded; no parser rewrite is authorized by this record.

Coordinate through the existing #8160/#7699 work before proposing a separate
core implementation or choosing its syntax. The existing external-plugin path
remains the supported project direction. An upstream guide or approved issue
does not establish acceptance of this repository.

**Evidence:** [October 22 compliance audit](../../docs/external-review/2026-10-22-mermaid-compliance-closeout.md),
[Mermaid contribution guide](https://mermaid.ai/open-source/community/new-diagram.html),
and [upstream tracker #8160](https://github.com/mermaid-js/mermaid/issues/8160).
The current runtime target remains Mermaid 11.17.2; Mermaid 12 guidance does
not establish runtime compatibility. Theme cache isolation and the remaining
core checklist must be reviewed if core work is separately approved.

---

## DEC-026: Complete the descriptive element set

**Status:** Accepted (2026-12-23)

The parser and the renderer cover the elements of the BPMN 2.0.2 Descriptive Conformance Sub-Class
(table 2.1), plus the events and gateways that people expect beside them:

- Triggers on start, intermediate and end events, throwing intermediate events, and boundary events,
  both interrupting and non-interrupting.
- Manual and business rule tasks, call activities, and expanded sub-processes.
- Event-based and complex gateways.
- Data objects, data inputs and outputs, collections, data stores, and groups.
- Directed associations, and message flows to or from a whole pool.

**Rationale:** PRD goal 1 is the Descriptive sub-class, but the PRD also listed data objects, stores and
groups as v1 non-goals, and message and timer events were missing. Both cannot hold. Several of these
elements were worse than missing: `task:manual` and `note` lines parsed and then drew without their
notation. Boundary events are not in the Descriptive sub-class. They are here because a timeout or an
error on a task is among the first things a real process needs.

**Still out of scope:** event sub-processes, transactions, loop and multi-instance markers, nested
lanes, BPMN XML and execution semantics.

**Consequence:** The public claim does not change. It is "a documented BPMN 2.0 descriptive subset".
This is not a conformance claim: BPMN conformance also covers attributes and interchange that a drawing
does not have.

---

## DEC-027: Read both spellings of `bpmn-beta`

**Status:** Accepted (2026-12-23)

Mermaid issue #9252 (opened 2026-11-12, open as of 2026-12-23) proposes a first-party
`@mermaid-js/diagram-bpmn` with the same `bpmn-beta` keyword and another spelling: `start message s1`,
`user task t1`, indentation instead of braces, `-.->` for messages. No maintainer decision was visible.

This parser reads both. Both give the same model, and a test holds them to that. This project's files,
documentation and skills keep the spelling in sections 3 to 5 of the [DSL specification](./dsl-spec.md).

**Rationale:** Two readers of one keyword that reject each other's files would harm every author. Reading
both costs little, and a file written for the other one keeps working here whatever Mermaid decides.

**Consequence if Mermaid ships its own:** A first-party diagram takes precedence over an external one with
the same type. Jamie Hill has therefore [told the authors of the proposal](https://github.com/mermaid-js/mermaid/issues/9252#issuecomment-8021898901)
(2026-12-24) that this plugin moves to another keyword and id before theirs ships, and that the change will be
documented for anyone who has both. The name is `process-map` (DEC-039).

**Not decided here:** Whether to offer this implementation upstream. That is a conversation to have on the
existing issues, not a claim to make in this repository.

---

## DEC-028: Report, never drop. One scene, two outputs

**Status:** Accepted (2026-12-23)

1. **The parser reports every line it does not understand.** Before this, unknown lines were skipped. A
   misspelled `taks` or a single-dash arrow removed a step or a flow from the drawing with no message, and a
   test fixture in this repository had such a line without anyone noticing. A diagram that quietly loses a
   step is worse than one that does not draw.
2. **Mistakes in BPMN are warnings, mistakes in the text are errors.** A sequence flow between two pools is
   drawn and reported. A flow to an id that does not exist cannot be drawn, so it stops the drawing.
3. **One scene.** `bpmn-scene.ts` decides what each element looks like. The Mermaid adapter and the workbench
   both draw that scene, so they cannot disagree. They used to have separate drawing code, and they had
   drifted apart.
4. **One layout.** All pools and lanes share one column grid, so time reads left to right across the whole
   diagram. Connectors are orthogonal and are routed around shapes. Labels wrap and make room for
   themselves. The layout is a pure function: the same source always gives the same drawing. The search for
   connector paths stops at the host's work limit (`limits.maxLayoutWork`). Connectors that are left take a
   plain path through the channels between shapes, so a very large diagram gets less tidy, never stuck.
5. **Advice has to be right.** Errors and warnings come from one function that the plugin, the editor facet
   and the workbench share. Only the workbench adds advice on style, and the canonical examples get none.
   It used to call a join gateway and a pool without lanes mistakes, on four of the ten examples there were.
   Both are ordinary BPMN. A rule that fires on a correct diagram teaches authors to ignore the others.

**Rationale for writing the layout here:** Mermaid's `swimlane` layout is not a public contract for external
plugins yet, and a dependency such as ELK would add far more code than this file. `AGENTS.md` also rules out
new dependencies without a request.

**Consequence:** Sources that used to render with silent losses now fail with a message. That is a breaking
change for files that relied on it, and the reason for the next minor version.

---

## DEC-029: Text output is the drawing, with a list as the fallback

**Status:** Accepted (2026-12-23)

`mermaid render --format ascii` draws the process in character cells. Where the drawing is wider than the
reader asked for (`--width`), or too large to read, it prints the list that this format gave before: one line
for each element and one for each flow.

- The drawing starts from the finished pixel layout. Every "this is left of that" becomes a rule, and the
  smallest whole numbers that satisfy all rules are the cells. The two drawings therefore have the same
  arrangement, and text needs no layout of its own.
- The type of a task stands on its border (`╭─ user ─╮`), events and gateways are signs such as `(timer)` and
  `<X>`, and `--charset ascii` replaces the line characters with `+-|`.
- Names are printed whole. Tests hold this for every element of 600 random diagrams.
- The first line is the `title`. Without one it is the `accTitle`, which a reader of plain text could not get
  any other way.

**Rationale:** Mermaid's own diagrams draw in this format, so a list was a surprise. A picture that survives in
a commit message, a code comment or a chat is also the shortest way to show what the text describes. The idea
of drawing BPMN in this format came with pull request #126. The list stays because it is better for a diff and
for a screen reader, and `--width 1` always gives it.

**Not a compatibility promise:** The characters and distances can change in any version. Compare the source,
or the list, not the drawing.

---

## DEC-030: Markers on activities, and calls that say what they run

**Status:** Accepted (2026-12-23)

A word after the label of a task, sub-process or call adds a marker: `loop`, `parallel`, `sequential` or
`compensation`. A call can have contents, and `call:task`, `call:user`, `call:manual`, `call:script` and
`call:rule` run a single task that is defined elsewhere. A plain `call` now shows the plus that BPMN asks for.

1. **Why now.** Loops and repeated work were on the list of things left out. They are not extras: the Analytic
   sub-class requires both (BPMN 2.0.2, table 2.2). "Do this for each item" is also the most common sentence
   in a written procedure that the language could not say.
2. **Words after the label,** as `non-interrupting` already is on a boundary event. A second type such as
   `task:user:loop` would mix what a task is with how often it runs.
3. **`parallel` and `sequential`, not `multi-instance`.** The words say what happens. One of them, or `loop`, is
   allowed at a time, as in the standard.
4. **A compensation activity stands outside the flow** (10.7.1). A sequence flow to or from it is a warning, and
   the drawing puts it where the next step after its boundary event would be.
5. **No condition, count or collection.** A drawing has no place for them. Put them in the label or in a note.

**Consequence:** `call` looks different from before, and `loop`, `parallel`, `sequential` and `compensation` after a
label used to be an error. No valid file changes its meaning. The proposal for Mermaid itself
([#9252](https://github.com/mermaid-js/mermaid/issues/9252)) has no syntax for these markers yet.

---

## DEC-031: Measured on models that others wrote

**Status:** Accepted (2026-12-23)

The 22 reference models of the BPMN Model Interchange Working Group are test fixtures. Each is written in
`bpmn-beta` and compared with a separate count of the shapes and connectors in its published XML
([coverage page](./conformance.md)).

**Rationale:** The examples in this repository show what the language can say, because whoever wrote them knew
its limits. Models from outside show what it cannot. On the first run they found five defects that 1,556 tests
and 54,000 random diagrams had not: a message from inside a sub-process to a whole pool was not drawn at all, a
call had no plus, the plus of a sub-process could disappear behind a boundary event, data outside the lanes got
a nameless lane of its own, and a long word broke in the middle instead of at its hyphen. They also showed that
loops and repeated work were missing, which led to DEC-030.

**What this is not:** a conformance claim, or a result in the working group's own tests. Those compare BPMN XML,
which this project neither reads nor writes. Three models need event sub-processes, and one needs vertical
pools. The fixtures say so, and those gaps stay open.

_Update, 2027-01-02: since DEC-037 a skill script reads and writes BPMN XML. The plugin does not._

---

## DEC-032: Four repositories, one owner for everything in them

**Status:** Accepted (2026-12-23)

`mermaid-diagram-bpmn`, `mermaid-theme-builder`, `skillz` and `first-diagram-is-a-liar` stay separate. What
changes is that nothing is maintained in two of them.

1. **A skill is edited in the repository that can prove it wrong.** The process skills need the `bpmn-beta`
   parser, so they belong here. The styling skills need the theme code, so they belong in Theme Builder. The
   `origin` field of each skill names that repository, and `docs/skill-ownership.md` has the list.
2. **Everywhere else it is an exact copy.** What a catalog needs, such as `origin` or `in_scope`, is written at
   the source. A copy that differs is then a mistake, and a script can find it: `check-skill-mirror.mjs` here,
   and the ledger proposed in OKHP3/skillz#352 for all four repositories.
3. **Code crosses a repository only as a published package.** Theme Builder draws `bpmn-beta` with the npm
   package of this plugin, not with a copy of its source.
4. **First Diagram is a finished publication.** It keeps its address and its license.

**Why not one repository.** The two apps share almost no code: 2 identical source files. One repository would
break 299 links on the website to the four repositories and 245 to their pages, because GitHub redirects
neither after a merge, and npm's trusted publishing is bound to this repository. A failing check in one
project would hold up the others.

**Why not leave it as it was.** 27 skill folders in Skillz had a twin in the repository of the app they belong
to. Without counting line endings, every pair differed, and 19 of the pairs carried the same version number.
Someone who installed a skill could not know which one they had.

**What would change this:** Mermaid ships its own BPMN diagram, or the two apps start to share real code. In
either case the playground can move into Theme Builder.

---

## DEC-033: One text, folded to the level a reader needs

**Status:** Accepted (2026-12-28)

A sub-process or call with contents can be drawn folded: `credit@{ view: collapsed }`. The option `depth` folds
by level and `focus` draws one sub-process as a page. A sub-process can have lanes of its own.

**Rationale:** Process documentation is written in levels, whatever a framework calls them. An executive reads
the stages of order to cash, a manager reads the workflow of one stage, and a clerk reads the steps of one task.
In separate files those levels drift apart. As sub-processes in one text they cannot, and folding decides only
what is drawn. `15-order-to-cash.mmd` is the test case: all levels open in one picture are 5,300 pixels wide,
the stages 1,208.

1. **An exception to a rule of this repository.** Flowchart metadata was not to become `bpmn-beta` syntax,
   because names, types and shapes have a spelling here and would get a second one. Folding had none. Mermaid 13
   folds a flowchart subgraph with this statement, and a click that opens it is proposed on top of that
   ([#9593](https://github.com/mermaid-js/mermaid/pull/9593)). A word of our own would cut this diagram off from
   both. The parser accepts `view` and nothing else in `@{ }`, and reports the rest.
2. **Folding is a step between the parser and the layout** (`bpmn-fold.ts`). It makes a smaller model. The parser,
   the validator and the editor always see the whole text, so a mistake in a folded level is still reported.
   A diagram that folds nothing goes through untouched and draws as before.
3. **The text comes before the option.** `view` is about one sub-process and `depth` about all of them, so the
   closer word wins. In the playground a reader who picks a level overrides both.
4. **Lanes in a sub-process.** In BPMN's model any container of flow elements can have a lane set, and a
   sub-process is one (10.8). Practitioners still disagree on whether to draw lanes there, because lanes are
   usually seen in pools. Without them a stage could not say who does what. On a page of its own the sub-process
   is drawn as a pool with its name, the familiar picture.
5. **What a page leaves out.** Messages and associations from inside a sub-process to elements outside it are not
   on its page. They are on the page around it, at the border of the folded sub-process.

**What this is not:** a click. The drawing carries what a click needs. Opening a sub-process in the page came
later, with DEC-034.

**Consequence:** two things that were errors now draw, and no valid file changes. The proposal for Mermaid itself
([#9252](https://github.com/mermaid-js/mermaid/issues/9252)) lets only pools, lanes and groups hold elements, so
these files do not draw there yet.

---

## DEC-034: A reader opens and closes a sub-process in the page

**Status:** Accepted (2026-12-29)

A folded sub-process or call opens with a click, Enter or Space, and a minus on the corner of an open one closes
it. It is on wherever `bpmnFolding` is registered. `foldToggle: false` switches it off.

**Rationale:** A folded box that does not open is a dead end. We ask Mermaid for the same behavior in flowcharts
([#5508](https://github.com/mermaid-js/mermaid/issues/5508),
[#9593](https://github.com/mermaid-js/mermaid/pull/9593)), so this project has to live with it first.

1. **An extension of its own.** Mermaid's diagram plugins make a picture and never meet the page. An extension
   does. It has its own entry of under 2 kB, `/folding`, so a page can use it with the lazy entry, and a command
   line or a server does not carry it. The script tag registers both.
2. **A click writes the author's statement.** It adds `id@{ view: expanded }` to the text that is drawn and asks
   Mermaid to draw it again, as #9593 does for flowcharts. There is one meaning of folding, whoever asks for it.
   The source in the page and in the editor stays as it was.
3. **One level at a time.** Opening a sub-process leaves its neighbors alone, and what is folded inside it stays
   folded. Closing and opening it again brings back what was open inside.
4. **The whole folded box is the button, but only the minus of an open one.** A click among the steps of an open
   sub-process should not close it. The minus stands on the corner, in the margin that names and contents keep free.
5. **For everyone.** Each control is a button with a name and an expanded or collapsed state, the keyboard stays at
   the control after the drawing changes, and a frame shows where it is.
6. **Clicks during a drawing count.** They are kept and drawn next, so a fast reader loses none.
7. **The marks are ours.** The plugin writes the classes `bpmn-folded` and `bpmn-unfolded` on what can open.
   BPMN text has no classes of its own, so nothing an author writes can be mistaken for them.

**What this is not:** a sub-process in a BPMN diagram that stands inside another Mermaid diagram does not open.
Mermaid has no way to draw the inner one again. `mermaid.render()` returns a picture, which does not open either.
Use `run()` or `mount()`.

**Consequence:** if Mermaid's own interactions learn to fold other diagrams, this extension gives way to them.

---

## DEC-035: The same text also reads as numbered steps

**Status:** Accepted (2026-12-29)

A process can be read as numbered steps as well as a drawing: in the playground with **Read as steps**, and from
the package with `bpmnSteps()` in the new entry `/steps`.

**Rationale:** A diagram is for people who can see it and know its shapes. A clerk who has to do the work, and a
reader with a screen reader, get little from the picture. A second document for them drifts away from the drawing.
Written from the same text, it cannot.

1. **Fixed phrases and the author's labels, nothing else.** No model writes a word of it. The same text gives the
   same steps, and a wrong step can only come from a wrong diagram or a wrong phrase in `bpmn-steps.ts`.
2. **The level of detail of the drawing.** The steps are written from the store that `fold` makes for the layout.
   A folded sub-process is one step that says how many are inside. An open one has its steps inside, as 3.1, 3.2.
3. **Every element and path, and only what the path does not say itself.** A step that leads to the next line says
   nothing. Any other way is named: "Go back to step 2". Unnamed elements that only pass the work on have no line.
   Tests check this on every example and on random diagrams, at several levels.
4. **Joins come after what they wait for.** The order follows the paths, not the source and not the picture.
5. **A mention of a step is a link in the page**, and the numbers are text, so what is said aloud, copied or
   printed names the same step.
6. **An entry of its own.** A page that only draws does not carry it, and it carries no layout code.

**Left out:** groups, and the type of a task. Languages other than English. The picture's own description stays the
author's `accDescr`, because a whole process is too long for it.

**Consequence:** a new kind of element or flow is not done until it has its phrase.

---

## DEC-036: The record keeps the story behind a step

**Status:** Accepted (2026-12-29)

A process record can hold what people told about why a step is the way it is, in the optional section `step_stories`.
`generate-story-page.mjs` writes a page that shows each step with its rules, checks, exceptions and stories.

**Rationale:** A diagram shows what happens. Rules, controls and owners can be written down beside it, and process
suites do that. Why a step is the way it is usually lives in the head of the person who does it. The skills already
interview that person, but the record had no place for the answer: a rule's `rationale` was a policy number.

1. **In the record, not in the diagram.** The diagram text stays short and readable. The step's id joins the two.
2. **A role, a date and a permission, or no story.** `quote` passes on the words and `summary` a summary the teller
   agreed to. Anything else is an error, and the page leaves it out. A story without permission belongs in the
   interview notes, because the record is passed on.
3. **Optional and unscored.** Old records stay valid and keep their score. Points for stories would invite made-up ones.
4. **A step without a story says so.** The gap is the next question to ask.
5. **The address of a step is its id.** `#act-003` still leads to the same step when it becomes step 5.
6. **Text is shown as it was written.** Nothing in a record is read as Markdown or HTML on the page.

**Left out:** links from the shapes of a diagram and from its numbered steps to this page. They need a new statement in
the language (DEC-038). The version comparison does not compare stories.

---

## DEC-037: A skill opens and saves BPMN 2.0 files

**Status:** Accepted (2026-12-29)

`bpmn-exchange.mjs` in `okhp3-visual-process-modeling` turns a BPMN 2.0 XML file into `bpmn-beta` text, and text into
such a file. This replaces the rule that BPMN XML is out of scope for v1. The plugin, the npm package and the site
still have none.

**Rationale:** XML was kept out so that the plugin stays small and the language readable. Both reasons still hold. But a
process that lives in another tool could not be brought in, and a diagram could not leave. An agent that was asked for
a file had to write the XML itself, and could not know what it got wrong.

1. **Outside the plugin.** The code is in `app/src/lib/exchange/`, and only the script uses it. Exchange is work for an
   agent or a person at a command line, and a page that draws need not carry it.
2. **The plugin's own parser and layout.** A saved file opens with the picture that Mermaid draws, with calls folded. That is why the
   script is JavaScript: another language would need a second parser and a second layout.
3. **One generated file.** A skill has to work without this repository. `check:generated` fails when the file is
   older than its sources or was edited by hand.
4. **Nothing is dropped in silence.** Every element of the BPMN namespace is in the text or counted in the report, also
   one the script does not know. Descriptions are in the report in full, for the narrative.
5. **A file is untrusted.** The reader refuses document types and entities, so nothing outside the file is read. It
   takes no network, and replaces a file only with `--force`.
6. **No bpmn-js and no bpmn-moddle.** The reader and the writer are ours, as the renderer is.

**Measured:** on the files of the BPMN MIWG test suite at commit `4d7d9ff`, 1,002 of 1,010 were converted. Four are
empty and four are not valid XML. All 1,002 come back as the same process, and what was written for them is valid
against the BPMN 2.0 schema. bpmn-moddle reads every one without a warning. This is not a result in the working group's own tests.

**Tried in editors (2027-01-02):** the 16 examples and 60 random diagrams were opened in bpmn-js 18.33.1, the editor of bpmn.io
and the base of Camunda Modeler, saved there and read back. That led to three changes. The process of a call has a drawing of its
own, because bpmn-js draws nothing inside the frame of a call and saves the file without those places. What such a tool
saved without its place is kept and reported when the file is ours. Names stand beside their connectors, because other tools draw the line
through them. All 76 now come back as the same process, and so do 13 kinds of edits, apart from the edit. The Apache KIE
editor 10.1.0 opens the examples and saves 14 of them. It keeps one process per file, and it can't save lanes in a sub-process.
Its save needed a stand-in for `XSLTProcessor`, which the test browser no longer has. The desktop
app of Camunda Modeler, Signavio and Bizagi were not tried.

**Left out:** execution settings, such as forms, expressions, assignments and vendor extensions. A file that is opened
and saved again has lost them, so it must not replace the original. The links of DEC-038: the export names the steps that
had one. Bizagi's `.bpm` and Visio files are other formats.

**Consequence:** a new kind of element or flow needs its XML form in `exchange/import.ts` and `exchange/export.ts`.

---

## DEC-038: A step links to the page behind it

**Status:** Accepted (2026-12-29)

`click t1 href "process-story.md#act-001" "Why this step"` makes an event, an activity or a gateway a link, in the
drawing and in the numbered steps.

**Rationale:** DEC-036 gave each step a story and an address. A reader of the diagram had no way to get there. Mermaid's
flowcharts already have a line for this, so an author learns nothing new, and Mermaid's own BPMN work could read the
same line.

1. **The flowchart's line, without its callbacks.** The host has no part of this plugin that could run a function for a
   click, and a diagram from someone else should not be able to ask for one.
2. **The address is checked where it is read, and again where it is drawn.** `http`, `https`, `mailto` and relative
   addresses pass, as in Mermaid. Any other is a warning, not an error: the process is still right without it.
   `stricter` leaves only relative ones, and a site's own shorter list of schemes holds.
3. **Steps only.** Data, notes, pools, lanes and groups have no line in the numbered steps, so a link on them would be
   lost to a reader of the steps.
4. **One click, one meaning.** A box that opens keeps its click. Its link is a small arrow on the corner opposite the
   minus. No control stands inside another one.
5. **A link looks like one.** The name is underlined, since a pointer that changes shape says nothing on a phone or on
   paper. A drawing with links is a `graphics-document` and not an image, or a screen reader would not find them.
   Since the [audit of 2026-12-31](../../docs/diagram-accessibility-audit-2026-12-31.md) every drawing is one, because
   every element and connector has a name.
6. **The playground opens no address that it does not have.** Web pages open in a new tab, so nobody loses a draft. An
   address such as `#act-001` is named.

**Left out:** writing the lines from a process record. The drawing in character cells. Links of a whole sub-process on
the page that `focus` makes of it. Versions before 0.3.0 report the line as an error.

---

## DEC-039: The first word is `process-map`

**Status:** Accepted (2026-12-30), ships with 0.4.0

A diagram starts with `process-map`. `bpmn-beta`, the word until 0.3.0, is still read and gives the same diagram.

**Rationale:** DEC-027 promised a move before Mermaid's own BPMN diagram ships. An implementation of that proposal reads
`bpmn` and `bpmn-beta`, and Mermaid asks its own diagrams before any plugin, so this plugin would no longer see a text
that starts with either. `process-map` was free in Mermaid 13.0.0, in that implementation and in the other public
diagram plugins found on 2026-12-30. It says what the drawing is to somebody who does not know BPMN, and leaves the name
of the standard to Mermaid.

1. **No `beta` in the word.** The syntax can still change before 1.0, but the word should not have to change again.
2. **One change for an author.** The diagram type, the manifest and the options' section move in the same release.
3. **The old word and the old section stay** for as long as they reach this plugin. The new section comes first.
4. **`bpmn-check --new-keyword` does the move**, one word per diagram.
5. **`bpmn` alone is not read.** That is Mermaid's.

6. **The old word gives a warning**, `OLD_KEYWORD`, in the workbench, the editor, the checker and the host.
7. **File names keep the old word**: `bpmn-beta.mmd` in a process folder, the skill scripts and references, and the
   standard. Other tools and existing process folders look for them, and a file name does not reach Mermaid.

This project's own diagrams, guides and skills moved right before 0.4.0, because 0.3.0 does not read `process-map` and
people copy them. Records with a date keep the word in
their text. Their diagrams have the new one, since the checks read those.

---

## DEC-040: The steps work for Mermaid's own diagrams too

**Status:** Proposed (2026-12-31), an experiment outside the npm package

`lib/mermaid-steps` writes flowcharts, swimlanes, state diagrams and sequence diagrams as numbered steps. It reads the
model that `mermaid.prepare(text)` returns, so it needs no parser of its own and changes nothing in the drawing.

**Rationale:** DEC-035 gave process maps their steps. Two open requests in Mermaid (2395 and 5632) ask for words like
these for every type, and a version that only reads this project's diagrams doesn't answer them.

1. **An experiment, not a feature.** It isn't in the npm package or on the site, so it can change or go without a
   release. Publishing it is a decision of its own.
2. **One writer for each type.** Types whose model is boxes and arrows share one that orders and numbers them.
3. **The same shape as DEC-035**, with one optional field added, so a reader for one shows the other.
4. **A group is a step or a heading.** It is a heading when work leaves it and comes back further on.

**Left out:** all other types, other languages, and a test with people who use a screen reader.

---

## DEC-041: Version 1.0 is a stable plugin of its own

**Status:** Accepted (2026-12-31), by the owner

Version 1.0 means a frozen syntax and a stable npm release of this plugin. It no longer means an open pull request for a
core diagram in Mermaid.

**Rationale:** The checklist for 1.0 asked for a pull request that proposes `bpmn-beta`. Somebody else leads that proposal in
Mermaid issue 9252, and DEC-039 gave the keyword to it. A second pull request would compete with it, and 1.0 would wait for
maintainers who have not answered.

1. **1.0 waits for nobody upstream.** The formal parser and the parity branch in V0.7 are needed only for a core
   contribution, so 1.0 does not depend on them.
2. **The other criteria stay**, among them the benchmark, the screen reader session and the skill package on npm.
3. **The exact promise about the syntax is still to be agreed.** The draft of the 1.0 release notes has a proposal.
4. **Helping with 9252 stays possible**, with tests and examples, and does not count toward 1.0.

This replaces the goal "upstream later" of the first product document. Records with a date keep their text.
