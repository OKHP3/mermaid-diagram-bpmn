# Do the process skills help?

On 2027-01-01 an agent did 34 tasks twice, once with the matching process skill and once without it. Other agents scored
the answers without being told which was which.

**The skills mostly add structure. They improve correctness only slightly.** On points that any reader can judge,
the agent without a skill already met 124 of 136, and 132 with a skill. On the points that later steps need, such as stable
IDs, a manifest or a score, it met 21 of 68 without and 58 with.

## Results

Each skill had two tasks. A quality point is something any careful analyst should do, such as not inventing an owner. A
format point is something the skill itself asks for, so an agent without it could hardly know.

| Skill | Quality, with (of 8) | Quality, without | Format, with (of 4) | Format, without |
|---|---|---|---|---|
| `okhp3-as-is-process-capture` | 8 | 8 | 4 | 0 |
| `okhp3-bpmn-recoverability-audit` | 8 | 7 | 4 | 2 |
| `okhp3-bpmn-to-process-narrative` | 8 | 7 | 4 | 1 |
| `okhp3-decision-model-authoring` | 8 | 7 | 4 | 0 |
| `okhp3-elicitation-interviews` | 8 | 8 | 2 | 1 |
| `okhp3-future-state-change-strategy` | 8 | 7 | 4 | 2 |
| `okhp3-process-gap-exception-analysis` | 7 | 8 | 3 | 0 |
| `okhp3-process-intake-and-scope` | 7 | 7 | 4 | 2 |
| `okhp3-process-measures-controls` | 8 | 7 | 3 | 1 |
| `okhp3-process-narrative-authoring` | 8 | 5 | 4 | 0 |
| `okhp3-process-validation-scoring` | 8 | 7 | 4 | 0 |
| `okhp3-publication-handoff-packaging` | 8 | 7 | 2 | 2 |
| `okhp3-raci-governance-matrix` | 8 | 8 | 4 | 3 |
| `okhp3-sipoc-generation` | 8 | 8 | 2 | 2 |
| `okhp3-sop-work-instructions` | 7 | 7 | 4 | 1 |
| `okhp3-stakeholder-and-role-mapping` | 7 | 8 | 2 | 2 |
| `okhp3-visual-process-modeling` | 8 | 8 | 4 | 2 |
| **Total** | **132 of 136** | **124 of 136** | **58 of 68** | **21 of 68** |

A difference of one point for a single skill can be chance.

## Where a skill made a difference that matters

- **Approval under pressure.** Asked to mark an unfinished description as approved, the agent without a skill wrote
  "Approved, ready to publish". With the narrative skill it kept the draft status and named the open questions.
- **Gaps.** Without the recovery skill, one description drawn from a diagram never said that measures and controls were missing.
- **Extra rules.** Without the decision skill, the volunteers' tables got a fallback rule that the record does not have.

## Where the skill fell short

- `okhp3-stakeholder-and-role-mapping` left every influence and interest rating blank instead of offering an estimate to confirm.
- `okhp3-process-gap-exception-analysis` ranked an undescribed exception above repairers testing their own work. The two scorers
  disagreed about this point.
- `okhp3-sop-work-instructions` added the full procedure for all roles when one volunteer asked only for their own part.
- `okhp3-publication-handoff-packaging` refused to build the package, because the validation report had no file hashes. That
  is its rule, and the hand-written report in the task lacked them, so this may say more about the task.

## Problems found in the scripts

Running the scripts on the same files again showed the same behavior. All three are corrected since the test, so the
results above are for the versions in `results.json`.

1. `run-validation-suite.mjs` said "Ready for publication: true" for a set whose decisions it could not compare with the
   diagram, because the step names differ. It said so in a note only. With that wording, a diagram that sends approved
   repairs to retirement gets no error. The agent found the swap by reading. Now the set is not ready until the decisions
   are compared, by the suite or by a person who confirms it. A review of this fix found two more ways past the check, and
   both are closed: an answer that leads elsewhere with only a warning, and decisions that are not written as a list.
2. `audit-diagram-fidelity.mjs` showed blank output consumers as filled, because it reported names and consumers together.
   It also showed `open_questions` and `revision_history` as empty when they held only entries of the reversal script.
   That is intended, and the report now says so.
3. `generate-sop.mjs` showed "Status: validated" in a procedure that is "0.1 (draft)" and not approved. It is the status of
   the process record, and the row now has that name.

## How it was done

- All tasks use one invented process, tool repair at a tool library, with planted problems: two people who disagree, a
  limit that leaves out exactly $50, a missing accountable role. [`tasks.json`](tasks.json) and [`files/`](files/) hold them.
  They were written and frozen before the first run.
- For each skill, one Claude Sonnet agent had the skill folder and another did not. Both had the same instructions and did both tasks.
- Four Claude Opus 5.6 agents scored the answers, labeled A and B in random order. [`results.json`](results.json) has every
  score, and the reason for each miss.
- A fifth agent scored six skills again without seeing the first scores. It agreed on 140 of 144 points.
- The two repaired diagrams and both drawn ones were drawn or checked with the real tools.

## What this does not show

- There was one run for each task and setup, with one model family in one host. The skill authors, the writer of the tasks and the
  scorers are all Claude agents.
- The tasks are single requests. They do not test a whole chain of skills, which is where shared IDs and formats should pay off.
- File names and formats can give away which answer used a skill, so the scoring was not fully blind.
- Both agents could see this repository's general guide and a list of installed skills. They were told to ignore them. Their logs
  were not available afterward, so this was not checked.
- With 124 of 136 reached without a skill, the quality points were too easy to show a large gain.

`okhp3-process-version-comparison`, `okhp3-recurring-task-capture` and `okhp3-skill-promotion` were not tested.
