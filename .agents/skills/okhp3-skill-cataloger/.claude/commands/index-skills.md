Run the okhp3-skill-cataloger in full index mode to scan root-level family folders and refresh the root README.md for the distribution surface.

Use this command in distribution repos (e.g., skillz). In an application repo it finds no root-level families. If that repo keeps packages in a flat `skills/` folder, the run stops and names the catalog command to use instead.

Steps:
1. Confirm working directory is the project root.
2. Find the generator script — prefer `scripts/gen-skills-readme.py`, fall back to `.agents/skills/okhp3-skill-cataloger/scripts/gen-skills-readme.py`.
3. Run: `python3 {script} --full`
   Full index mode always uses library layout (family/skill/SKILL.md).
   README.md is created automatically if it doesn't exist. Preview first with `--dry-run`: a first run can absorb and delete a family README.md unless you pass `--no-absorb-readme`.
4. Report: number of skills indexed, how many per family, whether README.md was created or updated, and any validation warnings.

Note: .agents/ is excluded from the root scan. The cataloger does not include itself in the distribution index.

For project-level skills (active in this repo): use /catalog-skills instead.
