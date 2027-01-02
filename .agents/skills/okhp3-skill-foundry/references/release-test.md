# Release Test: Unseen Requests on the Text That Ships

**Use this reference** when a skill or a family is about to be released or
recommended, and its benchmark is missing, historical, or made of cases that the
skill was corrected against. It tells you what the shipping text does for requests
that nobody tuned it for, and whether it makes anything worse.

It needs a host that can start separate agents. Without one, design the cases,
record `not-run`, and stop.

`scripts/release-test.mjs` does the bookkeeping. It never calls a model.

## 1. Write the requests

Give this to an agent that hasn't edited the skill. It may read the skill. It must
not read `evals/`, `benchmarks/`, the changelog, or the history.

- Write two or three requests per skill, as users write them: partial, informal, with
  real files. Include one trap per request that the skill should handle.
- Invent every company, person and figure, and say so where the cases are published.
- Write five to seven expectations per request, each checkable in the reply.
- Mark each one `quality` (any user would want it, skill or not) or `contract` (a
  convention that only the skill sets). Make at least half `quality`. Otherwise the
  test mostly measures whether the skill agrees with itself.
- Put one check in each expectation. Joined checks are the ones that graders question
  most, because a reply fails on a detail while it meets the rest.
- Don't ask for a convention that the request makes pointless. Graders will call it
  unfair, and they'll be right.
- Put the correct answer and how to check it in `ground_truth`.

The keys are the skills' folder names:

```json
{
  "skill-one": [
    {
      "id": "short-case-name",
      "prompt": "The user's message",
      "files": { "notes.md": "Text of a file that comes with the request" },
      "ground_truth": "What is right, and how to check it",
      "expectations": [
        { "id": "total-is-right", "kind": "quality", "text": "The reply gives 1,240 as the total." }
      ]
    }
  ]
}
```

Read the cases for errors before the run. After `prepare` they're frozen.

## 2. Run

```json
{ "models": ["larger-model", "smaller-model"], "runs": 2, "skills": ["../family/skill-one"], "cases": "cases.json" }
```

```bash
node scripts/release-test.mjs prepare --plan plan.json --out ~/release-tests/run-1
```

Paths in the plan are relative to the plan, and `--out` is relative to where you are.
The script refuses a folder inside a repository, because agents there would also read
the repository's own instructions.

`private/tasks.json` is a list of agent tasks in mixed order. Start each as its own
agent, on the task's `model`. Fill in the paths, and say nothing else about the task:

> Read <instructions>. Then read <skill_to_read>. Then answer the requests in these
> folders: <folders>.

Leave out the second sentence if `skill_to_read` is null.

With and without the skill, each agent gets the same requests, so the load is equal.
Use two models of different sizes if you can. A skill can help one and not the other.
Two runs show whether a result repeats on these requests. They say nothing about
other requests. For that, write more of them.

Agents may see installed copies of the skill, or project instructions that describe
it. Turn those off, or say in the report that you couldn't.

## 3. Grade

```bash
node scripts/release-test.mjs blind ~/release-tests/run-1
```

It stops if a reply is missing. Otherwise it copies every reply under a random
letter, next to the files that came with the request. Graders don't see which
expectations are `contract`. Start one agent per folder in `grade/`:

> Read <grade/GRADER.md> and do what it says for this folder: <grade/skill-one>.

Then:

```bash
node scripts/release-test.mjs tally ~/release-tests/run-1
```

It stops if a grade or its evidence is missing. It writes `results.json` and prints
the tables. Check some grades yourself, favoring passes with the skill. Graders miss
faults in those too. Look for standards that differ between graders.

## 4. Test whether the right skill is chosen

Write 20 to 50 messages. Include some that need no skill, and some that fit a
neighbor:

```json
[{ "id": "q01", "query": "The message", "primary": ["skill-one"], "acceptable": ["skill-core"] }]
```

`primary` holds the skills that must be loaded, and is empty if none fits.
`acceptable` holds those that do no harm.

Give one agent per model a list of skill names with their descriptions, and a copy of
the messages with only `id` and `query`:

> These are skills with their descriptions, and messages from different users. For each
> message, decide which skills you would load before answering, if any. Judge each
> message on its own. Return JSON with every id: {"q01": ["skill-one"], "q02": []}

Put the answers in one file, under a name you choose for each agent, such as
`{ "larger-model": { "q01": ["skill-one"] } }`.

```bash
node scripts/release-test.mjs choice --messages messages.json --answers answers.json
```

A choice is right when every `primary` skill is in it and nothing unfitting is. This
is a simulation. It doesn't show what a host really loads.

## 5. Read and report

1. Start with what passed less often with the skill. One of those can matter more
   than the average.
2. Then read the faults that no expectation covers, and the expectations that graders
   questioned. Keep the grades as they are, and report the questions next to them.
3. Report quality and contract apart. A high contract score only says that the skill
   does what it says.
4. Look at each skill, not only at the total. With few requests, a difference of one
   or two proves nothing.
5. State the limits: the number of runs, the models, whether they're from one vendor,
   that replies with a skill can give themselves away, and that the author of the
   requests had read the skill.
6. The result is `live` evidence, as `references/grading-schema.md` defines it, for
   exactly the versions in `results.json`. Publish `results.json` with the cases and a
   short report, and link them from the skill's benchmark record.

Don't change the skill between `prepare` and the report. Fix it afterward, then call
the result `historical`.

Once you've read the cases, they're regression cases. The next release needs new ones.
