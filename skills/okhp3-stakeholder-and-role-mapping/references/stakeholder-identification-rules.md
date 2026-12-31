# Stakeholder Identification Rules

## Actor Type Definitions

| Type | Definition | Engagement strategy |
|---|---|---|
| `initiator` | The role that starts the process | Collaborate |
| `performer` | A role that executes one or more process steps | Collaborate |
| `approver` | A role with authority to approve, reject, or stop the process | Consult |
| `reviewer` | A role that checks quality or completeness without final authority | Consult |
| `notified` | A role that must be informed of the outcome but does no process work | Inform |
| `system` | An automated system that performs steps without human intervention | Monitor |

## Influence–Interest Grid

Plot each stakeholder on the 2×2 grid to determine management approach:

| | Low Interest | High Interest |
|---|---|---|
| **High Influence** | Keep Satisfied | Manage Closely |
| **Low Influence** | Monitor | Keep Informed |

### Grid placement rules

Place each entry by hand from two recorded facts:

- **Influence** is the entry's `influence`.
- **Interest** is high or low, as the user says. The `interest` field holds what the role cares about, so it does not answer this. Record the answer in `notes`.

`medium` influence has no row of its own. Ask which row is closer and record the answer in `notes`.

The actor type sets the engagement strategy, not the grid position. An entry with either fact missing gets no `grid_position`.

## Defaults When Fields Are Missing

| Missing field | Default value |
|---|---|
| `department` | `"Unspecified"` |
| `interest` | `"not recorded"` |
| `influence` | `"not recorded"` |

`not recorded` is a gap to ask about, not a level. It leaves the entry without a `grid_position`.

## Minimum Register Requirements

- No entry with empty `stakeholder_id`
- All `influence` values must be: `high`, `medium`, `low` or `not recorded`

A register with no initiator, no `Collaborate` entry or no `Consult` entry may be incomplete. Ask who is missing. Do not add a role the user did not name.

## Derivation Algorithm

```
for each actor in pir.actors:
  stakeholder.stakeholder_id = actor.role_id
  stakeholder.name = actor.role_name
  stakeholder.department = actor.department || "Unspecified"
  stakeholder.primary_role = actor.type || "unspecified"
  stakeholder.interest = actor.interest || "not recorded"
  stakeholder.influence = actor.influence || "not recorded"
  stakeholder.engagement_strategy = engagementMap[actor.type] || "Not determined", with a warning

grid_position is not derived. A person adds it.
```
