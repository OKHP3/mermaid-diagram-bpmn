# Installing BP-SKILL

Platform-specific installation instructions for the BP-SKILL v0.3 Business Process Agent Skill Suite.

---

## What the Agent Skills standard is

The [Agent Skills open standard](https://agentskills.io) defines a portable format for AI agent instruction sets. A skill is a folder with a `SKILL.md` file. Its frontmatter gives a name and a description, and its body gives the instructions. The agent keeps the name and description in context, loads the body when a request matches, and opens the skill's `references/`, `scripts/` and `assets/` only when it needs them.

Anthropic created the format and published it as an open standard in December 2025. Since October 2026 it belongs to the [Agentic AI Foundation](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation), part of the Linux Foundation.

The file format is shared. The install folder and the way a skill is discovered, activated and run are up to each platform, so the same skill can behave differently from one to the next.

The BP-SKILL skills follow the base format and keep their own fields (`bp_skill_version`, `standards_refs`, `consumes`, `produces`, `depends_on`) under `metadata`, where the standard allows them.

---

## Installing the full suite

### Option A: Copy the complete folders from the repository (recommended)

This is the only option that includes every skill's scripts, references and assets.

```bash
# From the root of your project. Set the folder your platform reads (see the table below).
SKILLS_DIR=.agents/skills

git clone --depth 1 https://github.com/OKHP3/mermaid-diagram-bpmn.git /tmp/bpmn-for-mermaid
mkdir -p "$SKILLS_DIR" context
cp -R /tmp/bpmn-for-mermaid/skills/okhp3-* "$SKILLS_DIR"/
cp -n /tmp/bpmn-for-mermaid/context/*.md context/
```

The repository also holds five supplemental skills beside the 15 core ones. Copy single folders if you want fewer. The scripts need Node.js.

### Option B: Download from the browser (for evaluation)

Visit [okhp3.github.io/mermaid-diagram-bpmn/skills](https://okhp3.github.io/mermaid-diagram-bpmn/skills) and use the "Download the Suite" button. The ZIP has the 15 `SKILL.md` files, the intake worksheets and the nine variable layer templates. It leaves out scripts and most references. Move the skill folders into the folder your platform reads.

### Option C: One SKILL.md with curl

```bash
SKILLS_DIR=.agents/skills
SKILL=okhp3-process-narrative-authoring

mkdir -p "$SKILLS_DIR/$SKILL"
curl -fsSL -o "$SKILLS_DIR/$SKILL/SKILL.md" \
  "https://okhp3.github.io/mermaid-diagram-bpmn/skills/$SKILL/SKILL.md"
```

This gets the instructions only. A step that names a script or a reference file will not find it.

---

## Where each platform reads skills

Checked against each vendor's documentation on December 29 and 30, 2026. A bare `skills/` folder isn't in any of these lists.

| Platform | Project folder | Personal folder | Source |
|---|---|---|---|
| Claude Code | `.claude/skills/` | `~/.claude/skills/` | [Claude Code docs](https://code.claude.com/docs/en/skills) |
| OpenAI Codex | `.agents/skills/` | `~/.agents/skills/` | [Codex docs](https://learn.chatgpt.com/docs/build-skills.md) |
| Gemini CLI | `.gemini/skills/` or `.agents/skills/` | `~/.gemini/skills/` or `~/.agents/skills/` | [Gemini CLI docs](https://geminicli.com/docs/cli/skills/) |
| GitHub Copilot | `.github/skills/`, `.claude/skills/` or `.agents/skills/` | `~/.copilot/skills/` or `~/.agents/skills/` | [GitHub docs](https://docs.github.com/en/copilot/concepts/agents/about-agent-skills) |
| Cursor | Not confirmed. Check Cursor's current documentation | Not confirmed | |

`.agents/skills/` covers Codex, Gemini CLI and Copilot. Claude Code needs `.claude/skills/`.

For any other platform, find its skills folder in its own documentation, put the skill folder there and start a new session.

**Try it:** ask your agent "I need to document a business process". It should pick up `okhp3-process-intake-and-scope` and start the intake.

---

## Verifying a skill installed correctly

A correctly installed skill can activate on its own when a request matches its description. If it does not, name the skill in your request.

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

**Individual skills** are appropriate when you want to use one or two specific stages of the pipeline — for example, generating a bpmn-beta diagram from an existing process description (skill 06) or generating a SIPOC from an existing PNS.md (skill 14).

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
8. `notation-preferences.md` — diagram notation, renderer target (bpmn-beta by default), palette
9. `business-glossary-and-rulebook.md` — controlled vocabulary and business rules

**Minimum viable configuration:** Files 1 and 2. The remaining 7 are optional until the skills that specifically consume them are triggered. See [docs/variable-layer-guide.md](./variable-layer-guide.md) for field-level documentation.

Download all 9 templates from the [skills browser](https://okhp3.github.io/mermaid-diagram-bpmn/skills) (Variable Layer tab).

---

## Troubleshooting

**Skill not triggering**

The agent matches your request against the skill's `description`. The phrases under `metadata.triggers` are examples for people, and the standard does not require an agent to read them. Try rephrasing your request to match the description on the [skill detail page](https://okhp3.github.io/mermaid-diagram-bpmn/skills). Alternatively, name the skill explicitly: "Use the okhp3-process-narrative-authoring skill to...".

**SKILL.md parse error**

If your agent runtime reports a parse error on a SKILL.md file, check that:
- The YAML frontmatter delimiters (`---`) are present and correctly formatted
- No tabs are used in the YAML block (spaces only)
- The two required fields, `name` and `description`, are present
- `name` matches the folder name exactly
- Values under `metadata` are strings (`"0.3.0"`, not `0.3`)

**Missing variable file reference**

If a skill output contains placeholder text like `[see organization-profile.md]` or `[role not defined]`, the referenced variable file either does not exist or is incomplete. Check which file is referenced in the skill's `metadata.consumes` field (visible on the skill detail page) and populate the missing fields. The skill will produce generic output when variable files are absent — it will not fail.
