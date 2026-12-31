# Installing BP-SKILL

Platform-specific installation instructions for the BP-SKILL v0.3 Business Process Agent Skill Suite.

---

## What the Agent Skills standard is

The [Agent Skills open standard](https://agentskills.io) defines a portable format for agent instructions. A skill is a folder. It holds a `SKILL.md` file and, when it needs them, `references/`, `scripts/`, `assets/` and other files. The agent reads each skill's name and description first, loads `SKILL.md` when the request fits, and opens the other files as the instructions call for them.

The [specification](https://github.com/agentskills/agentskills/blob/main/docs/specification.mdx) requires two frontmatter fields, `name` and `description`. `license`, `compatibility`, `metadata` and `allowed-tools` are optional. The BP-SKILL fields, such as `version`, `triggers`, `consumes` and `produces`, are this project's own and sit under `metadata`. An agent decides from the `description`, not from `triggers`.

The format is shared. The folder each agent reads is not, so copy the skill to the folder your agent uses.

---

## Install a skill

Copy the whole folder, not only `SKILL.md`. Every BP-SKILL package has supporting files that its instructions point to, and several run scripts from their own folder. The scripts need Node.js.

```bash
# From the root of your project
git clone --depth 1 https://github.com/OKHP3/mermaid-diagram-bpmn.git /tmp/bpmn-for-mermaid
mkdir -p .claude/skills
cp -R /tmp/bpmn-for-mermaid/skills/okhp3-visual-process-modeling .claude/skills/
```

Change `.claude/skills` to your agent's folder from the table below, and the skill name to any folder in [`skills/`](../skills).

### With the skills installer

The [`skills` command line tool](https://github.com/vercel-labs/skills) copies a skill for you. It needs Node.js 22.20 or later. Point it at the `skills` folder of this repository:

```bash
npx skills add https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills --skill okhp3-sipoc-generation -a claude-code
```

Leave out `--skill` to choose from the 20 packages. Use the address above and not the short `OKHP3/mermaid-diagram-bpmn`. The short form also lists the skills in `.agents/skills`, which the maintainers use to work on this repository. Checked with version 1.13.1 on December 31, 2026.

The tool belongs to Vercel, and it sends anonymous usage data to them. Set `DISABLE_TELEMETRY=1` to stop that. Copying the folder by hand, as above, sends nothing.

### Where each agent looks

These folders come from each vendor's documentation, read on December 30, 2026.

| Agent | In a project | For every project | Source |
|---|---|---|---|
| Claude Code | `.claude/skills/` | `~/.claude/skills/` | [Claude Code docs](https://code.claude.com/docs/en/skills) |
| OpenAI Codex | `.agents/skills/` | `~/.agents/skills/` | [OpenAI docs](https://learn.chatgpt.com/docs/build-skills) |
| GitHub Copilot in VS Code | `.github/skills/` | `~/.copilot/skills/` | [VS Code docs](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference) |
| Gemini CLI | `.gemini/skills/` or `.agents/skills/` | `~/.gemini/skills/` or `~/.agents/skills/` | [Gemini CLI docs](https://geminicli.com/docs/cli/skills/) |
| Cursor | `.cursor/skills/` or `.agents/skills/` | `~/.cursor/skills/` or `~/.agents/skills/` | [Cursor docs](https://cursor.com/docs/skills) |

A plain `skills/` folder at the project root is where this repository keeps its sources. None of the agents above lists it as a place it looks.

### Check the install

For `okhp3-visual-process-modeling`, run its validator on one of the repository's examples:

```bash
node .claude/skills/okhp3-visual-process-modeling/scripts/validate-bpmn-beta.mjs \
  /tmp/bpmn-for-mermaid/app/examples/08-purchase-order-approval.mmd
```

It should print `process-map check: PASS`. Then start a new agent session and name the skill in your request.

---

## Download from the browser

The [skills browser](https://okhp3.github.io/mermaid-diagram-bpmn/skills) offers lighter downloads. They are useful for reading and for skills you will use without their scripts.

- **Download the Suite** gives a ZIP with the 15 `SKILL.md` files, four worksheets, the context templates and the PNS template. It leaves out the scripts and most references. The ZIP already has a `skills/` folder inside, so extract it somewhere else and copy the folders inside `skills/` to your agent's folder. Extracting it straight into `~/.claude/skills/` would put the skills one level too deep.
- **Guided intake** at [`/intake`](https://okhp3.github.io/mermaid-diagram-bpmn/intake) packages the five intake skills with their scripts, in the right folder for Claude Code, Codex or Copilot.
- **Download SKILL.md** saves one skill's instructions and nothing else.

---

## Agents without a skills folder

Give the agent [`docs/guide/agents.md`](guide/agents.md) as an attachment or pasted text. It is a single page that teaches an agent to write and repair `process-map`. It doesn't carry the skills' scripts, so check the result in the [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground).

Some hosted agents take a skill as an upload. Perplexity, for example, [accepts a `.zip` with `SKILL.md` at its root](https://www.perplexity.ai/help-center/en/articles/13914413-how-to-use-computer-skills), up to 10 MB. Upload rules change, so check your host's own page. These uploads haven't been tested with this suite.

---

## Verifying a skill installed correctly

An installed skill can activate on its own when your request fits its description. That is the agent's choice, so name the skill when you want to be sure.

Signs a skill has activated:
- The agent's response references the skill name or the output artifact (e.g. "I'll start with the Process Intake Record")
- The agent follows the structured procedure described in the SKILL.md steps
- The agent produces output in the format declared in `metadata.produces`

If a skill does not activate, check:
- The `SKILL.md` file is in the correct directory for your platform
- The file is named exactly `SKILL.md` (not `skill.md` or `SKILL.MD`)
- The session was started fresh after placing the file (some runtimes cache the skills directory at session start)

---

## Installing the full suite vs individual skills

**Individual skills** are appropriate when you want to use one or two specific stages of the pipeline — for example, generating a process-map diagram from an existing process description (skill 06) or generating a SIPOC from an existing PNS.md (skill 14).

**The full suite** is appropriate when you want to run a complete process documentation engagement from intake to publication handoff. All 15 skills work together via PNS.md as the shared handoff artifact. Running the full suite in order produces a complete, validated process documentation package.

---

## Populating the variable layer

The 9 variable files in `context/` tailor the skill outputs to your organisation. Complete them in this order:

1. `organization-profile.md` — company name, industry, maturity level, process owner title, primary language
2. `role-dictionary.md` — named roles with stable IDs and RACI defaults
3. `process-taxonomy.md` — APQC PCF hierarchy mapped to your internal process names
4. `sector-context.md` — industry-specific vocabulary and regulatory standards
5. `regional-context.md` — jurisdiction, language variants, compliance frameworks
6. `compliance-controls-registry.md` — internal control IDs and GRC framework mappings
7. `integration-registry.md` — named systems with stable IDs referenced in process steps
8. `notation-preferences.md` — diagram notation, renderer target (process-map by default), palette
9. `business-glossary-and-rulebook.md` — controlled vocabulary and business rules

**Minimum viable configuration:** Files 1 and 2. The remaining 7 are optional until the skills that specifically consume them are triggered. See [docs/variable-layer-guide.md](./variable-layer-guide.md) for field-level documentation.

Download all 9 templates from the [skills browser](https://okhp3.github.io/mermaid-diagram-bpmn/skills) (Variable Layer tab).

---

## Troubleshooting

**Skill not triggering**

The agent compares your request with the skill's `description`. First check that the folder is one your agent reads. Then rephrase the request to match the description, or name the skill explicitly: "Use the okhp3-process-narrative-authoring skill to...".

**SKILL.md parse error**

If your agent runtime reports a parse error on a SKILL.md file, check that:
- The YAML frontmatter delimiters (`---`) are present and correctly formatted
- No tabs are used in the YAML block (spaces only)
- `name` and `description` are present, and `name` matches the folder name
- Values under `metadata` are strings, such as `"0.3.0"` and not `0.3`

**Missing variable file reference**

If a skill output contains placeholder text like `[see organization-profile.md]` or `[role not defined]`, the referenced variable file either does not exist or is incomplete. Check which file is referenced in the skill's `metadata.consumes` field (visible on the skill detail page) and populate the missing fields. The skill will produce generic output when variable files are absent — it will not fail.
