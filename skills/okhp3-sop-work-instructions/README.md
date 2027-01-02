# okhp3-sop-work-instructions

SKILL.md-compatible agent skill for generating ISO 9001-compliant SOPs and role-scoped work instructions.

Part of the **BP-SKILL v0.2 Business Process Agent Skill Suite** — skill 12 in the 15-skill pipeline.

## What this skill does

Generates a structured SOP and optional per-role work instructions from a validated PNS. Follows ISO 9001 §7.5 documented information requirements. Produces:

- **`sop.md`** — full Standard Operating Procedure in Markdown
- **`work-instructions.md`**: role-scoped procedure excerpts, each linked to its parent SOP and step (optional)
- **`process-story.md`**: one page with what lies behind each step, and why it is done this way (optional). See [an example](assets/fixtures/process-story-example.md)
- **an agent skill**: a folder an AI agent loads to help somebody carry out the process (optional). See [an example](assets/fixtures/agent-skill-example.md)

## Scripts

```bash
node scripts/generate-sop.mjs <pns.yaml>
node scripts/check-work-instructions.mjs <work-instructions.md> <pns.yaml>
node scripts/generate-story-page.mjs <pns.yaml> [--picture process.svg]
node scripts/generate-agent-skill.mjs <pns.yaml> --out <folder> [--name skill-name] [--draft]
```

## Tests

```bash
node --test tests/*.test.mjs
```

## License

MIT
