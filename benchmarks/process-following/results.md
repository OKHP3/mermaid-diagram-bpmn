# Results, January 1, 2027

**With these processes, the form made no difference that this test could show.** Claude Sonnet followed every case correctly in
all four forms. Claude Haiku, with room to work, followed 88% to 100%, and the differences are too small to trust.

So choose the form for the people who read and correct it. This test gives no reason to say that a diagram makes an agent follow a
process better, or worse.

The [method](README.md) was pushed before each round. The unedited answers are in [`answers/`](answers).

## Right paths

A path counts when every step is there, in order, with nothing added. A path has 50 to 90 steps.

| Form | Sonnet, round 1 | Haiku, round 2 | Haiku, round 1 (ran out of room) |
|---|---|---|---|
| `steps` | 24 of 24 | 21 of 24 | 11 of 24 |
| `map` | 24 of 24 | 23 of 24 | 7 of 12 |
| `flowchart` | 24 of 24 | 22 of 24 | 18 of 24 |
| `both` | 24 of 24 | 24 of 24 | 2 of 12 |

Against `steps`, Haiku in round 2 had 8 points more with `map` (95% interval -8 to +21), 4 more with `flowchart` (-8 to +17) and 13 more
with `both` (+4 to +21).

**Don't quote the last one as a win.** It rests on three wrong paths in three processes, it is one of three comparisons, and `both` was the
worst form in round 1. Chance alone gives three differences in the same direction one time in four.

## What the two rounds do show

- **Room mattered more than the form.** In round 1 Haiku got twelve cases at once. Four of its eight agents stopped after one case. Started
  again, two finished and two stopped once more. The ones that finished got 53% of the paths right (38 of 72). With four cases at once it
  was 94% (90 of 96).
- **Wrong roles came in both kinds of form.** In round 2 Haiku had the path right but a role wrong in 3 cases with `steps`, 3 with `flowchart`,
  2 with `map` and none with `both`. An agent that misread a role mostly did so in several cases, so these are few separate mistakes.
  The trial had suggested that `steps` loses roles more often. That didn't hold.
- **Nobody had to explain `process-map`.** The packets didn't say how to read it, and both models did.
- **Size:** the six processes take 45 kB as `steps`, 54 kB as `flowchart` and 56 kB as `map`.

## What it doesn't show

- It isn't work with tools. The process and the facts were all in view, and the agent only had to follow them.
  [FlowBench](https://arxiv.org/abs/2406.14884) tested that, with other models, and found a better choice of tools with flowcharts.
- Sonnet's full marks mean that the test was too easy for it, not that the forms are equal for it in harder work.
- Six processes can only show a large difference. An interval from six is rough.
- The models are named as Claude Code names them, "haiku" and "sonnet", on January 1, 2027. The exact versions and settings were not shown.
- The agents ran inside Claude Code, with its own instructions and this project's guide in view. That was the same for every form.

## What differed from the plan

- **Two packets have no result** in round 1 for Haiku: `packet-q1` (`map`) and `packet-w2` (`both`). Both tries stopped early. Everything
  that stopped is in [`unfinished/`](unfinished).
- **The scorer changed once after the answers were in.** One round 2 agent (`both`, process 1) wrote "p0", copied from the sample in the instructions, in
  place of "p1". Its packet held one process, so the answers count. Without that change `both` has 20 of 24, and its difference is
  -4 points (-33 to +17).
- **Two agents made one extra tool call** besides reading and writing: one looked up product documentation after its answer was
  written, and one ended without its closing word after its answer was complete.

## Next

A harder test would hide the facts behind tools, so that an agent has to ask for each one, and use roles to decide who may act.
That is where a process with lanes says something that a list of steps doesn't.
