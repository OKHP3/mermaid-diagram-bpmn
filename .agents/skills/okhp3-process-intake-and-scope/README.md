# okhp3-process-intake-and-scope

SKILL.md-compatible agent skill for structured business process intake and scope definition.

Part of the **BP-SKILL v0.2 Business Process Agent Skill Suite** — skill 01 in the 15-skill pipeline.

```
okhp3-process-intake-and-scope  →  okhp3-stakeholder-and-role-mapping  →  okhp3-elicitation-interviews
      (PIR)                        (stakeholder register)              (question plan)
                                               ↓
                                    okhp3-process-narrative-authoring  →  okhp3-visual-process-modeling  →  …
```

## What this skill does

Guides an agent through structured process intake using BABOK v3 elicitation techniques. Produces:

- **Process Intake Record (PIR)** — structured YAML capturing trigger, actors, inputs, outputs, steps, exceptions, business rules, systems, and controls
- **PIR validation report** — completeness score with `ready_for_narrative` gate

## Start from a photo or sketch

Use the [visual intake procedure](references/visual-intake.md) with an
image-capable agent or a human transcription. The [sample draft](assets/fixtures/intake-tool-sketch.yaml)
shows how to keep an uncertain branch open. The scripts below work on the
text record. They perform no image recognition.

## Scripts

```bash
node scripts/generate-pir.mjs [process-name]
node scripts/validate-pir.mjs <pir.yaml>
node scripts/score-intake-completeness.mjs <pir.yaml>
```

## Tests

```bash
node --test tests/*.test.mjs
```

## License

MIT
