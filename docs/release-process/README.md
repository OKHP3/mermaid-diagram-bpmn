# The plugin release, as a record and as a skill

This is the first real process that went from a record to an agent skill here: publishing a new version of the plugin to npm.

| File | What it is |
|---|---|
| [`pns.yaml`](pns.yaml) | The record: steps, roles, decisions, rules and what to do when something fails |
| [`.agents/skills/bpmn-plugin-release/SKILL.md`](../../.agents/skills/bpmn-plugin-release/SKILL.md) | The skill that was generated from it. An agent in this repository loads it when a release is due |

The maintainer confirmed the record on January 1, 2027. No release has been done with the skill yet. Where it differs from the
[release checklist](../../app/docs/release-checklist.md), the checklist decides.

The record comes from that checklist, the [publish workflow](../../.github/workflows/publish-npm.yml), the release of 0.4.1 and
the maintainer's answers.

## Change it

Correct the record, never the skill. Then write the skill again from the repository root and read what changed:

```bash
rm -r .agents/skills/bpmn-plugin-release
node skills/okhp3-sop-work-instructions/scripts/generate-agent-skill.mjs docs/release-process/pns.yaml --out .agents/skills
git diff .agents/skills/bpmn-plugin-release
```

Then refresh the catalog in `.agents/skills/`, as [`AGENTS.md`](../../AGENTS.md) describes. To see whether the record and the skill match:

```bash
node skills/okhp3-sop-work-instructions/scripts/check-agent-skill.mjs docs/release-process/pns.yaml .agents/skills/bpmn-plugin-release
```

`pnpm run skill:validate:test` runs the same check, also in CI. A change to who decides something needs the maintainer's yes first.
