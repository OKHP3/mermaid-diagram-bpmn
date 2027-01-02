# okhp3-process-validation-scoring

SKILL.md-compatible agent skill for orchestrating the V1–V9 validation suite across all BP-SKILL artifacts.

Part of the **BP-SKILL v0.2 Business Process Agent Skill Suite** — skill 10 in the 15-skill pipeline.

## What this skill does

Runs 9 validation rules across PIR, PNS, and BPMN artifacts and produces a composite quality score with band classification (A–D). Produces:

- **Validation report** — per-artifact scores, rule-level findings, and `ready_for_publication` gate
- **Quality band** — A (90–100), B (75–89), C (50–74), D (0–49)

## Scripts

```bash
node scripts/run-validation-suite.mjs --pir <pir.yaml> --pns <pns.yaml> [--bpmn <bpmn.mmd>]
```

It exits 0 with no validation errors, 1 with errors, and 2 for bad arguments or a file it cannot read.

While you draw, check only that each answer of a decision leads where the process record sends it:

```bash
node scripts/compare-answers.mjs --pns <pns.yaml> --bpmn <bpmn.mmd>
```

It exits 1 when there is an error or a warning, and names every decision that it could not compare.

To check that an agent skill still says what the diagram says, without a process record:

```bash
node scripts/compare-skill.mjs --skill <SKILL.md> --bpmn <bpmn.mmd>
```

It lists steps, decisions and answers that only one side has, swapped answers, and other roles, names or next steps. A note names each part of the flow that it could not compare. The last line says what it never compares, such as rules, checks and exceptions.

## Tests

```bash
node --test tests/*.test.mjs
```

## License

MIT
