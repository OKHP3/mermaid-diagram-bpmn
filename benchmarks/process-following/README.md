# Does a process diagram help an agent follow a process?

The same process, given to a language model in four forms, and a script that scores how well the model follows it.

**The method was written and pushed before each round.** The commit dates show that.

**Result:** no reliable difference between the forms. See [results.md](results.md).

## The question

[FlowBench](https://arxiv.org/abs/2406.14884) (Findings of EMNLP 2024) compared text, code and Mermaid flowcharts as instructions for
three GPT models. Turn by turn, flowcharts gave the best choice of tools (F1 75.5 against 69.1 for text with GPT-4o). In whole
conversations there was little left of that (78.3 against 77.2), and the share of finished tasks did not clearly change (42.7% against
41.7%). It didn't test who does each step, it had no BPMN, and its models are from 2024.

This benchmark asks a narrower thing: **with the same content, does the form change how well a model follows the steps and
names the role that does each one?**

## The four forms

| Name | What the model gets |
|---|---|
| `steps` | Numbered steps, written by this project's own `stepsText`. A heading names the role when it changes |
| `map` | The `process-map` source, with a lane for each role |
| `flowchart` | The same elements and ids as a Mermaid flowchart, with a subgraph for each role |
| `both` | `steps`, then `map` |

A script makes all of them from one model of the process, so none holds more steps, ways or roles than another. `steps` also starts with one sentence on how to read it. A test follows every case through
each form with a separate reader and must reach the same path.

## The processes

Six processes of 100 to 110 tasks, with decisions, steps that are skipped, work that is repeated, early ends and four roles.
A seed makes them, and the names ("Weigh the red crate") say nothing about the order, so a model can't guess. Each has four
cases: facts in a shuffled order, some of them never needed.

## The run

- **Packets:** `node scripts/process-following-benchmark.mjs --packets /tmp/packets` writes eight files for round 1. Each holds one form and three
  processes, so no agent sees a process twice. File names don't name the form.
- **Models:** Claude Haiku and Claude Sonnet, as subagents of Claude Code, one new agent for each packet, one try. The prompt says to read
  the packet, write the answer, open nothing else and run no code. The number of tool calls is checked: two, or one more when a long packet is read in two parts.
- **A run that doesn't finish** is started again once, and the results name it. A finished answer is never run again.

## Round 2, written down before it ran

Round 1 was too long for Haiku. Twelve cases of 50 to 90 steps filled its room for an answer: four of eight agents stopped after
one case, and two of them stopped early again when started once more. An agent that is short of room also hurries, so its mistakes
say little about the form. Sonnet made no mistake at all.

So Haiku runs again, on the same processes, with **one process in each packet**: 24 packets, 24 new agents, one try, the same prompt and
the same rules. This was decided after looking at round 1, where Haiku had the most right paths with `flowchart` and the fewest with
`both`. Round 2 tests whether that holds when there is room. It is the result for Haiku, and round 1 is reported next to it.

## What is scored

1. **Right path** (main result): every step, in the right order, nothing added.
2. **Right path and roles**: the same, and the right role on every line.
3. **Right before the first mistake**: how far along the path the first wrong step is.

Formats are compared with `steps`. Cases of one process are alike, so the 95% interval draws whole processes again. With six
processes it is wide, and only a large difference can show.

## What is already known

Trial runs on other seeds set the size. They are not part of the results.

- With 30 tasks, Haiku got 12 of 12 paths right from `steps` and 12 of 12 from `map`. Sonnet got 12 of 12 from `map`.
  Haiku had a wrong role in 3 of 12 cases with `steps` and in none with `map`.
- With 100 tasks, Sonnet still got 12 of 12 paths and roles right from `steps`. Two Haiku trials at this size were lost with the
  machine they ran on, before anyone scored them.

So the expectation is: **little or no difference in the path, and fewer wrong roles where each step stands under its role.**

## Limits

- The whole process is in view and the facts are given. A real agent works for hours, calls tools, and finds the facts itself.
- Two models of one company, made-up processes, English only.
- `steps` is this project's own wording. Prose by a person can be better or worse.
- Events, messages, waiting and parallel work are left out, because they have no single right order.

## Score answers

```bash
pnpm run benchmark:following benchmarks/process-following/answers/round-1   # one folder for each model, with packet-k1-1.md and so on
```
