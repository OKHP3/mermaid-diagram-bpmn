# Compare versions of one process

Install this whole folder in an Agent Skills client, or run the dependency-free
Node.js helper here. [SKILL.md](SKILL.md) gives the review procedure.
[Comparison rules](references/comparison.md) explain the evidence and options.

Try the three fictional purchase reviews below. The second command prints the
same findings as YAML.

```sh
node scripts/compare-process-versions.mjs North=assets/fixtures/north.yaml South=assets/fixtures/south.yaml West=assets/fixtures/west.yaml
node scripts/compare-process-versions.mjs --format yaml North=assets/fixtures/north.yaml South=assets/fixtures/south.yaml West=assets/fixtures/west.yaml
```

In a source checkout, run `node --test tests/*.test.mjs` from this folder
to check the comparison and its evidence rules. The portable ZIP includes
the sample records and omits the test files.

The three sites share the approval and return routes. North records a second
sign-off with no waiver. West records a waiver. South leaves the control
undocumented. Ask South who signs off and when. The 48 elapsed hours at
South cannot be equated to two business days without calendar evidence.

Records by separate authors need two more inputs: `--scope`, which says why
their boundaries are the same, and `--review`, a file that pairs the steps,
roles and controls each author named differently. [Comparison rules](references/comparison.md#optional-decisions-from-the-analyst)
has the format. Without `--scope` the command stops, and without `--review` most
rows show one record at a time.

The outputs describe the records. They do not establish what actually happens
at a site, choose a preferred version or update a source. The fixtures test
observable behavior. They do not establish live agent performance.
