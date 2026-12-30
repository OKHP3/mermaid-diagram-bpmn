# okhp3-visual-process-modeling

SKILL.md-compatible agent skill for generating, validating, and explaining Mermaid-native `process-map` diagrams.

Part of the **BP-SKILL v0.2 Business Process Agent Skill Suite** — skill 06 in the 15-skill pipeline.

## What this skill does

Converts a PNS into a `process-map` diagram with events, activities, gateways, data, pools, lanes, and message flows. Validates, normalizes, and repairs existing diagrams. Triggers `okhp3-decision-model-authoring` when ≥3 gateways are present. Produces:

- **`bpmn-beta.mmd`** — Mermaid-native BPMN diagram ready for the BPMN for Mermaid playground
- **`process-model.svg`** — rendered SVG (optional)
- **`process-model.bpmn`**: the same process as a BPMN 2.0 file for another tool (optional)

## Choose a view

Check the evidence for one question with the
[readiness checklist](references/diagram-readiness-checklist.md).
Use the [diagram type picker](references/mermaid-diagram-type-picker-prompt.md)
to select a view. The fictional example shows why a message timeline may be
supported while responsibility is still disputed. Keep non-BPMN views outside
Guided intake.

## Scripts

```bash
node scripts/validate-bpmn-beta.mjs <diagram.mmd>
node scripts/normalize-bpmn-beta.mjs <diagram.mmd>
node scripts/repair-bpmn-beta.mjs <diagram.mmd>
node scripts/lint-process-model.mjs <diagram.mmd>
node scripts/check-skill-map.mjs <skill-folder>
node scripts/bpmn-exchange.mjs <model.bpmn> <diagram.mmd> --report <report.json>
node scripts/bpmn-exchange.mjs <diagram.mmd> <model.bpmn>
```

`bpmn-exchange.mjs` opens files of Camunda Modeler, Signavio, Bizagi and other BPMN tools, and saves files for them.
[What comes along and what does not](references/bpmn-file-exchange.md). It is generated from `app/src/lib/exchange`.

`check-skill-map.mjs` is for people who write agent skills. Draw the workflow of a skill in its `SKILL.md`, give each
`call` a file `references/step-<id>.md`, and the check fails when the drawing and the files no longer agree.

## Tests

```bash
node --test tests/*.test.mjs
```

## License

MIT
