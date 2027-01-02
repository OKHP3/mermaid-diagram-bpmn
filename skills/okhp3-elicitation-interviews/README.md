# okhp3-elicitation-interviews

SKILL.md-compatible agent skill for planning and facilitating structured process elicitation sessions.

Part of the **BP-SKILL v0.2 Business Process Agent Skill Suite** — skill 03 in the 15-skill pipeline.

## What this skill does

Use an existing Process Intake Record (PIR) to plan a workshop or interview.
The generator writes questions, follow-up probes and expected evidence to
standard output. The facilitator records the answers separately.

## Try a role interview

```bash
node scripts/generate-question-plan.mjs assets/fixtures/interview-pir.yaml --role role-lead
node scripts/generate-question-plan.mjs assets/fixtures/interview-pir.yaml --owner
node scripts/generate-question-plan.mjs assets/fixtures/interview-pir.yaml
```

The first plan asks the booking lead about approval authority and the
recorded decision step. The second asks about responsibility for the whole
process. The last lists only the outstanding questions in this example.

To use your own PIR, substitute its path and choose one exact
`actors[].role_id` or the declared `process_owner`. For automated steps,
interview a human operator. See [the interview guide](SKILL.md#interview-one-role)
for the manual prompts and how to retain the evidence behind each question.

## Follow one case

Use the [interview prompt](references/process-capture-interview-prompt.md)
to walk through a case with one role at a time. Keep disputed accounts on an
[open questions card](references/ambiguity-open-questions-template.md).
Practice with fictional return R17 if you lack a case cleared for sharing.

## Tests

```bash
node --test tests/*.test.mjs
```

## License

MIT
