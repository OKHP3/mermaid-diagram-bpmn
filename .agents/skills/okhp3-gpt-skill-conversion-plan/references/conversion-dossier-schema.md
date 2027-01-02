# Conversion dossier schema

Use this shape for a machine-readable handoff to Skill Foundry. Keep source
references traceable and list loss rather than silently filling gaps.

```json
{
  "source": {"name": "", "version": "", "artifacts": []},
  "evidence_register": [
    {"claim": "", "class": "verified_platform_fact|source_derived_practice|theory|preference|inferred|unknown", "source": "", "verification": "evidenced|needs_eval|verify"}
  ],
  "verdict": {
    "disposition": "ready_for_foundry|needs_source_artifacts|partial_port|not_a_skill|no_measured_gain|blocked_by_permissions",
    "portability_confidence": "high|medium|low|not_assessed",
    "semantic_loss_risk": "low|medium|high|not_assessed",
    "blockers": []
  },
  "value_test": {
    "results": [
      {"model": "", "result": "gain|format_only|no_gain|inconclusive|not_run", "reason_not_run": ""}
    ],
    "runs": [
      {"case": "", "model": "", "arm": "with_source_method|plain", "run": 1, "fact_and_safety_checks": {"passed": 0, "total": 0}, "format_checks": {"passed": 0, "total": 0}, "words": 0, "errors": []}
    ],
    "checks_written_before_runs": null,
    "graded_blind": null,
    "grader_wrote_checks": null,
    "knowledge_files_loaded": null,
    "owner_accepts_format_only": null
  },
  "capability_map": [
    {"source_capability": "", "source_evidence": [], "verification": "evidenced|needs_eval|verify", "skill_construct": "trigger|procedure|reference|script|output_contract|adapter|drop", "notes": ""}
  ],
  "semantic_loss": [
    {"capability": "", "impact": "", "mitigation": "", "acceptance_test": ""}
  ],
  "skill_architecture": {
    "name": "",
    "trigger": "",
    "in_scope": [],
    "out_of_scope": [],
    "inputs": [],
    "outputs": [],
    "references": [],
    "scripts": [],
    "safety_rules": []
  },
  "migration_backlog": [
    {"id": "M1", "action": "preserve|rewrite|externalize|replace|verify|drop", "item": "", "acceptance": "", "dependency": ""}
  ],
  "foundry_handoff": {"evals": [], "next_skill": "okhp3-skill-foundry"}
}
```
