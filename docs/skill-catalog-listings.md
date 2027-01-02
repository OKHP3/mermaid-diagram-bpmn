# Where to list the process skills

**No listing is needed to install the skills.** This repository is a plugin marketplace of its own, so [one command](agent-skills-install.md#install-all-of-them-in-one-step) installs 18 of them in Claude Code or Copilot CLI. A catalog helps people find them.

This page says which public catalogs could list BP-SKILL, what each one asks for, and what is ready to send. The release branch `bp-skill-plugin` holds version 0.3.0 since January 2, 2027. Nothing has been submitted. The project owner decides, and sends each one.

Rules were read on December 31, 2026, some from copies up to ten weeks old. They change often, so open the linked page again before you submit.

## Recommendation

1. **Start with the [Claude directory](https://claude.com/docs/directory/publish).** It has no popularity requirement, and one listing reaches Claude's apps. Every version gets automated checks and a security scan. The plugin package it needs is built by a script.
2. **Reuse that package for [Awesome Copilot](https://github.com/github/awesome-copilot/blob/main/CONTRIBUTING.md)**, which takes outside plugins through an issue form.
3. **Leave the community lists until people use the skills.** They ask for stars or proven use, and this repository had 11 stars on December 31, 2026.
4. **Skip paid listings.** The fee buys a review, not a place.

## Where the repository stands

| Fact | Value on December 31, 2026 | Why it matters |
|---|---|---|
| Stars | 11 | Two lists set a floor of 10 and 20 |
| First created | May 6, 2026 | Past every minimum age found |
| License | MIT, found by GitHub | Every catalog asks for one |
| Skill packages | 20 in `skills/`: 15 core and five more | A listing should say 15 process skills, or 18 for the plugin |
| Plugin package | built by `pnpm run skill:plugin` | The Claude, Copilot and OpenAI directories take plugins, not loose skills |

## Catalogs and their rules

| Catalog | How to get in | What it asks for | Fit today |
|---|---|---|---|
| [Claude directory](https://claude.com/docs/plugins/submit) | Developer portal | A paid Claude plan, a public GitHub repository, a plugin folder with a README of 40 words or more and a license, then a security scan | **Yes**, package ready |
| [Awesome Copilot](https://github.com/github/awesome-copilot/blob/main/CONTRIBUTING.md) | Issue form for outside plugins. A pull request that edits its plugin list is refused | A root `plugin.json` in the Agent Plugins format, a release tag, a full commit SHA, and a passing lint of every skill | **Yes**, package ready |
| [OpenAI plugin directory](https://developers.openai.com/plugins/deploy/submission) | ZIP upload | An organization owner or a member with the right permission, a verified identity, and a passing skill scan | Possible, with more listing fields |
| [skills.sh](https://skills.sh/docs/faq) | No submission. A skill appears after somebody installs it with `npx skills add` | A public repository | Open now. Installing our own skills to move the count would be gaming it |
| [SkillsMP](https://skillsmp.com) | It says it indexes public GitHub repositories | Not stated on the page we read | Nothing to send. It promises neither a place nor a schedule |
| [travisvn/awesome-claude-skills](https://github.com/travisvn/awesome-claude-skills/blob/main/CONTRIBUTING.md) | Pull request | At least 10 stars, one item per request, and a request that is **not** written or sent with AI help | Just over the floor. A person must write it |
| [hesreallyhim/awesome-claude-code](https://github.com/hesreallyhim/awesome-claude-code/blob/main/CONTRIBUTING.md) | Web issue form only | 14 days of active development or 100 stars, one resource at a time, and a recommendation made by a person | Eligible, but the list prefers tools made for Claude Code |
| [heilcheng/awesome-agent-skills](https://github.com/heilcheng/awesome-agent-skills/blob/main/AGENTS.md) | Pull request | At least 20 stars, a repository older than 14 days, a change of up to five lines | Not yet. Below the floor it tells people not to open one |
| [VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-agent-skills/blob/main/CONTRIBUTING.md) | Pull request | "Real community usage", and a description of 10 words or fewer | Not yet |
| [claudemarketplaces.com](https://claudemarketplaces.com/submit) | Paid form | $9, or $42 for priority, with no refund and no promise of a listing | Skip |
| [agentskills.io](https://github.com/agentskills/agentskills/blob/main/CONTRIBUTING.md) | None | It takes no skills | Closed |

Two of these catalogs want a person's own words. This page gives facts for them and no draft.

## The plugin package

`pnpm run skill:plugin` packs the skills as one plugin folder, `dist/bp-skill`. CI builds and checks it on every pull request.

- **What goes in:** 18 skills, copied byte for byte. `okhp3-skill-promotion` and `okhp3-recurring-task-capture` stay out, because they are for people who write skills.
- **What it adds:** a README with example requests, the license, the project icon, and two manifests. The Claude directory reads `.claude-plugin/plugin.json`, and Copilot reads the root `plugin.json`.
- **Where its words live:** the name, version, description and README are in `scripts/skill-plugin/`. Send the same words to a catalog that asks for them.
- **Not committed to main.** A second copy of 18 skills would have to change in every pull request that touches one. The folder goes on a branch of its own, made at release time.
- **Not the same as the marketplace files.** `.claude-plugin/marketplace.json` points at `skills/` on `main`, and `skills/.claude-plugin/plugin.json` lists the 18 skills. `node scripts/build-skill-plugin.mjs --marketplace` writes both from the same source, and the check fails when one is out of date. This way in needs no release and no submission.

Checked on December 31, 2026: `claude plugin validate --strict --profile directory` passes with Claude Code 2.1.358, and Awesome Copilot's linter, `vally` 0.20.0, passes all 18 skills. The Claude portal runs more checks than either, including whether the name `bp-skill` is free. The plugin hasn't been used in a signed-in Claude session.

One file will be held. `bpmn-exchange.mjs` in the visual modeling skill is about 14 KB too big: the directory holds a text file of 256 KiB (262,144 bytes) or more until a person has read it. Expect a wait, and maybe again with each new version.

## How to submit

Each step that publishes something needs the project owner's yes.

1. Raise `version` in `scripts/skill-plugin/plugin.json` if an earlier version was published.
2. On an up-to-date `main` with nothing uncommitted, make the release commit:

   ```bash
   git fetch origin
   node scripts/build-skill-plugin.mjs --commit
   ```

   It changes no file and no branch. It prints the `git push` command that puts the package on the branch `bp-skill-plugin`. Running that command is what publishes it.
3. **Claude directory:** open the [developer portal](https://claude.ai/directory/manage), choose **Submit new**, then **Plugin bundle**. Enter `OKHP3/mermaid-diagram-bpmn`, leave the path empty, and give the branch `bp-skill-plugin`. Select **Validate** before anything else.
4. **Data handling questions:** the scripts collect nothing, send nothing and store nothing outside the process folder. The skills do ask who does which work, so a record can hold role names, and names of people if somebody types them. The skill isn't meant for people under 18. Read each question and answer for yourself.
5. **Awesome Copilot, if wanted:** tag the commit on that branch `bp-skill-v0.3.0`, push the tag, and fill in the external plugin form with the tag and the full commit SHA.
6. **OpenAI, if wanted:** the ZIP has to be made from the same folder. Its extra listing fields aren't prepared.

The icon matters the first time. Claude's validator says the directory may read it only when the plugin is first saved or submitted.

## Ready to use

**Line for a community list, once its floor is met.** The first is within the 100 characters heilcheng allows, and the second within VoltAgent's 10 words:

```markdown
- [OKHP3/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) - Document a business process: interview, record, diagram, SOP, RACI and SIPOC
- **[OKHP3/bp-skill](https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills)** - Document business processes from interview to diagram, SOP and RACI
```

**Facts for a person who writes their own entry:** 15 core skills and three that read or compare existing records, MIT license, Node.js scripts, no account, no paid service, each skill has tests, first published May 2026.

**Do not claim** full BPMN 2.0 support, ISO compliance, endorsement by any standards body, a number of users, or that nobody else has skills like these.

## Not read

LobeHub, Smithery, MCP Market and Cursor Directory may list skills too. Their rules for skills were not found or not read, so they are left out of the table. [A community table of directories](https://github.com/vawe-hq/awesome-agent-skills-directories) tracks them.
