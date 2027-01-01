# The plugin release, as a record and as a skill

This is the first real process that went from a record to an agent skill here: publishing a new version of the plugin to npm.

| File | What it is |
|---|---|
| [`pns.yaml`](pns.yaml) | The record: steps, roles, decisions, rules and what to do when something fails |
| [`bpmn-plugin-release/SKILL.md`](bpmn-plugin-release/SKILL.md) | The skill that was generated from it. An agent can follow it with you |

**Both are drafts.** The maintainer hasn't confirmed the record yet. Until then, the
[release checklist](../../app/docs/release-checklist.md) decides, and the skill isn't installed for agents.

The record comes from that checklist, the [publish workflow](../../.github/workflows/publish-npm.yml) and the release of 0.4.1.
Five questions in it are for the maintainer. They are at the end of the skill, under "Not settled yet".

## Change it

Correct the record, never the skill. Then write the skill again from the repository root and read what changed:

```bash
rm -r docs/release-process/bpmn-plugin-release
node skills/okhp3-sop-work-instructions/scripts/generate-agent-skill.mjs docs/release-process/pns.yaml --out docs/release-process --draft
git diff docs/release-process
```

`pnpm run skill:validate:test` fails when the two don't match.

## When the maintainer has confirmed it

1. Answer the open questions in the record, and set its `status` to `validated`.
2. Write the skill again with the commands above, but without `--draft`, and take `draft: true` out of `scripts/release-process.test.mjs`.
3. Copy the folder `bpmn-plugin-release` to `.agents/skills/` and refresh the catalog there, as
   [`AGENTS.md`](../../AGENTS.md) describes.
