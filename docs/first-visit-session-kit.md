# First visit session kit

This kit is for the person who runs a first visit session. It covers Part A of the
[analyst experience evaluation](experience-evaluation.md): can somebody who has never seen the site find
the right starting point, keep a diagram, and get started with the process skills? It tests the three
first-time user measures in section 6.9 of [PRD-06](../app/docs/PRD-06-product-convergence-and-distribution-experience.md).

Plan 20 minutes for each person: 5 to settle in, up to 9 on tasks, and the rest for questions. Five people
is the goal. Don't send participants this page, because it holds the answers.

**Status on January 1, 2027:** ready to use. Nobody has taken part yet.

## Before the first session

1. Run `node scripts/check-public-downloads.mjs --only site`, or check that the latest Pages deployment passed.
   A broken download would fail people for no fault of theirs.
2. The site is <https://okhp3.github.io/mermaid-diagram-bpmn/>. Note the commit on its
   [release page](https://okhp3.github.io/mermaid-diagram-bpmn/release). Keep to that version for all five people. If the home page,
   the Workbench or the skills page changes in between, write it down and report the sessions separately.
3. Do one trial run with somebody who won't count. Fix the script, not the person.
4. Prepare one private note sheet for each person, P01 to P05. Names and notes never go in this repository.

Choose people who look at or write down processes in their work, and who have not seen this site. Try for at
least one who already uses Mermaid and one who already works with an AI agent. Ask people to use their own computer, not a phone.
Meet in person or share a screen.

## Before each person starts

Ask this before they open the site, and write down the answer in their words:

> How do you draw or write down a process today, and what would you want help with?

Then put them in one group yourself. Don't read the groups aloud, because the home page uses similar words.
Choose the group before task A1 and don't change it later.

| Group | They told you | Where they should start |
| --- | --- | --- |
| Drawing | They have a process to draw or explain, with any tool or none | The Workbench, with or without an example, or Guided intake |
| Mermaid | They already write Mermaid and want BPMN in it | The Mermaid host demo, or any page under **For developers** |
| Agent | They want an AI agent to do the documenting | Process skills, a walkthrough, or Guided intake |

## What to say

Read this aloud:

> Thanks for helping. I'm testing the site, not you. If something is hard, that's the site's fault and it's
> what I need to see. I'll give you three short tasks. Please say what you're looking for as you go. I'll
> mostly stay quiet, and I may not answer a question until the end. I'm taking notes without your name.
> Please don't show me anything private from your work. You can stop at any time. Is that all right?

Wait for a yes. To record the screen or sound, ask separately, and take notes only if they say no.

Then ask them to open the site's address in a private browser window. Leave them on the home page.

## The three tasks

Do A1 first. Swap the order of A2 and A3 for every second person: P02 and P04 do A3 first. Start each task
from the home page. Start the clock when you finish reading the task aloud.

### A1. Find your starting point

> Look at this page, but don't click yet. Given what you told me you want to do, where would you start? Point
> to it and tell me what you expect to happen.

- **Counts:** the first thing they settle on leads to a page in their group's row, with no help. Any link or button
  that goes there counts, wherever it is on the page. Scrolling is fine.
- **No time limit in the measure.** Move on after one minute and mark it "No".
- Write down their words for what they expect, even when they point to the right place.

### A2. Keep a diagram

> A new colleague asks how your team buys things: who asks, who says yes, who places the order. Use this site
> to get a diagram like that on your screen, then keep a copy you could send them. It doesn't have to match
> your team.

- **Counts:** a diagram is on the screen, and they saved an SVG or `.mmd` file, or copied the text or the
  Share link, within **five minutes** and with no help. Ask them to open the file, or to paste what they copied.
- **Doesn't count:** a screenshot, or the page address copied by hand. Write down that they tried it.

### A3. Start with an agent

> You want an AI agent to help you document a process. This site has a set of skills for that. Find out what
> the first step is, and download what you need to begin.

- **Counts:** they say that the first step is process intake and scope, in any words that mean it, and the
  starter pack ZIP is in their downloads, within **three minutes** and with no help.
- **Doesn't count:** only one of the two, or a different ZIP, such as the whole suite or the context
  templates. Write down which one they took.

## When someone gets stuck

Wait ten seconds. Then ask "What are you looking for?" That isn't help. Naming a button, a page or a place on the
screen is help. Mark the task "With help" and let them continue, because you still learn from it.

Stop a task when its time is up, when they ask to stop, or when they say they'd give up. Say "Thanks, that's
just what I needed" either way.

## Questions at the end

1. What was the first thing that confused you?
2. What did you think this site was for, in one sentence?
3. What would you do next, if anything?

Then answer everything you held back.

## Count the results

Use one result for each task: **Yes**, **With help**, **No**, or **Not tried**. Only "Yes" counts toward the goal.
Someone who stops early stays in the count.

| Measure | Goal in PRD-06 | What that means with five people |
| --- | --- | --- |
| A1. Finds the right starting point | At least 90% | 5 of 5 |
| A2. Keeps a diagram in five minutes | At least 80% | 4 of 5 |
| A3. Names the first step and has the starter pack in three minutes | At least 80% | 4 of 5 |

Report counts, such as "4 of 5", and never a percentage. Give the A1 count for each group too: if four of the
five draw processes, A1 says little about the other two paths. Five people show where the site fails. They don't
show how often it would fail for everybody. With fewer than five sessions, write the count and "not decided".

## After the sessions

- Fix what stopped two or more people first, then what stopped one. Leave remarks that stopped nobody.
- A fix needs a new check of that task with somebody who hasn't seen the site. Asking the same person again
  shows only that they remember.
- Put a short summary without names or quotations in PRD-06, section 11. Publish a quotation only if the
  person said yes to it.
- To continue with the three longer analyst tasks, do them after Part A and allow 55 minutes in all. Write down
  that these people had already spent some minutes on the site.
