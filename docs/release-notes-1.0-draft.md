# Release notes for 1.0 (draft)

**Not released.** Drafted December 31, 2026, from the changelog. The version on npm is 0.4.0. Text in [brackets] has to be filled in or
decided first.

## Before these notes can be used

- [x] The owner decides what 1.0 stands for. Decided 2026-12-31: a stable plugin of its own, with a frozen syntax and a stable npm
      release (DEC-041).
- [ ] The owner agrees to the promise about the syntax below.
- [ ] The [benchmark](../benchmarks/process-map-generation/README.md) and one [screen reader session](experience-evaluation.md) are run, or
      the notes keep saying that they were not.
- [ ] `CHANGELOG.md` has a 1.0.0 entry, and the [release checklist](../app/docs/release-checklist.md) is done.

---

# BPMN for Mermaid 1.0.0

[Date]. Needs Mermaid 13.

BPMN for Mermaid draws business processes from plain text. It covers a documented BPMN 2.0 descriptive subset. It is a community
plugin, and not part of Mermaid.

```process-map
process-map
accTitle: Expense report
accDescr: An employee submits a report. A manager approves it, or it goes back.

start s1 "Expense incurred"
task:user t1 "Submit report"
task:user t2 "Review report"
xor g1 "Approved?"
end e1 "Expense paid"

s1 --> t1 --> t2 --> g1
g1 --> e1: "yes"
g1 --> t1: "no"
```

## What 1.0 promises [to be agreed]

- A diagram that 1.0 reads without an error keeps its meaning in every 1.x version. The drawing can still get better, so positions and sizes can change.
- New syntax can come in any 1.x version. Syntax goes away only in 2.0, after a warning in at least one version before it.
- `bpmn-beta` as the first word stays readable for as long as such text reaches this plugin.

## What came since the first release

| Since | What |
|---|---|
| 0.2.0 | Mermaid 13. Events with triggers, data, notes, groups. Every line is read or reported. Layout across pools and lanes. A drawing in text characters. Editor support |
| 0.3.0 | Levels of detail in one text, folding, links from a step to a page, numbered steps |
| 0.4.0 | The first word is `process-map` |
| 0.4.1 | Pool, lane and step outlines that can be seen in every theme. Element names that a screen reader may no longer skip |
| 1.0.0 | The promise about the syntax above |

## If you upgrade

- **From 0.4.1:** nothing to change in your diagrams.
- **From 0.4.0:** nothing to change in your diagrams. The root of the drawing has `role="graphics-document"` instead of `role="img"`, which can matter
  to tests and style sheets.
- **From 0.2 or 0.3:** `npx @okhp3/mermaid-diagram-bpmn docs --new-keyword` changes the first word in a folder of files.
- **From 0.1:** move to Mermaid 13 first.

## Known limits

- The direction is left to right only, and lanes have one level.
- GitHub and other sites that draw Mermaid on their own don't load plugins. Share the SVG or the text drawing there.
- Nothing runs a process, and the package neither reads nor writes BPMN XML. The [coverage table](../app/docs/conformance.md) lists each element.
- [No diagram has been tried with a screen reader user.]
- [Generation by language models has not been measured.]
