# PIR Schema Reference

## Overview

The Process Intake Record (PIR) is the root artifact of the BP-SKILL suite. Every downstream skill
consumes the PIR directly or transitively.

## Required Fields

| Field | Type | Description |
|---|---|---|
| `pir_version` | string | Schema version — always `"0.1"` |
| `process_id` | string | Stable process identifier (e.g. `proc-purchase-approval`) |
| `process_name` | string | Human-readable process name |
| `process_owner` | string | Role (not person) who owns the process |
| `department` | string | Owning department |
| `elicitation_method` | enum | `interview \| workshop \| observation \| document-analysis \| survey` |
| `elicitation_date` | date | ISO 8601 date |
| `elicited_by` | string | Role of the analyst conducting elicitation |
| `status` | enum | `draft \| review \| complete` |
| `trigger.description` | string | Human-readable trigger description |
| `trigger.event_type` | enum | `manual \| scheduled \| message \| system` |

`validate-pir.mjs` reports a missing `elicitation_date` or `elicited_by` as a warning, because the record can still be used. Every other missing field above is an error.

## Actor Fields

Each entry in `actors[]`:

| Field | Type | Required | Description |
|---|---|---|---|
| `role_id` | string | yes | Stable role identifier (e.g. `role-requester`) |
| `role_name` | string | yes | Human-readable role name |
| `department` | string | no | Defaults to `"Unspecified"` |
| `type` | enum | yes | `initiator \| performer \| approver \| reviewer \| notified \| system` |
| `interest` | string | no | What the role wants from the process. Leave it out when nobody said; the register then says `not recorded` |
| `influence` | enum | no | `high \| medium \| low`. Leave it out when nobody said; the register then says `not recorded` |

**Minimum:** at least one `initiator` and one `performer` or `approver`.

## Step Fields

Each entry in `steps[]`:

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string | yes | Stable step identifier (e.g. `step-001`) |
| `description` | string | yes | Single imperative action statement |
| `actor_role_id` | string | yes | References `actors[].role_id` |
| `system` | string | no | System or tool used |

**Minimum:** at least 3 steps for handoff readiness.

## Business Rule Fields

Each entry in `business_rules[]`:

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string | yes | Stable rule identifier (e.g. `rule-001`) |
| `description` | string | yes | Rule statement |
| `source` | enum | recommended | `policy \| regulation \| contract \| practice` |

## Exception Fields

Each entry in `exceptions[]`:

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string | yes | Stable exception identifier (e.g. `exc-001`) |
| `description` | string | yes | Exception description |
| `trigger` | string | recommended | What causes this exception |
| `handling` | string | recommended | Recovery procedure |

## Input and Output Fields

Each entry in `inputs[]` and `outputs[]`. At least one of each is required.

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string | yes | Stable identifier (e.g. `inp-001`, `out-001`) |
| `name` | string | yes | What is received or produced |
| `source` / `consumer` | string | recommended | Who sends an input, who receives an output |

## System Fields

Each entry in `systems[]`:

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | System or tool name |
| `role` | enum | no | `source \| destination \| processor \| notification` |
| `integration_type` | enum | no | `manual \| api \| batch \| ui` |

## Control Fields

Each entry in `controls[]`:

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string | yes | Stable identifier (e.g. `ctrl-001`) |
| `type` | enum | yes | `approval \| audit \| segregation \| validation` |
| `description` | string | yes | What is checked and by whom |

## Validation Section

`score-intake-completeness.mjs` computes these two values and prints them. Copy them here as printed. Never estimate them:

```yaml
validation:
  completeness_score: 85
  ready_for_narrative: true
```

## Handoff Readiness Threshold

The record is ready (`ready_for_narrative: true`) when the PIR passes validation and scores at least 70. Pass the record to `okhp3-stakeholder-and-role-mapping` and then `okhp3-process-narrative-authoring`.

If validation fails or the score is below 70, address the errors, record missing information and ask targeted follow-up questions. Run the scorer again before handoff.
