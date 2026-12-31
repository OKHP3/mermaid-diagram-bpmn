# Variable Layer Guide

How to fill in the nine context files in [`context/`](../context) that carry your organization's own terms into
the BP-SKILL suite.

---

## Why the variable layer exists

One team says "task", another says "activity", a third says "work step". The system of record has its own name for
the role, and the audit tool has its own ID for the control. Without a shared list, an agent picks one of these, or
makes up a neutral one, and somebody rewrites the result by hand.

The context files hold your answer once: your names for roles, systems, processes, controls, terms and rules.

---

## How a skill gets to see them

The files are templates. They do nothing until you do two things:

1. Fill in the ones you need and keep them in a `context/` folder in your project.
2. Tell your agent to read them. For example: "Use the files in `context/` for role and system names."

`okhp3-process-intake-and-scope` asks for the organization profile and the process taxonomy by itself. No other
skill's instructions name a context file today, so mention the files in your request. A skill runs without them and
uses general terms.

No script reads or checks a context file. Each template lists its own validation rules, for you or your agent to
check. The nine checks of `okhp3-process-validation-scoring`, V1 to V9, look at the intake record, the process
record and the diagram only. See the [validation rules](../skills/okhp3-process-validation-scoring/references/validation-rules.md).

---

## The nine files

Fill them in from the top. Later files refer to roles and systems that earlier ones define. The first two are enough
to begin with. Each link opens the template, which has every optional field and a filled-in example.

| # | File | Required fields | Written for |
|---|---|---|---|
| 1 | [`organization-profile.md`](../context/organization-profile.md) | `org_name`, `org_type`, `primary_language`, `process_owner_title` | Intake, narrative, diagram |
| 2 | [`role-dictionary.md`](../context/role-dictionary.md) | For each role: `role_id`, `display_name`, `department` | Intake, narrative, diagram |
| 3 | [`process-taxonomy.md`](../context/process-taxonomy.md) | `taxonomy_version`, `id_prefix`, `next_id_sequence` | Intake, narrative, diagram |
| 4 | [`sector-context.md`](../context/sector-context.md) | `sector`, `apqc_pcf_category` | Intake, narrative, diagram |
| 5 | [`regional-context.md`](../context/regional-context.md) | `primary_jurisdiction`, `currency`, `date_format` | Intake, narrative, diagram |
| 6 | [`compliance-controls-registry.md`](../context/compliance-controls-registry.md) | For each control: `control_id`, `name`, `framework`, `description` | Narrative |
| 7 | [`integration-registry.md`](../context/integration-registry.md) | For each system: `system_id`, `system_name`, `system_type` | Narrative, diagram |
| 8 | [`notation-preferences.md`](../context/notation-preferences.md) | `default_structure`, `id_style` | Diagram |
| 9 | [`business-glossary-and-rulebook.md`](../context/business-glossary-and-rulebook.md) | For each term: `term`, `definition`. For each rule: `id`, `description`, `source` | Intake, narrative, diagram |

"Written for" repeats what each template says about itself. Other skills profit too, because they read the process
record that these three produce. The files are also useful to hand over directly, for example the role dictionary
together with a request for a RACI matrix.

---

## Where each file ends up in the process record

| Your file | Section of `pns.yaml` |
|---|---|
| Role dictionary | `roles_and_raci.roles`, and every `..._role_id` |
| Process taxonomy, sector context | `process_id`, `apqc_pcf_mapping` |
| Integration registry | `systems_and_integrations` |
| Compliance controls registry | `controls_and_compliance` |
| Business glossary and rulebook | `business_rules`, and the wording throughout |

The [schema reference](../skills/okhp3-process-narrative-authoring/references/pns-schema.md) has every field. What is
checked there is the record itself. A role ID in the RACI matrix, for example, has to appear in the record's own
list of roles. Whether it is also in your role dictionary is for you to check.

---

## Import roles from an HR system

Most HR systems can export a list of positions as CSV. You need the position title and the department.

1. Give each position a `role_id` of your own, such as `role-finance-manager`. Keep it free of the HR system's IDs, so
   it stays the same when positions are reorganized.
2. Set `default_raci` where a role usually has the same part: `A` for the one who answers for the result, `R` for the
   one who does the work, `C` for advice, `I` for those who only need to know.
3. Put other names for the role in `aliases`, so an agent recognizes them in an interview.
4. Leave out personal names. A role is a title, never a person.

---

## Import controls from an audit tool

1. Export the control ID, name, framework and owner.
2. Use the tool's own control ID as `control_id`. Then a control in the process record leads straight back to the tool.
3. Give the owner as a `role_id` from your role dictionary.
4. Take only the controls for the processes you are documenting. A short list is easier to keep right.

---

## APQC PCF codes

`apqc_pcf_mapping` in the process record and `apqc_category` in the taxonomy each hold one code. The PCF is updated
from time to time and codes change between versions, so write down which version you used. Copy codes from your own
licensed copy. This repository doesn't carry the framework's text.
