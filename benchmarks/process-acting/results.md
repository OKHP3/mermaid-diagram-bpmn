# Results, January 2, 2027

**Claude Haiku kept to the process most often with the numbered steps and the map together: 12 of 12 cases. With the map alone it was 4 of 12.**
No form kept it in its role reliably. Claude Sonnet kept to the process in every case, with the steps and with the map.

So give a small model the steps next to the map, not the map alone. And where a role is a permission, let the tool refuse. An agent that
has read the lanes still does work that belongs to somebody else.

The [method](README.md) was pushed before the round. Every action is in [`logs/`](logs).

## The numbers

Twelve cases for each form, with 50 to 88 steps each.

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
- **The path alone does show one.** With `both`, Haiku made no mistake in any of the six processes. With `map` alone it had a wrong path in
  eight cases, in five of the six processes. The first test points the same way for `both`: 24 of 24 there with short packets. For `map` it
  doesn't: 23 of 24 there. The difference is that here the agent looks up the next step again after every action.
- **More text didn't hurt the path.** `both` is the longest handbook, about twice the others.
- **A right path doesn't mean the right person.** In five of its twelve right paths with `both`, Haiku carried out steps of another role itself, up to
  seven in one case. The one case with a wrong role for Sonnet was three steps passed to the wrong role, one after the other.
- **Agents didn't always notice.** Some named their mistakes in their last message. Others just said that they were finished.

A likely reason for the trouble with `map`, and it is only a guess: the text lists the steps by lane and the arrows further down, so the next step is never the
next line. Several first mistakes are a step that comes right after the correct one, or one on the other side of a decision.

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
