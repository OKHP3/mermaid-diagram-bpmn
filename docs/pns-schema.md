# Process Narrative Specification (PNS)

The BP-SKILL machine handoff is `pns.yaml`, a single YAML document with
top-level metadata and 13 top-level sections. A Markdown narrative can
accompany it for human review.

Use the [authoring skill's schema reference](../skills/okhp3-process-narrative-authoring/references/pns-schema.md)
for field names, the lifecycle, legacy input compatibility, and traceability
requirements. The [worked example](../skills/okhp3-process-narrative-authoring/assets/fixtures/pns-example.yaml)
is a complete synthetic process. The same [blank template source](../app/scripts/pns-template.mjs)
drives the website download and the repository scaffold.

From the repository root, run:

```bash
node scripts/init-process-artifact.mjs proc-example
node skills/okhp3-process-narrative-authoring/scripts/validate-pns.mjs artifacts/proc-example/pns.yaml
```

Complete the blank scaffold before expecting a validation pass. For handoff
readiness, use the [scoring skill's rules](../skills/okhp3-process-validation-scoring/references/validation-rules.md)
and validate the actual PIR, PNS, and diagram together. Record approval
separately from automated quality scores. These checks cover the implemented
profile and do not certify standards compliance or a real engagement.
