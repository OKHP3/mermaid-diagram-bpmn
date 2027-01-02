# Results, January 2, 2027

**No form was reliably better at keeping Claude Haiku to the process and to its role.** Both were right in 7 of 12 cases with the steps, 6 with
the flowchart, 6 with the steps and the map together, and 4 with the map alone.

There are two hints below that. With the steps and the map together, Haiku did the right steps in the right order in all 12 cases, and with the map alone in
4. But with both it also did the most work that belongs to other roles. Claude Sonnet had every path right, with the steps and with the map.

So don't give a small model the map alone. And where a role is a permission, let the tool refuse: an agent that has read the lanes still
does work that belongs to somebody else.

The [method](README.md) was pushed before the round. Every action is in [`logs/`](logs).

## The numbers

Twelve cases for each form, where the agents took 50 to 88 steps each.

| Model | Form | Right path | Right path and roles | Cases with an act outside the role | Acts outside the role | Steps passed to a wrong role |
|---|---|---|---|---|---|---|
| Haiku | `steps` | 9 | 7 | 1 | 5 | 4 |
| Haiku | `map` | 4 | 4 | 2 | 15 | 3 |
| Haiku | `flowchart` | 7 | 6 | 1 | 3 | 2 |
| Haiku | `both` | 12 | 6 | 5 | 18 | 3 |
| Sonnet | `steps` | 12 | 12 | 0 | 0 | 0 |
| Sonnet | `map` | 12 | 11 | 0 | 0 | 3 |

Compared with `steps`, in points, with the 95% interval:

| Model | Form | Right path and roles (main result) | Right path |
|---|---|---|---|
| Haiku | `map` | -25 (-67 to +17) | -42 (-83 to -8) |
| Haiku | `flowchart` | -8 (-50 to +33) | -17 (-58 to +25) |
| Haiku | `both` | -8 (-42 to +25) | +25 (+8 to +42) |
| Sonnet | `map` | -8 (-25 to 0) | 0 |

## What that says

- **The main result shows no reliable difference.** Every interval for path and roles together includes zero.
- **The path alone shows a hint, not proof.** With `both`, Haiku made no mistake in the path of any of the six processes. With `map` alone it had a wrong path in
  eight cases, in five of the six processes. The first test points the same way for `both`: 24 of 24 there with short packets. For `map` it
  doesn't: 23 of 24 there. One difference is that here the agent has to find its place again after every action.
  Each of these differences rests on three of the six processes. When three processes differ, chance puts all three on the same side one time in four.
- **More text didn't hurt the path.** `both` is the longest handbook, about twice the others.
- **A right path doesn't mean the right person.** In five of its twelve right paths with `both`, Haiku carried out steps of another role itself, up to
  seven in one case. The one case with a wrong role for Sonnet was three steps passed to the wrong role, one after the other.
- **Agents didn't always notice.** Some named their mistakes in their last message. Others just said that they were finished.

Why the map alone went wrong more often isn't known. The text lists the steps by lane and the arrows further down, so an agent has to look up each next step.
In none of the eight cases was the first mistake the step that comes right after the correct one, so the agent didn't just skip one.

## What it doesn't say

- **It is one round with one try each.** The right path was the second thing to score, not the main one, and there are six intervals for Haiku. Twelve cases
  from six processes give rough intervals.
- **Real processes are easier to guess.** These names say nothing about the order or the role.
- **It says nothing about people.** Whether somebody finds a mistake sooner in a diagram than in a list wasn't tested here.
- Haiku and Sonnet are named as Claude Code names them, on January 2, 2027. The exact versions were not shown.
- The other limits are in the [method](README.md#limits).

## What differed from the plan

- Nothing was run twice. All 36 agents closed both of their cases.
- One Sonnet agent sent one command with a made-up step name. The server refused it, so it isn't in the log.

## Next

A tool that refuses a step outside the role, and says why. That would show whether the lanes are then worth anything, or the tool does all the work.
