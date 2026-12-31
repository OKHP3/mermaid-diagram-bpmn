# Comparison rules

## Inputs and scope

Provide two or more distinct labels as `Label=path` arguments. Quote the
whole argument when the label or path contains spaces. Read each labeled
`pns.yaml` with the bundled reader, normalize supported legacy spellings and
validate using the shared V1 through V7 checks. Keep the process revision
(`version`) separate from the schema revision (`pns_version`).

The helper checks the process ID, name, trigger, inputs, outputs and completion
criteria. It stops if any of these differ or lack evidence. If the analyst can
confirm an equivalent boundary, include their explanation with `--scope`.
The report retains the original fields and which ones needed confirmation.
Two people who describe the same process rarely use the same sentence for its
trigger or completion, so expect to need `--scope` whenever the records have
separate authors. Any of these fields that differs also gets a row of its own
under Process, and so do the resources, responsibilities and risks.
A scope note never filters out extra steps. If only a subset is comparable,
request records scoped to that subset before comparing.

### Gaps in a source

Validation requires a value in some fields that a source may never mention,
such as the process owner or the accountable role of each step. Write
`Not recorded` there, or give a role that name. The helper also reads
`Not stated`, `Not documented`, `Not specified`, `Not known`, `Undocumented`,
`Unknown`, `TBD`, `To be confirmed`, `To be decided` and `To be determined`
this way. A marked gap is undocumented,
even when every source has it. It is never a shared fact or a difference.
In a waiver, these words leave the control unresolved.

## Alignment

The helper sorts labels so the order of the arguments cannot select a
baseline. It groups steps by exact descriptions with whitespace trimmed.
It compares recorded inputs, systems, outputs and destinations, including the
next listed activity when the PNS implies it. The helper flags mismatched
inputs or outputs, reused IDs with different descriptions and repeated labels
for review. A source that records no inputs or outputs is silent, which is a gap
and no mismatch.
A diagram-derived flow with unstated routes requires a manual check.

A reused ID is a clue only between records that share a numbering, as two
revisions of one record do. The helper takes that to be so when at least half
of the IDs two records have in common name the same thing, counting steps, roles,
decisions, rules, exceptions, controls and measures. Separate records all start
at `act-001`, so there the ID says nothing. A revision that rewords more than
that shows each changed step as recorded in one version only. Pair those steps
in a review file.

Review actions in context. A matching description alone can hide different
purposes. For a changed name, check the predecessor, inputs, outputs and
destinations with the source owner. A missing match might represent an
omission, a rename, or one step split across several tasks. Keep all
candidates separate until reviewed. A difference in wording alone is a
difference in the records.

### Optional decisions from the analyst

Use `--review review.json` for explicit decisions made outside the source
files. This illustrative example assumes that South also supplied a business
rule with ID `rule-021`. That rule is intentionally absent from the example
fixtures, so the helper rejects this review against those fixtures.

```json
{
  "matches": [
    { "name": "Review request", "steps": { "North": "act-003", "South": "act-006" } }
  ],
  "absences": [
    { "source": "South", "dimension": "Controls", "topic": "Second sign-off", "rule": "rule-021" }
  ]
}
```

Either list can be omitted. A match uses one original ID per label and pairs
one kind of item. Besides `steps`, a match can hold `roles`, `decisions`,
`exceptions`, `controls` or `measures`. Without it, two sources that word the
same control differently appear in two rows, each with a gap on the other side.

```json
{
  "matches": [
    { "name": "Approver", "roles": { "North": "reviewer", "South": "approver" } },
    { "name": "Second sign-off", "controls": { "North": "ctrl-003", "South": "ctrl-001" } }
  ]
}
```

Business rules follow the steps they apply to and need no match. The report
lists every confirmed match with the wording each source uses. If a third
source uses the same name, its item stays unresolved until the analyst
includes it in the match.
The helper preserves the original evidence and rejects unknown or reused
references. For an absence, quote an existing row's exact dimension and
topic. First verify that a sourced business rule explicitly says the item
does not occur in that version. The helper checks the reference and
displays the rule. Only a person can confirm its meaning. An empty section
or a waiver never supplies this confirmation. Record contradictory evidence
as a conflict and request clarification.

## Evidence by dimension

| Dimension | Compare | Preserve |
|---|---|---|
| Process | Identity, trigger, inputs, outputs, completion, resources, responsibilities and risks. Only fields that differ get a row | The original wording of each field |
| Steps | Actions, preconditions, inputs, systems, outputs, postconditions and next steps | Start, branches, loops and end conditions |
| Roles | Process owner, actor and responsible, accountable, consulted and informed roles | Activity IDs and the role register |
| Decisions | Conditions, outcomes, destinations and business rules | Source rules and branch labels |
| Exceptions | Triggers, handling, ownership and escalation | Exceptions with no clear counterpart |
| Controls | Coverage, policy reference and waiver text | Missing sections, ambiguity and explicit exceptions |
| Timing | Time KPIs and explicit duration, cycle time, deadline, SLA or timeout fields | Targets, observations, units, formulas and data sources |

Rules that apply to the same activities are compared together. Changing
their order preserves the finding and keeps each rule with its citation.
Duplicate IDs within an evidence section must be corrected before comparison.

Timing detection uses explicit activity fields and time terms in KPI metadata.
For example, `24h` states a duration. “Second review” alone describes a stage.
Review timing embedded in prose separately. Never infer a duration from
reporting frequency, equate different calendars, or rank a shorter target
as superior. Unrecognized waiver terms remain unresolved.

## Output and checks

The Markdown and YAML reports describe the same sources, scope checks,
row counts, findings, evidence and follow-up questions. The report also
retains each source's open questions with the label and original reference.
Each row has one cell per source. A cell cites the section and ID or field,
using a zero-based index if an optional item ID is missing. An undocumented cell cites the
section searched. A row can have both a documented difference and an open
question. Shared means equivalent reported values across the peers after
alignment. It makes no claim about undocumented facts.

The finding names the parts behind it, as in `same (systems), different
(wording, next step), undocumented (outputs)`. A part that only some sources
mention is undocumented for the others and does not count as a difference.
A row with only `different (next step)` usually means that a neighbor was added
or removed. One with only `different (cited source)` is the same rule with
another citation. In the YAML, `agrees` and `differs` list the parts of each row, and
`not_recorded` lists them for a cell.

A source line also names what its record holds and the helper leaves out:
systems and integrations, step stories, levels of detail and measures that
have nothing to do with time. Compare those by hand when they matter.

Use `--help` for syntax. The helper writes only to standard output. A failed
input or review produces a diagnostic on standard error and exits nonzero.
Use the same records and review decisions when rendering the two formats.
