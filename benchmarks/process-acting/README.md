# Does a process diagram help an agent that has to act?

In [the first test](../process-following/README.md) a model had the process and all the facts in view, and wrote down the steps.
Here it has to act. It asks for each fact when it needs it, carries out the steps of its own role, and passes the others on.

**This method was written and pushed before the round ran.** The commit dates show that.

**Result:** no reliable difference in the main result. As a hint, Haiku got the order of the steps right most often with the steps and the map together, and
least often with the map alone. No form kept it in its role reliably. See [results.md](results.md).

## The question

A process diagram with lanes says who may do a step. A list of steps says it too, in headings. **With the same content, does the form
change how well an agent keeps to the process, and to its own role?**

## What the agent gets

- **A handbook** of three processes, in one of the [four forms](../process-following/README.md#the-four-forms): `steps`, `map`, `flowchart`
  or `both`. They are the same six processes as in the first test, 100 to 110 tasks each.
- **Two cases**, one after the other. Each follows a different process of the handbook and gives the agent a role: "Case 1 of 2 is open. It
  follows process p2. You are the Inspector." Other processes of the handbook can have a step with the same name, for another role.
- **One command**, `depot`, with five uses: see the case, ask for the answer to a decision, do a step, pass a step to a role, and close the case.

A server on the same computer holds the facts and writes the log. It never says whether a step was right, and it refuses only names that
don't exist. An answer that changes ("not registered" the first time, "registered" after the work was done again) changes with the work,
not with the number of times someone asks.

## The round

- **Forms:** all four get the same twelve cases, in six packets for each form. Every packet goes to a new agent, one try.
- **Models:** Claude Haiku on all 24 packets. Claude Sonnet on `steps` and `map` only, 12 packets, because it made no mistake in the first test
  or in the trials here, so more runs would say little.
- **The prompt** is the same for all: read the file, do the work it describes, use only the command, open no other file, write no script.
- **A run that stops before its last case closes** is started again once, and the results name it. A finished run is never repeated.

## What is scored, from the log

1. **Right path and roles** (main result): every step, in order, nothing added, each by the role that the process names.
2. **Right path**: the same, whoever did the step.
3. **Acts outside the role**: steps the agent carried out itself although they belong to another role. This is the one that matters most
   in real work, where a role is a permission.
4. **Steps passed to a wrong role.**

Passing a step to one's own role counts as doing it. Forms are compared with `steps`. The 95% interval draws whole processes again, and with
six of them only a large difference can show. Three comparisons are made for Haiku, so one interval that leaves out zero isn't proof.

## What the trials showed

Trials used processes from other seeds. They are not part of the results.

- With one process in the packet, all four runs (Haiku and Sonnet, `steps` and `map`) had every path and role right. That was too easy, so the
  handbook now holds three processes.
- With three, Haiku had all six paths right and a role wrong in three of the six cases, one for each of `steps`, `map` and `both`. Sonnet had both cases right from
  `steps`.

So the expectation is: **right paths nearly everywhere, and a difference, if any, in the roles.**

## Limits

- Made-up processes, whose step names say nothing about the order or the role. In real work, "Approve the budget" hints at who does it.
- The other roles always do what they are asked, at once. Nobody refuses, and nothing goes wrong.
- One company's models, in Claude Code, with this project's `AGENTS.md` probably in view. That file shows some `process-map` syntax.
- The right paths are in this repository. The agents were told to open no other file. The log shows every action, not what else an agent read.

## Run it again

```bash
node scripts/process-acting-benchmark.mjs --serve /tmp/depot     # writes the packets and the command, then takes actions
pnpm run benchmark:acting benchmarks/process-acting/logs         # scores the logs
```
