# Reference models of the BPMN Model Interchange Working Group

These files hold the 22 reference models of the
[BPMN MIWG test suite](https://github.com/bpmn-miwg/bpmn-miwg-test-suite), written in `process-map`. The working
group publishes them so that BPMN tools can compare what they read and write. Here they measure something
else: which parts of real BPMN models this language can say, and which it cannot.

**Source and license:** the folder `Reference` at commit `4d7d9ffd33387613bf865d791c84c0c67ced03a3`
(2026-12-07), by the BPMN Model Interchange Working Group, under the
[Creative Commons Attribution 3.0 License](https://creativecommons.org/licenses/by/3.0/). The text files and
`expected.json` in this folder are adaptations under the same license. Changes: BPMN XML was rewritten as
text, ids were shortened, and positions, execution data and documentation were left out.

**`expected.json`** counts what each model draws, by type, and lists the names. It was made from the shapes
and edges in the published XML, apart from the text files, so the two can disagree. `missing` says what a
text file cannot express. The table is in [`app/docs/conformance.md`](../../../../../docs/conformance.md).

Passing these tests is not a result in the working group's own interchange tests, which need BPMN XML.

**`published/`** holds four of the files unchanged, as the working group published them, under the same license.
`bpmn-exchange.test.ts` opens them and compares the result with `expected.json`.
