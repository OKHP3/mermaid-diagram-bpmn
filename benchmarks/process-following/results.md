# Results, January 1, 2027

**With these processes, the test found no reliable difference between the forms.** Claude Sonnet followed every case correctly in
all four forms. Claude Haiku, with shorter packets, followed 88% to 100%. Steps together with the map scored highest there, by three cases,
and that isn't enough to trust.

So choose the form for the people who read and correct it. This test gives no reason to say that a diagram makes an agent follow a
process better, or worse.

The [method](README.md) was pushed before each round. The unedited answers are in [`answers/`](answers).

## Right paths

A path counts when every step is there, in order, with nothing added. A path has 50 to 90 steps.

| Form | Sonnet, round 1 | Haiku, round 2 | Haiku, round 1 (long packets) |
|---|---|---|---|
| `steps` | 24 of 24 | 21 of 24 | 11 of 24 |
| `map` | 24 of 24 | 23 of 24 | 7 of 12, processes 4 to 6 only |
| `flowchart` | 24 of 24 | 22 of 24 | 18 of 24 |
| `both` | 24 of 24 | 24 of 24 | 2 of 12, processes 1 to 3 only |

Against `steps`, Haiku in round 2 had 8 points more with `map` (95% interval -8 to +21), 4 more with `flowchart` (-8 to +17) and 13 more
with `both` (+4 to +21).

In round 1, compare Haiku only on the same processes: `steps` had 3 of 12 on the first three and 8 of 12 on the others. So `map` was 8 points
behind `steps` (-25 to 0), `both` 8 points behind (-25 to 0), and `flowchart` 29 points ahead (0 to +58).

**Don't quote any of these as a win.** The order of the forms changed from one round to the next. The lead of `both` in round 2 rests on three
processes where `steps` had one wrong path each. When three processes differ, chance puts all three on the same side one time in four.
It is also one of three comparisons, and it depends on a change to the scorer (see below).

## What the two rounds do show

- **Shorter packets went with far more right paths.** In round 1 Haiku got twelve cases at once. Four of its eight agents stopped after one case. Started
  again, two finished and two stopped once more. The ones that finished got 53% of the paths right (38 of 72). With four cases of one
  process it was 94% (90 of 96).
- **Wrong roles came in both kinds of form.** In round 2 Haiku had the path right but a role wrong in 3 cases with `steps`, 3 with `flowchart`,
  2 with `map` and none with `both`. An agent that misread a role mostly did so in several cases, so these are few separate mistakes.
  The trial had suggested that `steps` loses roles more often. That didn't hold.
- **Size:** the six processes take 45 kB as `steps`, 54 kB as `flowchart` and 56 kB as `map`.

## What it doesn't show

- It isn't work with tools. The process and the facts were all in view, and the agent only had to follow them.
  [FlowBench](https://arxiv.org/abs/2406.14884) tested that with other models. Flowcharts gave a better choice of tools turn by turn, and little
  more in whole conversations.
- Sonnet's full marks mean that the test was too easy for it, not that the forms are equal for it in harder work.
- Six processes can only show a large difference. An interval from six is rough.
- The models are named as Claude Code names them, "haiku" and "sonnet", on January 1, 2027. The exact versions and settings were not shown.
- The agents ran inside Claude Code, probably with this project's `AGENTS.md` in view. It shows a few lines of `process-map` syntax and nothing on
  the other forms. So this can't show that a model reads `process-map` without an explanation.
- The right paths are in this repository. The agents were told to open one file only, and the tool calls were counted, but the
  logs are not stored here.

## What differed from the plan

- **Two packets have no result** in round 1 for Haiku: `packet-q1` (`map`) and `packet-w2` (`both`). Both tries stopped early. Everything
  that stopped is in [`unfinished/`](unfinished).
- **The scorer changed once after the answers were in.** One round 2 agent (`both`, process 1) wrote "p0", copied from the sample in the instructions, in
  place of "p1". Its packet held one process, so the answers count. Without that change `both` has 20 of 24, and its difference is
  -4 points (-33 to +17).
- **A review then made the scorer less strict about layout**, such as a missing space after the role. No stored score changed.
- **Two agents made one extra tool call** besides reading and writing: one looked up product documentation after its answer was
  written, and one ended without its closing word after its answer was complete.

## Next

A harder test would hide the facts behind tools, so that an agent has to ask for each one, and use roles to decide who may act.
That is where a process with lanes says something that a list of steps doesn't.
