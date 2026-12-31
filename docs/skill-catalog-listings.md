# Where to list the process skills

This page says which public catalogs could list BP-SKILL, what each one asks for, and what is ready to send. Nothing here has been submitted. The project owner decides, and sends each one.

Rules were read on December 31, 2026, some from copies up to ten weeks old. They change often, so open the linked page again before you submit.

## Recommendation

1. **Start with the [Claude directory](https://claude.com/docs/directory/publish).** It has no popularity requirement, one listing reaches Claude's apps, and a person reviews it. It needs the skills packaged as a plugin first.
2. **Reuse that package for [Awesome Copilot](https://github.com/github/awesome-copilot/blob/main/CONTRIBUTING.md)**, which takes outside plugins through an issue form.
3. **Leave the community lists until people use the skills.** They ask for stars or proven use, and this repository had 11 stars on December 31, 2026.
4. **Skip paid listings.** The fee buys a review, not a place.

## Where the repository stands

| Fact | Value on December 31, 2026 | Why it matters |
|---|---|---|
| Stars | 11 | Two lists set a floor of 10 and 20 |
| First created | May 6, 2026 | Past every minimum age found |
| License | MIT, found by GitHub | Every catalog asks for one |
| Skill packages | 20 in `skills/`: 15 core and five more | A listing should say 15 process skills |
| Plugin manifest | none | The Claude, Copilot and OpenAI directories take plugins, not loose skills |

## Catalogs and their rules

| Catalog | How to get in | What it asks for | Fit today |
|---|---|---|---|
| [Claude directory](https://claude.com/docs/plugins/submit) | Developer portal | A paid Claude plan, a public GitHub repository, a plugin folder with a README of 40 words or more and a license, then a security scan | **Yes**, after packaging |
| [Awesome Copilot](https://github.com/github/awesome-copilot/blob/main/CONTRIBUTING.md) | Issue form for outside plugins. A pull request that edits its plugin list is refused | A root `plugin.json` in the Agent Plugins format, a release tag, a full commit SHA, and a passing lint of every skill | **Yes**, after packaging |
| [OpenAI plugin directory](https://developers.openai.com/plugins/deploy/submission) | ZIP upload | An organization owner or a member with the right permission, a verified identity, and a passing skill scan | Possible, after packaging |
| [skills.sh](https://skills.sh/docs/faq) | No submission. A skill appears after somebody installs it with `npx skills add` | A public repository | Open now. Installing our own skills to move the count would be gaming it |
| [SkillsMP](https://skillsmp.com) | It says it indexes public GitHub repositories | Not stated on the page we read | Nothing to send. It promises neither a place nor a schedule |
| [travisvn/awesome-claude-skills](https://github.com/travisvn/awesome-claude-skills/blob/main/CONTRIBUTING.md) | Pull request | At least 10 stars, one item per request, and a request that is **not** written or sent with AI help | Just over the floor. A person must write it |
| [hesreallyhim/awesome-claude-code](https://github.com/hesreallyhim/awesome-claude-code/blob/main/CONTRIBUTING.md) | Web issue form only | 14 days of active development or 100 stars, one resource at a time, and a recommendation made by a person | Eligible, but the list prefers tools made for Claude Code |
| [heilcheng/awesome-agent-skills](https://github.com/heilcheng/awesome-agent-skills/blob/main/AGENTS.md) | Pull request | At least 20 stars, one added line | Not yet. Below the floor it tells people not to open one |
| [VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-agent-skills/blob/main/CONTRIBUTING.md) | Pull request | "Real community usage", and a description of 10 words or fewer | Not yet |
| [claudemarketplaces.com](https://claudemarketplaces.com/submit) | Paid form | $9, or $42 for priority, with no refund and no promise of a listing | Skip |
| [agentskills.io](https://github.com/agentskills/agentskills/blob/main/CONTRIBUTING.md) | None | It takes no skills | Closed |

Two of these catalogs want a person's own words. This page gives facts for them and no draft.

## Ready to use

**Name:** `bp-skill`

**Short description:**

> Capture a business process from interviews or notes, then produce the process record, a BPMN-style diagram, SOP, RACI, SIPOC and controls.

**README text for the plugin, and the answer to "what does it do":**

> BP-SKILL is 15 agent skills for documenting a business process. The agent interviews you or reads your notes, asks about what is missing, and writes one structured process record. The other skills turn that record into a diagram, a standard operating procedure, work instructions, a RACI matrix, a SIPOC table, decision tables and a list of controls. Each document keeps the record's step numbers, so a reader can trace a line back to its source.
>
> Diagrams use `process-map`, a text format for a documented BPMN 2.0 descriptive subset. The skills do not run a process, certify compliance or replace a review by the people who do the work.
>
> Some skills run small Node.js scripts from their own folder to check and generate files. The scripts work on the files in your process folder. They need no account and send nothing over the network. The skills cite standards such as BABOK and ISO 9001 by section and contain none of their text.

**Line for a community list, once its floor is met.** The first is within the 100 characters heilcheng allows, and the second within VoltAgent's 10 words:

```markdown
- [OKHP3/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) - Document a business process: interview, record, diagram, SOP, RACI and SIPOC
- **[OKHP3/bp-skill](https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills)** - Document business processes from interview to diagram, SOP and RACI
```

**Facts for a person who writes their own entry:** 15 skills, MIT license, Node.js scripts, no account, no paid service, each skill has tests, first published May 2026.

**Do not claim** full BPMN 2.0 support, ISO compliance, endorsement by any standards body, a number of users, or that nobody else has skills like these.

## Packaging, the step before any directory

A plugin is a folder that holds the skills and a manifest. Decide these before building it:

| Question | Recommendation | Reason |
|---|---|---|
| Which skills go in? | The 15 core skills, `okhp3-process-version-comparison` and the two that read an existing diagram | `okhp3-skill-promotion` and `okhp3-recurring-task-capture` are for skill authors |
| Where does it live? | A generated folder of its own, with a check that it matches `skills/` | People get the whole plugin folder. The repository root would send them the application too, and has more than the 512 files that the Claude directory accepts without a hold |
| Which manifests? | `.claude-plugin/plugin.json` for Claude, and a root `plugin.json` for Copilot | Each directory reads its own |

One known snag: `bpmn-exchange.mjs` in the visual modeling skill is 262,838 bytes, and the Claude directory holds a file of 256 KiB (262,144 bytes) or more for a reviewer. That is a delay and not a refusal. Its bundled code may be held for the same reason.

## Not read

LobeHub, Smithery, MCP Market and Cursor Directory may list skills too. Their rules for skills were not found or not read, so they are left out of the table. [A community table of directories](https://github.com/vawe-hq/awesome-agent-skills-directories) tracks them.
