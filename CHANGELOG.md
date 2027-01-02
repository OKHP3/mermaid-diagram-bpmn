# Changelog

All notable changes to BPMN for Mermaid are documented here.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
Versioning: [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (pre-1.0)

---

## [Unreleased]

### Changed in the drawing

- **A message goes around the pools between its two ends.** It ran straight through them, which looked as if they took part. It now
  passes them on the right, in the picture, in the text drawing and in a saved BPMN file. Diagrams without such a message don't change.

### New warning

- **A lane inside a group gets a warning, `LANE_IN_GROUP`.** Such a lane is drawn outside the group, not in it as the text says. The
  diagram draws as before. Put the group inside the lane, or a group in each lane.

### Added on the site

- **The Workbench says where to report a diagram that draws or reads wrong**, and where to ask how to draw a process. Both links
  open an empty form on GitHub. Your diagram is never put in the link, and guided intake and transcript sessions don't show it. The README
  and the troubleshooting page have the same two links.
- **Each of the 16 Workbench examples has its own address**, such as `/examples/chocolate-chip-cookies`. In a chat or a post the link
  shows the name and the diagram of that example. **Share** copies this address. Older links with `?example=` still work.

- **The Agent Skills page shows the command that installs all the process skills** in Claude Code, with a button that copies it.

### Fixed on the site

- **Shared links to the 15 skill pages answer 200 and have link previews.** They were the last pages that GitHub Pages sent
  with status 404. Each one now has its own title and description, taken from the skill registry.

### Process skills

- **BPMN files that these skills save were tried in two real editors**, and what that showed is fixed. Saved in bpmn.io's editor and
  opened again, all 16 examples and 60 random diagrams are the same process. Before, the inside of a call and some inputs and outputs lost
  parts there, and lines ran through the names of connectors. The Apache KIE editor keeps one process per file. See
  [what was tried](skills/okhp3-visual-process-modeling/references/bpmn-file-exchange.md#editors-that-were-tried).
- **A new command compares an agent skill with the process diagram.** `compare-skill.mjs`, in `okhp3-process-validation-scoring`
  0.8.3, lists steps, decisions and answers that only one side has, swapped answers, and other roles, names or next steps. It needs no
  process record, and a note names each part of the flow that it could not compare. The last line of a report says what it
  never compares, such as rules, checks and exceptions.
- **The plugin release package loads in Codex CLI.** Its portable `plugin.json` now uses the 1.0.0 Agent Plugins schema and
  leaves out the display name, which that version doesn't have. Codex 0.180.0 rejected the 1.1.0 file.
- **One command installs 18 process skills** in Claude Code or GitHub Copilot CLI, because this repository is now a plugin
  marketplace. See [the install guide](docs/agent-skills-install.md#install-all-of-them-in-one-step). A test installs them from
  GitHub after each deployment and once a week.
- **The skills say where to run their scripts from:** your process folder, with the skill's full path before `scripts/`. Some
  said the skill folder, where the example file names don't exist.
- **The visual modeling skill says to give an agent the numbered steps next to the diagram.** In
  [a small test](benchmarks/process-acting/results.md), a small model got the order of the steps right in 12 of 12 cases with both, and
  in 4 of 12 with the diagram alone. That is a hint: path and roles together showed no reliable difference, and no form kept it in its role.
- **A question can't be closed without its answer.** In a process record, `resolved: true` with no `answer` now blocks
  publication. Before, it gave a warning and the record could be marked as validated.

- **The SOP skill fits the Agent Skills format again.** Its `compatibility` line was longer than the 500 characters that the format
  allows, so Skillz refused the package. Both validators now check that limit.
- **Security scanners can now read three skills in full:** version comparison, validation scoring and the SOP skill. Skillz refuses a
  package that its scanners can't read. What the scripts write is unchanged.

### Fixed in the process skills

The npm package is unchanged. A new test sends random diagrams with every element of the language through each converter, and it found these.

- **Comparing process records shows a decision that differs only in its gateway type.** It was reported as shared, so a choice of one
  way out looked the same as several at once (`okhp3-process-version-comparison` 0.1.5). A record that doesn't say gets a question.
- **Saving a BPMN file keeps a group whose first element is an input or output in a sub-process.** BPMN moves such data out to the
  whole process, and the group with its other steps was lost when the file was opened again. A group that has nothing left is named in the report.
- **Opening a file that these skills wrote keeps a step out of a group whose frame is only drawn over it.** The steps in the file
  name their group, and the report lists a step where the name and the drawing differ. In files from other tools the drawing still decides.
- **The export report names every default path that BPMN does not allow.** It named the first one out of a step. It also names
  notes and data that are drawn in a lane or group that the text does not put them in.
- **A saved `title` is a `title` when the file is opened again.** It came back as `accTitle`, which is not shown.
- **A group inside a block on a task is reported.** `task a "A" {` with a group in it stopped the validator, the repair script and
  the narrative script with an internal error.
- **A drafted process record says which sub-process a decision belongs to.** So do joining gateways, data and notes (`part_of`).

### Changed on the site

- **A screen reader is told about a mistake once.** The Workbench announced an error while you were still typing the line. It now
  waits for a pause, and also says when the last error is gone. Automatic saving is no longer announced.
- **Every page has its own title when you follow a link, and a screen reader says it.** Eight pages kept the title of the page before.
- A download of an empty source and a source too large for a link now say so to a screen reader, not only on the button.
- Tables have names and headings for columns and rows, and scrolling areas have names.
- The drawing in the Workbench is no longer marked as an application, which can stop a screen reader from reading its parts.

### Changed in this repository

- **Eleven working copies in `.agents/skills/` match their originals in Skillz again.** They held older text of the same
  skills. Four other copies differ on purpose and stay as they are.
- **The rules that keep a faulty process record from being published are now tested one by one**, in
  `scripts/process-record-rules.test.mjs`. Before, many could be removed without a failing test, such as the rules for two
  accountable roles, a missing diagram, a made-up approval, and most of the checks on an intake record.
- **The status checker knows `deprecated`**, which the validator and the template already accept. Only a published process can be retired.
- The strategy no longer says that the suite conforms to standards, and the market notes name the other tools that write BPMN as text.
- **A kit for a notation review by BPMN practitioners:** [eight drawings with every element, and ten questions](docs/notation-review/README.md).
  No review is recorded yet.
- **The hourly Mermaid check also looks for a BPMN diagram of Mermaid's own**, in releases and previews, and opens an issue when it finds one.
- **Version 1.0 will be a stable plugin of its own**, with a frozen syntax and a stable npm release. The plan no longer includes a pull
  request for a BPMN diagram in Mermaid's core, which somebody else has proposed (DEC-041).
- **The site now says where to change a diagram's colors.** The Workbench, the guide and the About page link to Mermaid Theme
  Builder, which already links here. The Workbench has drawn its palettes since 0.4.1, but nothing on the site said so.
- **The starter pack holds the whole intake skill.** It had `SKILL.md` without the references, examples and scripts that file uses.
- **The mouse wheel scrolls the Workbench page** until you click the drawing. After a click, or with Ctrl or Cmd, it zooms.
- **The home page names all three starting paths on its first screen**: draw a process, use it in Mermaid, or start with an agent.
- **Every public download is opened each Monday**, not only after a deployment or an npm release.
- **The number of skills is checked.** CI compares it in the site, README and guides with the skill registry.
- **A 20-minute script for first visit sessions** is in `docs/first-visit-session-kit.md`. Nobody has taken part yet.
- **A test for the day Mermaid has a BPMN diagram of its own.** With a stand-in for it on the page, `bpmn-beta` goes to
  Mermaid's and `process-map` draws as before, whichever is registered first. The embedding guide says what to set where.
- **A process set is not ready to publish while a decision is unchecked.** When the validation skill cannot compare a decision
  with the diagram, or its answers lead elsewhere there, it now names it and waits for `%% pns:` lines or for `--compared-by-hand`. Before, two swapped answers
  could pass with a note.
- A generated procedure says "Process record status", not "Status", so that a draft does not look validated. The
  recoverability audit lists blank output consumers as blank, and explains entries that the reversal script wrote itself.
- `benchmarks/skill-benefit` compares what an agent writes with and without each process skill.

### Releasing the package

- **The plugin release as a record and an agent skill**, in [`docs/release-process`](docs/release-process/README.md). It is the
  first real process to go through `generate-agent-skill.mjs`. The maintainer has confirmed it, so agents in this repository can use it.
- A merge that leaves the package alone no longer needs a new dry run. A release that a code fault keeps off npm gets the next number.
- **A check that an agent skill still matches its record.** `check-agent-skill.mjs` in `okhp3-sop-work-instructions` 0.8.0 names the
  sections and steps that differ, and finds steps that somebody edited by hand.
- **Commands in a generated agent skill or story page can be copied.** `okhp3-sop-work-instructions` 0.7.5 keeps a command between
  backticks as code. Before, it wrote backslashes into it.
- The release checklist named a check that doesn't open the new version when "Open the published package" fails. It now says
  `check:public-downloads --only release`.

### Changed on the site

- **Buttons now match Mermaid Theme Builder.** In the Workbench, intake and transcript sessions they have 6 px corners, and
  the main action and the selected view are rust, as on every other page. They were teal there. On every page, outlined
  buttons have a 1 px border and the text of a main action stays easy to read under the pointer.
- **The light and dark button shows the theme in use**, a sun in light and a moon in dark, as in Theme Builder. Its name for
  screen readers says which theme is on and what a click does.

---

## [0.4.1] - 2026-12-31

Needs Mermaid 13, like 0.4.0. In the package, a rare endless search in the layout is fixed, outlines are drawn stronger
where a theme keeps them faint, a screen reader is no longer told that a diagram is one picture, the numbered steps are
easier to follow, and the lazy entry writes text from the start. All 16 examples keep their layout. A few diagrams with
messages both ways get slightly different lines. Only the first two lists, Fixed and Changed, are about the npm package. The others are about
the process skills, the site and this repository.

### Fixed

- **A message and its answer no longer hang the drawing.** When both used the same step, following the other's line lowered
  the price of a route, so in rare diagrams the search never ended. One of 6,000 random diagrams did this. About 1 in 100
  random diagrams is drawn slightly differently now.
- **Outlines are easy to see in every Mermaid theme.** Pools and lanes took `clusterBorder`, which many themes keep faint:
  nine of the 13 themes were under 3:1 against the page. Step borders were under it in `base` and `neutral`. Now a faint
  outline gets the first color that has 3:1: its own mixed with the text color, the text color, or black or white. This
  also covers your own palettes and a transparent background. An outline that was easy to see keeps its color,
  except under `auto` when you set a background, and next to colors that Mermaid cannot compute, such as `oklch()`.
  There the limit is 4.5:1.
- **A border color you set is drawn as written**: `clusterBorder`, `nodeBorder`, or the `primaryBorderColor` and
  `tertiaryBorderColor` they come from in themes such as `base`. The new `poolBorder` and `stepBorder` change process
  maps alone.
- **The inner ring of an intermediate event is easy to see on its fill.** Where the border is faint there, also one you
  set, the ring takes the color of the text in the box, or black or white where that is faint too. Without the ring the
  event would read as a start.
- **The lazy entry writes text from the start.** `mermaid.render(id, text, { format: 'ascii' })` was refused until the page
  had drawn a process map once.
- **A comment after `accTitle:` or `accDescr:` is no longer read out.** `accTitle: Order to cash %% draft` now gives the name
  "Order to cash", as `title` already did. The Workbench heading and the names of saved drafts follow the same rule.
- **A second `process-map LR` gives a warning, as a second `process-map` does.** It stopped the drawing.
- **The numbered steps give work outside every role a heading of its own.** It read as work of the role before it. The label
  of a link to a note, to data or to another step is written too, and so is a link between a note and data.
- **A space before a pipe label is read**, as in `a --> |yes| b`. The skills read it, and the plugin gave an error.
- **Screen readers are no longer told that a diagram is one picture.** With `role="img"`, a screen reader may leave out the names of
  the elements and connectors. Every drawing in Mermaid is now a `graphics-document`, as one with links already was. If your page or
  tests look for `role="img"`, change that.

### Changed

- **The numbered steps say how to read them.** A step that is silent about where to go leads to the next one, and the text
  now says so at the top (`about` in the result of `bpmnSteps`). Messages are whole sentences: "Sends a message to
  Supplier (step 8)", "Can get messages from Vendor (step 11 and step 12)". Work that undoes a step says that its path
  ends, a jump without a landing says so, and a start named "Start" is told once.
  A script that compares the text word for word has to be updated.

### Added to the process skills

- **A swapped yes and no is caught.** The validation suite follows each answer of a decision in the process record
  through the diagram. An answer that leads where another one should fails V9 and names the line. A set that passed
  before can fail now. Whatever can't be compared is listed with the reason. `compare-answers.mjs` runs the check alone.
- **An agent skill from a process record.** `generate-agent-skill.mjs` in `okhp3-sop-work-instructions` 0.5.0 writes a
  `SKILL.md` that an AI agent follows, for one role at a time, with a copy of the record beside it. It also reads a
  record made from a diagram. It refuses a record that is not validated, has a validation error or has a question open
  that blocks publication. Where the record doesn't say where a path leads, the agent is told to
  stop and ask.

### Fixed in the process skills

- **Comparing two versions of a process works when each has its own author.** Step IDs that both records start at
  `act-001` no longer make every step a suspected rename, and "Not recorded" in both records is an open question instead of
  a shared fact. A review file can also pair roles, controls, exceptions, decisions and measures. Each row now says which
  parts agree, which differ and which one source leaves out.
- **The publication bundle sees every rejected approval.** An approval written on one line was missed, and a note that
  only mentioned a rejection stopped the bundle. An approvals file that can't be read now stops it too.
- **A record made from a diagram keeps repeat markers.** `loop`, `sequential` and `parallel` on an activity were dropped
  without a warning. `okhp3-bpmn-to-process-narrative` 0.2.6 writes them as `repeats`. It also names the role when a
  gateway sits in another lane than the step before it.
- **Skill scripts:** the diagram normalizer indents `call` blocks, and the SOP and story page leave out open questions
  that are marked as resolved.
- **The context templates name the current skills**, and `docs/variable-layer-guide.md` describes what they really do.
- **The repair script leaves front matter and `%%{init}%%` blocks alone.** A line there such as `Wait... for review` was
  rewritten as a flow. It now changes only lines that it reports as a problem, which also covers `accDescr { }`.
- **The report on a `.bpmn` file names every process name that is lost.** It stayed silent when another pool or call had
  the same words. This is in `bpmn-exchange.mjs`, in `okhp3-visual-process-modeling`.
- **Opening and saving BPMN 2.0 files loses less, and reports the rest.**
  - A group in a sub-process no longer takes in the sub-process and the steps beside it.
  - Every link of a note or data to the steps of one folded sub-process is kept. Only one of them was.
  - The description of the whole diagram becomes `accDescr`. One with HTML tags in its text, or with more than 2,000
    characters, stays in the report.
  - The report names a link event's second name, a data object's own name when its reference has another, and a step that
    names the category of a group it stands outside of.
  - An open sub-process with only empty lanes stays open, and a link event without a name gets none and pairs with
    no other.
  - An export names notes and data that it draws in a lane or pool the text puts them outside, inputs and outputs that
    move out of a sub-process, and an `accTitle` that differs from the title.
  - The report no longer lists the categories of steps in groups that were kept.
- **The repair script no longer guesses.** `lane Credit Manager {` became a lane named "Manager", and a data link `...>`
  could become a flow. It now quotes a name only when the word before it is used as an id elsewhere or looks
  like `t1`, and leaves a line with a marker, a type or a second statement in it to a person. It also finds the place of
  the header after a byte order mark.
- **A drafted process record keeps apart what the diagram keeps apart.** Lanes with one name in two pools are two roles,
  such as "Manager (Shop)" and "Manager (Supplier)". A trace comment that names nothing gives a warning. A
  compensation event says what undoes the step. The type of a call and the link of an element are recorded.

### Changed in the process skills

- **The security scan of Skillz can read every skill script to the end.** Scripts and tests are written so that both
  scanners finish: no test starts a program, and the generated file converter has no template strings. What the scripts do
  is the same. The old and new converter gave the same files for all 1,010 models of the BPMN interchange test suite.
- **The decision, RACI and stakeholder skills agree with their own rules.** The RACI script warns when a role that doesn't
  own the process is both Responsible and Accountable, and the example process record no longer does that. The stakeholder
  script gives no strategy to an actor type it doesn't know, and warns when nobody is consulted. The reference pages and
  READMEs now describe what the scripts write.
- **The BP-SKILL suite is 0.4.0.** Its downloads are now `bp-skill-suite-v0.4.zip` and `bp-skill-context-templates-v0.4.zip`.
- **The other process skills agree with their own scripts and examples.** The purchase approval example now runs
  through every skill: the Director has a step, a rejected request no longer leads to an order, the example report and
  manifest are what the scripts write, and the diagram passes their checks. Scripts no longer fill in what nobody
  said: the change plan derived effort and risk from severity, and the controls register put process record words
  where a COSO type belongs. `waiver: none` no longer switches off the check for uncovered activities, "Not recorded"
  no longer earns points as an answer, a draft SOP no longer calls itself version 1.0, and BABOK section numbers match
  the BABOK Guide.

### Added to the site

- **The Architecture page shows how the 15 skills depend on each other**, and the boxes of that drawing open with the keyboard.

### Fixed on the site

- **Shared links to the site's fixed pages answer 200 and have link previews.** GitHub Pages sent them with status 404 and
  then led the browser to the page, so readers got there, but link previews and search engines did not. Each page now has a
  file with its own title and description, and the check after each deployment opens them.
- **The Workbench draws in a diagram's own colors.** It ignored `theme` and `themeVariables`, so a header from Mermaid
  Theme Builder changed the drawing in Mermaid and nothing in the Workbench. The preview and the SVG download now use the
  theme and its colors, from front matter or an `%%{init}%%` line, on the page color they are made for. A test compares
  Mermaid 13's built-in themes and two Theme Builder palettes with Mermaid itself. Fonts are still read by Mermaid only.

### Changed on the site

- **The install command on every skill page copies the whole skill.** It saved `SKILL.md`, and for two skills the worksheets,
  but not the scripts that the instructions call. There is a tab for Cursor too.
- **Links on the site land where they point.** A link to a section, such as the variables on the Skills page, opened the
  page at the top, and a link to a new page could open it halfway down. Both now open at the right place, below the header.
  Back and Forward still return to where you were. The links on the not-found and comparison pages also work on the
  published site, where they had left the project's folder.
- **The playground says when a link can't be opened.** A cut-off shared link or an unknown example name opened the default
  diagram without a word. Share reports a failed copy, and the canvas no longer takes browser shortcuts such as Ctrl+0.
- **A time or a web address in a transcript is no longer read as a speaker.** "10:30" and "https://" at the start of a line
  made one. Sessions saved earlier still open.
- **The employee offboarding example shows IT waiting for the leaver to be confirmed**, and its two pools exchange
  messages that match the text.
- **The Skills page describes the real files.** Its list of process record sections, and the fields it named for the nine
  context templates, matched neither the skills nor the downloads. A test now compares the page with the templates. The
  three walkthroughs score against the real sections and rules, and use only real lifecycle states.
- **The site no longer loads Google Analytics.** The privacy page says that it uses no cookies and no tracking, and now that
  is true of every page.
- **The header, footer and background grid match Mermaid Theme Builder.** The app name is set in Alfa Slab One and warm
  cream, the header buttons have a thin border, and the footer is near-black with a link to OverKill Hill. The grid lines
  use the shared colors, so they are fainter. The header links stay on one line on tablets. The current page in the
  phone menu is amber, which is easier to read than rust.
- **Small text and links are easier to read.** The accessibility checks could not judge text on the background grid, so
  they skipped it. They now look without the grid lines. Links inside sentences are underlined, and the layer names and
  the current tab on the skills page have enough contrast.
- **The shared design tokens have one source.** `app/src/styles/forge-tokens.css` is now the full copy of the token
  block in OverKill Hill's `theme.css`. A weekly workflow brings changes in as a pull request and fails when the block is
  missing or damaged. `app/src/index.css` keeps only the tokens this app adds, and `brand:check` rejects repeats.
- **The site has the same colors as Mermaid Theme Builder.** Light borders are fainter, secondary text is slate gray, muted
  surfaces are a little warmer, the background grid is 28 px instead of 32, and the fallback fonts match.
- **Keyboard focus is easy to see on every page.** Links and buttons used the browser's own mark, and the source editor
  showed none. All now share one outline with at least 3:1 contrast. Text fields and menus got a darker border, and
  template file names wrap where they used to be cut off. A browser test tabs through eight page views in both themes.

### Added to this repository

- **A check that opens every public download.** After each deployment it fetches the skills, templates, worksheets and
  plugin files from the site and compares them with the build. After each npm publication it fetches the package and the
  CDN files. A download that is missing from the build stops the deployment.
- **Three repository checks report honestly.** An evaluation category that can't be read now fails instead of passing, a
  finished version list no longer fails, and the skill header formatter keeps `allowed-tools`.
- **An experiment: numbered steps for Mermaid's own flowcharts, swimlanes, state and sequence diagrams**, in
  `lib/mermaid-steps`. It isn't in the npm package or on the site (DEC-040).
- **An evaluation for each of the 15 core skills.** `pnpm run eval:run` gives every skill's script a complete input and a poor
  one, and the poor one has to be answered with the right finding.
- **A completeness score for what the skills write.** `pnpm run score:outputs <folder>` lists what is missing in each file.
- **`skill:validate` asks for the sections that every core skill needs**, with text in them.
- **A benchmark for language models that write `process-map`:** ten prompts, a method and a scoring script. No model has been
  run yet.
- **An accessibility audit of the drawing**, repeated in CI for every example and theme, and a page for Mermaid maintainers.

### Fixed in this repository

- **The guide and four reference documents say what the code does**, such as the configuration key, the error codes and how
  the context files are read.

---

## [0.4.0] - 2026-12-30

Needs Mermaid 13, like 0.3.0. A diagram now starts with `process-map`. Files that start with `bpmn-beta` read the same and
draw the same, with a warning, for as long as they reach this plugin.

### Added

- **A new first word, `process-map`.** Mermaid's own BPMN diagram is proposed with `bpmn-beta`
  ([#9252](https://github.com/mermaid-js/mermaid/issues/9252)), and Mermaid asks its own diagrams before any plugin. On
  a Mermaid that has it, a text that starts with `bpmn-beta` will not reach this plugin. Both words are read and draw
  the same. The old one gives the warning `OLD_KEYWORD`. Version 0.3.0 and older can only read `bpmn-beta`.
- **`npx @okhp3/mermaid-diagram-bpmn docs --new-keyword`** changes the first word in `.mmd`,
  `.mermaid` and Markdown files, and nothing else in them.
- **A command that checks a folder of diagrams.** `npx @okhp3/mermaid-diagram-bpmn docs` reads every process diagram
  in Markdown and Mermaid files, and reports errors, warnings and levels that disagree with the file and the line. It
  exits with 1 when there is something to fix, so a pull request can wait for it.
- **Example `16-chocolate-chip-cookies.mmd`**: buy, bake, share and eat, as four phases that each open three more times.
  Steps with a link come from a published recipe. The new guide page `cookies.md` gives the recipe and its source.
  When the butter runs out, a `boundary:error` leads around it, and each way returns at its own step.

### Fixed

- **Two faults in a diagram now give a warning.** `DEFAULT_FLOW_TWICE` names a second `==>` out of one element, which can
  have only one default. `JOIN_NEVER_COMPLETES` names an `and` that waits for two answers of one choice, which takes only
  one of them. Both drew without a word before.
- **The numbered steps say "Otherwise" once.** A second default path reads as an ordinary one.
- **The skills no longer change or invent what people wrote.** The repair script leaves `accDescr { }` alone. A label such
  as `001` or `-` stays text in a drafted process record. A stakeholder's interest or influence that nobody gave reads
  `not recorded`. The decision table and RACI examples follow their own rules.
- **Opening and saving BPMN 2.0 files** with `bpmn-exchange.mjs`, in `okhp3-visual-process-modeling`. The npm package
  is not affected.
  - Several processes that stand in no pool each get a pool with their name. They became one process without a name.
  - The report names a process whose name is found only on a step.
  - A second default path out of one step is named in the report. It became an ordinary path in silence.
  - An id in the file that is a keyword of the language, such as `start`, is written as a new one.
  - A description or a note written with formatting, such as HTML paragraphs, keeps its words, with a space
    between table cells. They were lost in silence.

### Changed

- **This project's own diagrams, guides and skills start with `process-map`.** File names stay, such as `bpmn-beta.mmd` in
  a process folder. `bpmn-exchange.mjs` and the repair script write the new word.
- **The diagram type is `process-map`.** `mermaid.detectType()`, the package's manifest and `aria-roledescription` said
  `BPMNDiagram`.
- **Options stand under `process-map`** in front matter and in `mermaid.initialize()`. The old section, `bpmn`, still
  counts. Mermaid says `CONFIG_UNKNOWN_KEY` for it.
- **The process record and four skills know levels of detail.** A step in a process record can say which larger step it
  is `part_of`, and `validate-pns.mjs` checks it. The SIPOC then lists the stages and leaves out the steps inside them.
  The skills for a SIPOC, a RACI, an SOP and a diagram each say which level they describe, and the one for diagrams
  says to write one text with folds instead of a diagram for each reader. A record without `part_of` gives the same
  documents as before.

---

## [0.3.0] - 2026-12-30

Needs Mermaid 13, like 0.2.0. Valid files read the same and draw the same. What is new in the package is folding,
sub-processes that open in the page, the process as numbered steps, links from a step to the page behind it, and
lanes inside sub-processes and calls. The rest is in the playground, Guided intake and the process skills.

### Added

- **One process, every level of detail** (DEC-033). `credit@{ view: collapsed }` draws a sub-process or call
  folded, with the statement that Mermaid's flowcharts use. The options `depth` and `focus` open a number of
  levels, or draw one sub-process as a page of its own. The whole text is still read and checked. Diagrams
  without these draw exactly as before.
- **Open and close sub-processes in the page** (DEC-034), with a click, Enter or Space. Register `bpmnFolding` from
  `@okhp3/mermaid-diagram-bpmn/folding` beside the plugin. The script tag brings it along. Screen readers hear a
  button that is expanded or collapsed. The text of the diagram does not change, and `bpmn: { foldToggle: false }`
  switches it off.
- The same in the playground, where a click on a folded box opens it and the minus on its corner closes it.
- **Read a process as numbered steps** (DEC-035), for a reader who can't see the drawing or doesn't read BPMN.
  `bpmnSteps` and `stepsText` from `@okhp3/mermaid-diagram-bpmn/steps` write them from the same text as the drawing,
  at the same level of detail, with fixed English phrases and your own labels. The playground has them under
  **Read as steps**.
- **Links from a step to the page behind it** (DEC-038). `click t1 href "process-story.md#act-001" "Why this step"`, the
  line that Mermaid's flowcharts use, makes an event, an activity or a gateway a link, in the drawing, in the numbered
  steps and in the playground. Web, `mailto` and relative addresses only. Any other is left out with a warning. A
  sub-process that opens and closes keeps its click and has the link on a small arrow. Version 0.2.0 and earlier
  report the line as an error. Diagrams without links draw as before.
- **Lanes in a sub-process or call**, for the roles inside it. They used to be the error `LANE_OUTSIDE_POOL`, or
  `NESTED_LANE` in a sub-process that stands in a lane.
- The playground has a list of pages and levels for a process with sub-processes. Editors complete and explain
  the new statements.
- **The story behind a step** (DEC-036). A process record can keep what people told you about why a step is the way it
  is, under `step_stories`: the story, the step, the role that told it, the date, and whether it may be quoted or only
  summarized. The validator refuses a story without that permission.
- **A story page.** `generate-story-page.mjs` in `okhp3-sop-work-instructions` writes one Markdown page with the numbered
  steps and, for each step, its rules, checks, exceptions and stories. Each step keeps its address on the page when
  others are added or moved. [An example](skills/okhp3-sop-work-instructions/assets/fixtures/process-story-example.md).
- The interview skill says how to ask for the story and for permission to share it.
- An exception path can name the step where it comes up, with `activity_id`.
- **Open and save BPMN 2.0 files** (DEC-037). `bpmn-exchange.mjs` in `okhp3-visual-process-modeling` turns a `.bpmn`
  file of Camunda Modeler, Signavio, Bizagi and other tools into `bpmn-beta` text, and names everything it leaves out.
  It also writes a file with its drawing from a `.mmd` file or a Markdown block. The report
  also says when several processes outside a pool become one, and which process names go. The plugin and the npm
  package have no XML, as before.
- **Four worksheets in Guided intake:** an interview prompt, a readiness checklist, an open questions template and
  a diagram type picker. They are also in the skill downloads, and as a PDF to fill in without a connection.
- **Photos and sketches in Guided intake.** The picture stays in the browser. A person writes down what it shows
  and marks what is unclear. The picture and its file name are in no saved brief, download or handoff.
- **Compare versions of one process.** The skill `okhp3-process-version-comparison` puts the records of two or more
  sites, teams or revisions side by side. Every finding names its source, and no version is ranked above another.
- Example `15-order-to-cash.mmd`: a process from its five stages down to the calls of a system, in one file.
- `scripts/score-proposed-syntax.mjs` holds the BPMN syntax proposed for Mermaid itself against the 22
  official reference models. It counts what is lost and finds the models that a proposed check would refuse.
- **A warning when a keyword is used as an id.** `start start "S"` still draws, and now says so (`KEYWORD_AS_ID`). The
  plugin, the playground, editors and the skill validators all report it. Pools, lanes and groups may keep such ids.
- **One link for each reader.** The playground keeps the page and the level in its address, and **Share** copies them, so
  an executive, a supervisor and a clerk each open the same text where they need it. The guide has
  [a map that leads to each of them](docs/guide/levels.md), the levels from L0 to L6 with who reads each, and how
  Signavio, Advaiya, Creately and APQC number them.
- **A check that the levels agree.** The playground warns when a sub-process can end in different ways and the process
  around it goes on as if there were one (`OUTCOME_NOT_USED`), or when only some of those ends have a name
  (`OUTCOME_NOT_NAMED`). The npm package has no such advice, as before.

### Changed

- The interview skill can write its questions for one role in the process, or for the process owner, with one
  optional question about evidence.
- A process narrative needs all seven fields of its process box before publication: trigger, inputs, outputs,
  criteria, resources, responsibilities and risks. Records with an empty one used to pass and now fail.
- An open question marked `must_resolve_before_publish: true` holds a process record back from publication until it is
  answered.
- The walkthroughs use US dollars.

### Fixed

- The skill that turns a diagram into a narrative keeps parallel and joining gateways with their type, under
  `activity_sequence.structural_gateways`. Before, an `and` join and an `xor` join gave the same narrative.
- The decision model check treats `US` and `us` as different values and accepts `output: "FAIL"`.
- The recoverability audit no longer counts the intake file of another process.
- `pnpm run process:init <process-id>` starts a process folder with the current `pns.yaml` template. The
  script wrote an old `PNS.md` before, and the project's own validator could not read that file.
- No page says that the project targets or covers a BPMN conformance class. The compliance notice in the
  specification lets software that matches a part say that it is based on the specification, and nothing more.

---

## [0.2.0] - 2026-12-27

Needs Mermaid 13. The syntax of valid files has not changed. Files with lines that the old parser skipped
in silence now fail with a message, which is the reason for the new minor version (DEC-028).

### Added
- **Mermaid 13.** The plugin implements the `DiagramPlugin` contract and runs without a browser.
- **The rest of the descriptive element set** (DEC-026): triggers on events, throwing and boundary events,
  manual and rule tasks, call activities, expanded sub-processes, event-based and complex gateways, data
  objects, data stores, groups, directed associations, and messages to or from a whole pool.
- **Markers on activities** (DEC-030): `loop`, `parallel`, `sequential` and `compensation` after the label. A call
  can have contents, and `call:user` and its like run a single task that is defined elsewhere.
- Chained flows, labels on every kind of flow, a drawn `title`, and ids and labels in any script.
- **Both spellings of `bpmn-beta`** are read: this project's, and the one proposed for Mermaid itself (DEC-027).
- **Ways to load it:** a lazy entry of half a kilobyte, a script-tag build, and a manifest, so that
  `mermaid render --plugin` and `@mermaid-js/plugin-autoload` find the package.
- **Editor support:** mistakes while you type, completion, hover, rename and an outline, in any editor that
  runs Mermaid's language server with plugins allowed, for `.mmd` files and for diagrams inside Markdown.
- **Names for screen readers** on every element and connector, such as "Sequence flow from Review request to Approved?".
- Options under `bpmn`: `fontSize`, `rankSpacing`, `nodeSpacing` and `useMaxWidth`.
- **The drawing as text.** `mermaid render --format ascii` draws the process in characters, for terminals, code
  comments and pull requests. Where that is wider than asked for, it prints a list of the same facts instead.
  The playground copies it with one button. (DEC-029)
- Warnings for diagrams that draw but break a rule of BPMN: messages to a gateway or to an event that cannot
  receive one, flows into data objects, boundary events that lead nowhere, default flows with no alternative.
- The playground lists every error, takes you to each one, and keeps the last correct drawing while you type.
- **A map for agent skills.** `okhp3-visual-process-modeling` 0.4.0 can draw a skill's workflow in its `SKILL.md`, and
  `check-skill-map.mjs` fails when the drawing and the skill's step files no longer agree.
- Four canonical examples: an insurance claim, a payment with a retry, an event-based gateway, and a refund
  that a person and an AI agent handle together.
- A user guide in `docs/guide/`: quick start, the syntax with a drawing for each construct, embedding, process
  capture, troubleshooting, and one page for agents. A test parses every complete example in it.
- `llms.txt` at the site root, an index of the guide for AI agents.
- `docs/skill-ownership.md` and `pnpm run check:skill-mirror`, which compares the process skills with their copies
  in `OKHP3/skillz`. Text files are stored with LF line endings on every platform.
- The 22 reference models of the BPMN Model Interchange Working Group, written in `bpmn-beta`, as tests. The
  [coverage page](app/docs/conformance.md) says what each one needs that this language cannot write (DEC-031).

### Changed
- **Messages and associations reach the element inside an expanded sub-process.** They used to stop at its
  border, and a message from inside it to a whole pool was not drawn at all.
- Notes and data written outside the lanes stand with the element they are connected to, not in a lane without a name.
- A call activity shows the plus of a collapsed activity, and boundary events no longer cover such markers.
- Long words break after a hyphen or a slash first.
- **Every line is either understood or reported.** Errors carry a line, a column and, where one is likely, the
  correction. One pass finds them all.
- **New layout.** Time reads left to right across all lanes and pools. Connectors are orthogonal and go around
  shapes instead of through them. Labels wrap and are never cut off. Where branches leave a gateway as one line,
  each name stands on the part that belongs to its own branch. Two messages between the same shapes, such as a
  question and its answer, run next to each other. Pools share one width, and their names read from bottom to top
  in a narrow header.
- **Corrected notation:** one ring for start events, one thick ring for end events, a filled envelope for send
  tasks, a plain circle for inclusive gateways, an open bracket for notes, a circle at the start of a message.
- The playground and the plugin draw from the same scene, so they always show the same diagram.
- Colors come from the same theme variables as Mermaid's flowcharts. Every built-in theme works, `auto` included.
- The peer range is `^13.0.0`. It used to be one exact version.

### Fixed
- Messages to a boundary event that ended at the task it stands on.
- Steps, flows and labels that disappeared without a message: misspelled keywords, single-dash arrows, labels
  written as `-->|yes|`, elements outside lanes, and messages to a pool.
- Advice in the playground that called join gateways and pools without lanes mistakes.
- Outlines, small text and buttons on the site that were too faint, and pages that scrolled sideways on a phone.

### Process skills
- The skills teach the current language, and their checks agree with the plugin's for this project's spelling of it.
- The validation suite runs the PIR and PNS validators and reads the diagram itself. It compares activity names with
  the diagram's tasks. The decision-model check is separate.
- The publication script asks for the suite's report and refuses a PIR, PNS or diagram that changed after it. No score
  says ready for a file its validator rejects.
- What one step writes, the next one reads. Decisions, exceptions and open questions arrive in the SOP, and the SOP
  states a condition on a step only where the PNS does. A decision outcome can end the process with `end`.
- Gap analysis, future state, question plan and decision model scripts read the whole file. They used to keep only
  the process ID and report on an empty process.
- The publication script writes `MANIFEST.yaml` and `APPROVALS.yaml`. It used to print a count.
- A YAML file that cannot be read stops with the line number. All skills read one PNS shape, and older spellings still work.
- Every script starts on Windows, in folders with a space in the name, and through links.
- Four canonical examples that showed incorrect BPMN: default flows leaving a task with only one way out, a
  message leaving a gateway, and service tasks that send messages.

---

## [0.1.1] - 2026-08-06

### Changed
- The npm package declares `sideEffects: false`.

This version uses the older plugin API. It needs Mermaid 12.4.1 or earlier. Its peer range (`>=10.0.0`) also
admits Mermaid 13, where it fails with `plugin.parse is not a function`.

---

## [0.1.0] — 2026-08-04

### Added
- `bpmn-plugin.ts` — `ExternalDiagramDefinition` entry point for `mermaid.registerExternalDiagrams()`; implements `draw`, `parser.yy`, scoped marker IDs, and live Mermaid theme variable binding
- `docs/mermaid-compatibility.md` — full contract compliance reference for both `mermaid-js/mermaid` and `mermaid-js/mermaid-live-editor`
- `AGENTS.md` — AI agent and contributor guidance (project identity, architecture constraints, module governance)
- `CHANGELOG.md` — this file; backfilled from development history
- `CONTRIBUTING.md` — contributor onboarding guide with brand profile, generated data, skill validation, and CI gate documentation
- `LICENSE` — MIT
- `docs/ROADMAP.md` — canonical versioned roadmap (migrated from retrospective)
- `docs/DEPLOYMENT.md`, `docs/RELEASE_CHECKLIST.md`, `docs/PRODUCT_BRIEF.md`, `docs/LEGAL.md` — supporting documentation
- `docs/technical-debt-register.md` — prioritized known-debt register (TD-001–TD-017)
- `docs/version-checklist.md` — authoritative version criteria and completion gate

### Changed
- `bpmn-detector.ts` — added optional `config?: MermaidConfig` second parameter to match `DiagramDetector` type signature
- `bpmn-db.ts` — added `setDiagramTitle`, `getDiagramTitle`, `setDiagramId`, `bindFunctions`, `getConfig` to satisfy Mermaid `DiagramDB` interface
- `bpmn-styles.ts` — added `MERMAID_FALLBACK_THEME` (concrete hex values for Mermaid SVG context); added `buildMermaidTheme()` mapping Mermaid themeVariables to `BpmnThemeOptions`
- `ci.yml` — added `check:generated:test`, `skill:validate:test` as required CI gates alongside `brand:check:test`
- `deploy-gh-pages.yml` — all CI quality gates (typecheck, unit tests, skill tests, generated data, skill validation, brand check) now run before the build step; a failing test can no longer reach the public GitHub Pages URL
- Both `package.json` files bumped from `0.0.0` to `0.1.0`

### Tests (373 total)
- Node-link guards for all 11 `OFFBOARDING_NODE_LINKS` routes (verify each maps to a real skill id)
- `aria-current="step"` on mobile lifecycle pill (desktop + mobile, active + inactive)
- External-link icon guards for Walkthrough and both example pages
- Purchase Approval and Employee Offboarding timeline end-marker rendering
- `getStyles` / `buildMermaidTheme` confirms Mermaid export path uses resolved hex values (not CSS custom properties)
- `.bpmn-text-muted` fill confirmed as `lineColor` (not `textColor`) with `opacity: 0.7`
- Brand check drift tests: `--forge-grid-size` CSS variable, `.forge-grid background-size` in index.css (12 drift tests total)
- PNS section number pure-data pairing guard (13 sections, 5 spot-checks)

---

## [0.0.3] — 2026-05-06

### Added
- Pools and lanes (experimental) — pool/lane block syntax, stack-based parser context, pool/lane-aware layout mode
- Message flows (`~~>`) with top-level constraint enforcement
- Corpus tests for all 5 canonical examples (18 tests, 58 total)
- Pan/zoom on playground preview — scroll-wheel zoom (15%–800%), drag-to-pan, control toolbar, reset
- 5 canonical `.mmd` example files covering all v1 element categories
- `bpmn-examples.ts` with `?raw` imports and `experimental` flag
- `docs/decisions.md` — DEC-001 through DEC-020 decision log
- `docs/dsl-spec.md` — standalone DSL specification
- Status ribbon ("The Forge — Contributor Prototype") on Home page
- Support matrix (Implemented / Experimental / Planned / Out-of-scope) on Home page

### Fixed
- 9 CVEs patched via `pnpm-workspace.yaml` version overrides (`lodash`, `picomatch`, `path-to-regexp`, `postcss`)
- Open Graph image updated for social preview

---

## [0.0.2] — 2026-05-05

### Added
- `bpmn-layout.ts` — heuristic topological left-to-right auto-layout engine
- `bpmn-renderer.tsx` — hand-written SVG React component with BPMN notation; `.bpmn-*` CSS class names
- `bpmn-styles.ts` — `getStyles(BpmnThemeOptions)` injected into SVG `<defs>`; `LIGHT_THEME` for playground
- `bpmn-db.ts` — typed `BpmnDb` class with `BpmnNode`, `BpmnFlow`, `BpmnPool`, `BpmnLane` interfaces
- `bpmn-parser.ts` — stack-based line parser; 4 flow types; 11 node types
- Live two-panel Playground with example selector
- DSL Reference page — full syntax tables
- Architecture page — module workstream map
- Roadmap page — in-scope/deferred split + 7-step contribution path
- About page — decision log summary, risk register, how to contribute
- Unit tests for detector, db, and parser (40 tests)
- GitHub Actions CI/CD → GitHub Pages deployment

---

## [0.0.1] — 2026-04-25

### Added
- Project scaffold — React 19 + Vite 7 + Tailwind CSS v4 + wouter + Vitest 3.x
- `bpmn-detector.ts` — `detect(text): boolean`; `DETECTOR_KEY = 'BPMNDiagram'`
- Home page — project thesis, design principles, related Mermaid issues (#7699)
- `replit.md` — project overview and user preferences
- `docs/README.md` — internal documentation index
- Monorepo structure with `pnpm-workspace.yaml`
