# How often public agent skills draw a process

On 2026-12-31, 50 public repositories held 8,739 different `SKILL.md` files. Four in five contain three or more numbered
steps. Almost none draw a diagram, and none does so in a file that also names BPMN.

| In the file | Files | Share |
|---|---|---|
| Three or more numbered steps | 6,983 | 79.9% |
| A Mermaid diagram | 30 | 0.3% |
| The word BPMN | 5 | 0.1% |
| Both a Mermaid diagram and the word BPMN | 0 | 0% |

This replaces the count from December 24 (11,759 files in 26 repositories), whose list of repositories was lost.
The shape is the same: 79% had steps there too, and no file had both.

## What was counted

- **Repositories:** the 50 with the most stars and the GitHub topic `agent-skills`, without archived ones and without this owner's own.
  Each is pinned to a commit in [`public-skill-count.json`](public-skill-count.json). Four of the 50 hold no skill file.
- **Files:** every file named `SKILL.md`, 17,249 in all. Exact copies count once.
- **Steps:** at least three lines that start with a number, or numbered headings.
- **Diagram:** a code block marked `mermaid`.

## What it doesn't show

- One collection, `sickn33/agentic-awesome-skills`, holds about half of the different files. Without it the shape is the same: 4,330
  files, 81% with steps, 18 with a Mermaid diagram, four naming BPMN, none with both.
- Three of the five files that name BPMN come from one repository.
- Stars and a topic don't make a fair sample. Say "in these 50 repositories", not "in all public skills".
- Only the skill file itself was read. A diagram in a reference file next to it isn't counted.
- A numbered list isn't always a process.
- It says nothing about whether a diagram makes an agent work better. [A separate test](../benchmarks/process-following/results.md) does.

## Count again

```bash
pnpm run count:public-skills             # the same list must give the same totals
pnpm run count:public-skills --select    # choose today's 50 repositories and store the new totals
```

The script is [`count-public-skills.mjs`](../scripts/count-public-skills.mjs). It takes a few seconds and runs nothing from the
repositories. After `--select`, correct the numbers on this page.
