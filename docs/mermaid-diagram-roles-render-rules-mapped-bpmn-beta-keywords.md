---
title: "Color says how, role says what"
primary_topic: "Mermaid diagram roles and render rules mapped to bpmn-beta keywords"
source_platform: "Claude"
capture_mode: "export-excerpt"
completeness: "partial"
extraction_depth: "balanced"
requested_extraction_depth: "not supplied"
source_title: "Three-layer guardrail architecture for render safety"
source_date: "2026-06-20"
source_time_context: "June 18 to 20, 2026"
source_locator: "not supplied"
retention_decision: "redacted"
source_independence: "pass"
generated_at: "2026-12-30T06:21:28Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# Color says how, role says what

## Introduction

A prompt kit kept AI-drawn Mermaid diagrams in one house style with three layers: fixed configuration, a fixed list of node roles, and fixed styles for groups. A June review of that kit concluded that the list of roles was its best idea, because color rules say how a diagram looks and roles say what its parts mean. This extract keeps the method, tests its rendering rules on Mermaid 13, and shows how the ten process roles are written in `bpmn-beta`, where none of them needs a style line.

It also reports what happened next. The registry that the review asked for exists in ReFolDec. When this extract was written, on December 30, 2026, no other project used it. That day the project owner decided that ReFolDec's role names win over Theme Builder's, and [Theme Builder now uses them](https://github.com/OKHP3/mermaid-theme-builder/pull/182).

## Extraction profile

- **Requested depth:** not stated
- **Selected depth:** balanced
- **Selection basis:** the default, with the rendering rules tested one by one
- **Profile changes:** none
- **Focus areas:** the three layers, the roles, the rendering rules, and the plan for five repositories
- **Must preserve:** which claims were tested, which were only stated, and which turned out wrong
- **Safe exclusions:** the kit's own wording and color values, and background that isn't cleared for a public repository
- **Coverage rule:** every message and the whole kit were read; related turns are grouped
- **Not carried forward:** draft phrasing, praise, and offers of further work
- **Source-independence test:** pass

## Coverage accounting

| Material class | Assessed | Retained | Compressed | Omitted with reason | Missing or unavailable | Notes |
|---|---:|---:|---:|---:|---:|---|
| Messages | 18 | 11 | 5 | 2 | 0 | The two omitted messages aren't cleared for publication |
| Rich elements | 3 | 1 | 1 | 0 | 1 | See the element ledger |
| Render rules | 13 | 13 | 0 | 0 | 0 | All run on Mermaid 13.0.0 |
| Process roles | 10 | 10 | 0 | 0 | 0 | Mapped below |

## Source synopsis

The kit held eight prompts. Five drew a new diagram: architecture, process, sequence, timeline and relationship map. Three worked on an existing one: update it, restyle it, or repair it. Each prompt carried the same rules, so that a model couldn't choose its own colors, shapes or syntax.

The review compared the kit with BPMN for Mermaid, Mermaid Theme Builder and their skills. Theme Builder was already ahead on palettes and renderer profiles. The kit had something neither project had: a role system. The plan that followed put the shared definitions in ReFolDec first, then Theme Builder, BPMN for Mermaid and Skillz, and the public site last.

## Turn ledger

| Turn | Role | Role confidence | Boundary evidence | Content elements | Summary |
|---|---|---|---|---|---|
| T001 | user | high | Labeled, June 18, 2026 | E001 | Supplies the kit |
| T002 | mixed | high | Labeled, June 18 | none | Reviews the kit and finds three weak spots |
| T003 | mixed | high | Labeled, June 19 | none | Connects the kit to Theme Builder |
| T004 | mixed | high | Labeled, June 20 | none | Background; omitted |
| T005 | mixed | high | Labeled, June 20 | none | Compares the kit with both projects and finds the missing roles |
| T006 | mixed | high | Labeled, June 20 | none | Places the projects under ReFolDec |
| T007 | mixed | high | Labeled, June 20 | E002, E003 | Settles the order of work and prepares five build prompts |

## Content element ledger

| Element | Turn | Type | Owner | Fidelity | Source locator | Destination reference | Catalog action |
|---|---|---|---|---|---|---|---|
| E001 | T001 | file | user | text-extracted | not supplied | The three layers, render rules, roles | compress |
| E002 | T007 | text | user | text-extracted | not supplied | Decisions and rationale | retain |
| E003 | T007 | generated_file | assistant | referenced-not-supplied | not supplied | Plan and result | flag-missing |

## Normalization exceptions

- The five build prompts (E003) were described but their text wasn't in the conversation. Only their purpose is recorded here.
- Research steps between messages weren't shown. Claims that came from them were checked again or marked as stated.

## Value inventory

| Area | Extracted value | Claim class | Source support |
|---|---|---|---|
| Purpose | Stop AI-drawn diagrams from changing style each time | stated | E001 |
| Reasoning | Color and meaning are two separate sets of rules | stated | T005 |
| Outcome | The role registry was built in ReFolDec. Nothing else used it when this was checked | stated | [Registry](https://github.com/OKHP3/refoldec/blob/b0ba5401f42c9b87da89d7ad192ac99db1cc4d5a/semantic-class-registry/semantic-classes.json), searched December 30 |
| Correction | A directive beats front matter, not the other way round | stated | Tested below |
| Reusable asset | Render rules with results, and a role map for `bpmn-beta` | stated | Tested below |

### The three layers

| Layer | What it fixes | In a Mermaid flowchart | In `bpmn-beta` |
|---|---|---|---|
| Configuration | Theme, font, line and background colors | Front matter or an `init` directive | The same. Both reached the drawing in the test |
| Roles | What each node means | `classDef` and `class` | The keyword: `task:user`, `xor`, `end:error` |
| Groups | Zones, lanes and boundaries | `subgraph` with `style` | `pool` and `lane` |

The second row is the difference that matters. A flowchart needs a style line to say that a box is an approval or a system step, and nothing checks it. In `bpmn-beta` the keyword says it, the shape follows, and the parser checks it. `classDef`, `class`, `style` and `:::name` are all refused with an error that gives the line.

### Ten process roles in bpmn-beta

| Role | Meaning | Written as |
|---|---|---|
| `startend` | Where the process starts or ends | `start`, `end` |
| `step` | Work a person does | `task:user`, `task:manual` |
| `system` | Work a system does | `task:service`, `task:script` |
| `decision` | A branch | `xor`, `or`, `event-gateway` |
| `approval` | A sign-off | `task:user` followed by `xor`. BPMN has no approval shape |
| `handoff` | Work passes to someone else | A flow into another lane, or `~~>` to another pool |
| `data` | A record or a store | `data`, `store` |
| `note` | A side remark | `note` |
| `control` | A timer, signal or interruption | `boundary:timer`, `intermediate:signal` |
| `alert` | A failure | `boundary:error`, `end:error` |

A refusal isn't a failure. When a manager says no, the process worked. Give it an ordinary `end` with a clear name, and keep `end:error` for something that broke.

This example uses all ten and draws without a warning:

```bpmn-beta
process-map
accTitle: Access request with every process role
accDescr: A requester asks for access. A manager decides, with a reminder after two days. Approved requests go to the access system, which can fail.

pool team "Service team" {
  lane req "Requester" {
    start s1 "Access needed"
    task:manual t1 "Fill in request"
  }
  lane mgr "Manager" {
    task:user t2 "Review request"
    boundary:timer b1 "Two days" on t2 non-interrupting
    task:send t3 "Send reminder"
    end e3 "Reminder sent"
    xor g1 "Approved?"
    end e2 "Request rejected"
  }
  lane sys "Access system" {
    task:service t4 "Grant access"
    boundary:error b2 "Grant failed" on t4
    store d1 "Access log"
    end e1 "Access granted"
    end:error e4 "Access not granted"
  }
  s1 --> t1 --> t2 --> g1
  g1 --> t4: "yes"
  g1 --> e2: "no"
  b1 --> t3 --> e3
  t4 --> e1
  b2 --> e4
  t4 ..> d1
}

note n1 "Limits come from the access policy"
t2 --- n1
```

### Render rules, tested

The kit's rules came from diagrams that had failed. Each was run on Mermaid 13.0.0 in strict mode. The flowchart, sequence and timeline cases gave the same result on 11.12.2. The last column is this project's plugin, built from `c613d64`.

| Input | Flowchart, sequence or timeline | `bpmn-beta` |
|---|---|---|
| Parentheses in an unquoted label | Error | Error, asks for quotes |
| Parentheses in a quoted label | Draws | Draws |
| Semicolon in a label | Draws, quoted or not | Draws in quotes |
| `end` as a node id | Error | Draws |
| `end` as a label | Draws | Draws in quotes |
| Subgraph, or pool, never closed | Error | Error |
| **Same id with two labels** | **Draws, and the first label is lost** | Error, names both lines |
| **Class that was never defined** | **Draws unstyled, no message** | Not possible |
| Shape with no id, `(("Start"))` | Error | Not possible |
| **Stray `---` after the diagram** | Error in a flowchart and a sequence diagram. **A timeline draws it as an entry** | Error |
| Quotes around a timeline title | Draws, and the quotes show | Doesn't apply |
| Theme in front matter, or in a directive | Both work | Both work |
| Theme in both | The directive wins | The directive wins |

The bold rows matter most, because nothing tells the author. The kit forbade semicolons and any use of `end` as a label. A label needs neither rule on these versions. After a statement, a semicolon is harmless only in flowcharts and sequence diagrams. It breaks class, ER, Gantt, pie, journey, git, requirement and C4 diagrams, and shows up in the drawing of several others. A sequence message can't hold one. That was tested on December 31 with Mermaid 10.9.8, 11.17.2, 12.4.1 and 13.0.0, so the kit's rule against semicolons is a good default. Its own templates ended with a stray `---` and showed a shape without an id, so a model that copied them exactly would have produced a flowchart that doesn't draw.

### Plan and result

Checked on December 30, 2026, on the main branch of each repository.

| Repository | Planned | Found |
|---|---|---|
| ReFolDec | Fold contract, role registry, scope rules, no engine | Done. The [registry decision](https://github.com/OKHP3/refoldec/blob/b0ba5401f42c9b87da89d7ad192ac99db1cc4d5a/docs/adr/0002-semantic-class-registry-design.md) is dated June 20 |
| Theme Builder | Use a copy of the registry | Not done. It has [its own 16 classes](https://github.com/OKHP3/mermaid-theme-builder/blob/033967b9d3ac2ee117f7ad7ab157e2647c2a7b09/src/lib/theme-engine.ts#L581). Done later that day in [PR 182](https://github.com/OKHP3/mermaid-theme-builder/pull/182) |
| BPMN for Mermaid | Follow Mermaid's theme, share the vocabulary, point to the ancestry | Done, in the plugin and in [strategy.md](strategy.md) |
| Skillz | A skill that writes the five diagram types | No skill by that name. The architecture, BPMN and data skills cover part of it |
| Public site | A ReFolDec page, and the ancestry on the BPMN page | Not found on December 30. PathScrib-R has its own page. The BPMN page names the ancestry since [PR 402](https://github.com/OKHP3/overkill-hill/pull/402) |

### The registry had not reached its users

**Update, December 30, 2026:** [Theme Builder PR 182](https://github.com/OKHP3/mermaid-theme-builder/pull/182) closed this gap. Theme Builder offers the registry's 19 names and keeps its own colors, and its governance template uses the same names. The rest of this section describes the state before that change.

The registry defines 22 entries under 19 names. Theme Builder's 16 classes share six of them: `actor`, `boundary`, `control`, `log`, `question` and `scope`. The governance skill's [profile template](https://github.com/OKHP3/mermaid-theme-builder/blob/033967b9d3ac2ee117f7ad7ab157e2647c2a7b09/skills/okhp3-mermaid-governance/references/profile-template.md) lists six names and shares two, `decision` and `external`. A branch is `decision` in one, `gate` in another. This is the drift the plan was meant to prevent.

Three details needed a decision. [Registry 2.0.0](https://github.com/OKHP3/refoldec/pull/32) settled all of them on December 31. As found:

1. **Its style patterns can't be pasted into a flowchart.** They use `var(--token-...)`, and Mermaid 11.12.2 and 13.0.0 both refuse the parenthesis. The registry says each project must first put real colors in, which is right. The decision record says a missing color falls back to a default, which is not what happens.
2. **`question` and `alert` use the same color token.** The kit kept its warning color for risk alone, so that an open question never looked like a failure.
3. **The registry says `bpmn-beta` applies role classes to nodes.** It doesn't, and by design it can't. The table above is the accurate statement.

## Decisions and rationale

| Decision | Reason | Class |
|---|---|---|
| Roles are defined apart from colors | A role keeps its meaning when the palette changes | stated |
| ReFolDec owns the roles, Theme Builder owns the colors | One definition, with the color added at the last step | proposal, since built that way in ReFolDec |
| ReFolDec's role names win over Theme Builder's | They are defined apart from color. Theme Builder's list mixes in style names such as `deepBlue` and `redDash` | stated, December 30 |
| Shared definitions come before the projects that use them | Separate agents would each invent their own version | stated |
| ReFolDec stays a set of documents for now | An engine would take the effort the working parts need | stated |
| The public site is updated last | It should describe settled work | stated |
| PathScrib-R and Flowpilot Scribbler are ancestry, not code | They led to this project but aren't part of it | stated |

The owner's order was ReFolDec, Theme Builder, BPMN for Mermaid, Skillz, then the public site. A palette with color values in ReFolDec was left as an open question. The registry that was built has none.

## Actionable handoff

- **Current state:** method and tests recorded. Theme Builder and its governance template use the registry's names
- **Resume point:** none. Every action below is done
- **Required context:** this document and the registry

| Action | Owner | Status | Dependencies | Evidence or acceptance condition |
|---|---|---|---|---|
| Choose one list of role names | project owner | done, December 30 | none | ReFolDec's names were chosen |
| Move Theme Builder and the governance template to those names | project owner | done, December 30 | none | [PR 182](https://github.com/OKHP3/mermaid-theme-builder/pull/182). Three old names were renamed and seven style names retired. Saved diagrams keep their old names and look until someone renames them |
| Bring the Skillz copies of the Theme Builder skills up to date | project owner | done, December 31 | none | [Governance skill](https://github.com/OKHP3/skillz/pull/426) and [theme skill](https://github.com/OKHP3/skillz/pull/428) use the registry's names |
| Correct the fallback claim and the `bpmn-beta` statement in ReFolDec | project owner | done, December 31 | none | [PR 32](https://github.com/OKHP3/refoldec/pull/32). Both match the tests above |
| Give `question` its own token | project owner | done, December 31 | none | [PR 32](https://github.com/OKHP3/refoldec/pull/32). `alert` is the only role with the alert token, and a test keeps it so. Theme Builder copies it in [PR 195](https://github.com/OKHP3/mermaid-theme-builder/pull/195) |
| Add the repeated id to the Mermaid repair skill, and correct its advice on semicolons | project owner | done, December 31 | none | [Theme Builder PR 195](https://github.com/OKHP3/mermaid-theme-builder/pull/195), copied to Skillz in [PR 433](https://github.com/OKHP3/skillz/pull/433). The skill names the lost label. The first plan was to drop the semicolon advice. The tests showed that most diagram types need it, so it now depends on the type |
| Put the ancestry on the site's BPMN page | project owner | done, December 31 | none | [PR 402](https://github.com/OKHP3/overkill-hill/pull/402). The page names PathScrib-R and Flowpilot Scribbler |

## Reusable methods and assets

A checklist for any prompt that asks a model for Mermaid text:

1. Give the configuration block and say it can't be edited.
2. List the allowed roles, each with one sentence of meaning. Leave the choice of role to the model and the look to the block.
3. Ask for quotes around every label.
4. Ask for the whole diagram, never a fragment.
5. When updating, freeze the style. When repairing, freeze the style and the content.
6. Draw the template itself before sharing it. A broken template teaches the broken form.
7. Check for repeated ids and undefined classes by hand or by script. Mermaid reports neither.

Use one form of configuration, not both. If a host needs the directive, the directive is the one that counts.

## Open questions and limits

- Most tests cover the engine at two versions, and the semicolon tests cover four. No particular host, such as a wiki or an office suite, was tried.
- The table of planned work rests on searches of each main branch. Work under another name or on another branch would be missed.
- The three details about the registry were corrected in ReFolDec on December 31.

## Rehydration test

| Test | Result | Evidence or gap |
|---|---|---|
| A reader can explain the objective without the source platform | pass | Introduction |
| Decisions and consequential rationale are recoverable | pass | Decisions and rationale |
| Current state and next action are unambiguous | pass | Actionable handoff |
| Retained assets are available or missing assets are explicitly cataloged | pass | E003 is marked as missing |
| No source account, thread, project, canvas, or connector is a runtime dependency | pass | Every action points to a public repository |

- **Overall source-independence result:** pass
- **Blocked capability, if any:** none. The missing build prompts would only be needed to repeat them word for word

## Provenance and retention

- **Capture boundary:** one conversation of 18 messages and one attached document, read in full
- **Completeness:** partial, because the five build prompts weren't supplied
- **Source time context:** June 18 to 20, 2026; tests and repository checks on December 30, 2026; semicolon tests and the last actions on December 31, 2026
- **Retention decision:** redacted
- **Source caveats:** the conversation and the kit are private. The kit's wording and colors aren't reproduced
