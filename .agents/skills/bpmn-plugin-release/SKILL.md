---
name: bpmn-plugin-release
description: "Follow the BPMN Plugin Release process step by step, for one role at a time. Use when: The maintainer wants the plugin changes on main to go out to npm as a new version. For: Release Preparer, Maintainer, Publish Workflow (GitHub Actions)."
metadata:
  process-id: "proc-plugin-release"
  process-record-version: "1.0"
  process-record-status: "validated"
---

# BPMN Plugin Release

A version number on npm can be used only once, so a release has to be right the first time.

- **Starts when:** The maintainer wants the plugin changes on main to go out to npm as a new version.
- **Finished when:** npm shows the new version, the package it serves was opened and drew an example, and the pages that name the version are merged.

## How to work

1. Find out which role you are helping and which step they are at. Ask if you can't tell.
2. Do only the steps of that role, and the exceptions it handles. For a step that belongs to another role, prepare what they need and hand it over.
3. A decision belongs to the role named beside it. Show the facts and the rule that applies, and let that person decide.
4. Before anything that approves, pays, sends, submits or deletes, show exactly what will happen and get a yes to that from the person whose step it is. If the step belongs to an agent or a system, get the yes from the person you work for. Handing work to one of the roles below is not sending, unless that role is outside the organization, such as a customer or a supplier.
5. Where the steps don't cover the case, or an exception doesn't say whether the work goes on, stop and ask the process owner (Maintainer). If that is who you are helping, say that the record has no answer. Don't fill the gap with what is usual elsewhere. You can still warn about a danger, if you say that the warning isn't from the record.
6. Go through every check of a step before you finish it. If one fails, or you can't tell, stop and ask.
7. When you finish a step, name it by its id and say what came out of it.
8. Take the steps in order, unless a line says where to go. After the last step, the process ends.

## Who does what

A decision or an exception is listed here only when it comes up at the step of another role.

- **Release Preparer:** steps 1, 2, 4, 5, 8, 10; exceptions `exc-timeout`, `exc-exists`
- **Maintainer:** steps 3, 6, 9, 11; decision `gw-warning`; exceptions `exc-refused`, `exc-nothing-new`, `exc-before-publish`, `exc-bad-version`
- **Publish Workflow (GitHub Actions):** step 7

## Steps

### 1. Give the new version its number and its date (`act-version`)

- **Who:** Release Preparer
- **Accountable:** Maintainer
- **Before you start:** Main has plugin changes that are not on npm. `npm view @okhp3/mermaid-diagram-bpmn version` shows the number that is taken. The maintainer has picked the new number.
- **Needs:** Unreleased entries in CHANGELOG.md, Version number on npm
- **Produces:** Draft pull request with the new version
- **Where:** GitHub
- **Rule** (`rule-number-once`): A number that was published on npm can never be used again, not even for a correction.
- **Rule** (`rule-number-pick`): The maintainer picks the new number. Show what has changed in the package and ask.
- **Rule** (`rule-entries`): Every change to the npm package that stands under "Unreleased" moves into the entry of this version, also one that a later merge adds. If one is missing there, go back to step 1. Changes to skills, scripts and the site are not in the package. They may stay under "Unreleased", and where they move too, the entry says so.
- **Rule** (`rule-date`): The date of the version in CHANGELOG.md is the day it is published.
- **Rule** (`rule-no-early-version`): No page says that the new version is on npm before npm has it. Only lib/bpmn-plugin/README.md may name it early, because it ships inside the package.
- **Done when:** CHANGELOG.md has a dated entry for the version, lib/bpmn-plugin/package.json has the new number, and so do fixtures/plugin-smoke/package.json, lib/bpmn-plugin/README.md, docs/capability-ledger.md, docs/version-checklist.md and the claim "Mermaid 13 integration" in scripts/generate-manifest.mjs. The claim there that a version is on npm stays as it is until step 10. `pnpm run manifest:generate` has been run and `pnpm run check:content` passes.

### 2. Work through the release checklist (`act-checklist`)

- **Who:** Release Preparer
- **Accountable:** Maintainer
- **Needs:** Draft pull request with the new version, app/docs/release-checklist.md
- **Produces:** Result of every point on the checklist
- **Where:** GitHub
- **If** (`exc-point-fails`): A point on the checklist does not pass. Do not hand the pull request over for merging. Correct the cause in it and check the point again. If it cannot be corrected, the maintainer decides. Handled by: Release Preparer.
- **Done when:** Every "Pre-release" point in app/docs/release-checklist.md has passed. "UNVERIFIED" and "NO-GO" are not a pass.

### 3. Merge the pull request with the new version into main (`act-merge`)

- **Who:** Maintainer
- **Before you start:** The checks of the pull request have passed and its review comments are answered.
- **Needs:** Draft pull request with the new version, Result of every point on the checklist
- **Produces:** Main with the new version
- **Where:** GitHub
- **Check** (`ctrl-yes`): Only the maintainer merges, publishes the release and deprecates a version.
- **Done when:** The pull request is merged and GitHub Actions has deployed the site.

### 4. Start a new run of the workflow "Publish to npm" on main by hand, with "Dry run" on (`act-dry-run`)

- **Who:** Release Preparer
- **Accountable:** Maintainer
- **Before you start:** No entry about the package is left under "Unreleased" in CHANGELOG.md.
- **Needs:** Main with the new version
- **Produces:** Log of the dry run, Commit that the dry run tested
- **Where:** GitHub Actions
- **Decide** (`gw-dry-run`): Did the dry run pass, and does its log name the new version? Release Preparer decides. Basis: The run is green, and its last step lists the package with the new number. A green run can still say "There are no new packages that should be published", which means that npm already has the number.
  - Passed, and the log names the new version: go to step 5, Fill in the GitHub Release without publishing it.
  - Green, but it says there are no new packages: go to step 1, Give the new version its number and its date.
- **Rule** (`rule-entries`): Every change to the npm package that stands under "Unreleased" moves into the entry of this version, also one that a later merge adds. If one is missing there, go back to step 1. Changes to skills, scripts and the site are not in the package. They may stay under "Unreleased", and where they move too, the entry says so.
- **Rule** (`rule-freeze`): Merge nothing that changes the package from the dry run until the release is out. When such a change is merged anyway, start a new dry run. Another merge, such as one with only documents, needs no new dry run. To see which it is, run `git diff --name-only <tested commit> origin/main -- app/src/lib lib/bpmn-plugin app/package.json app/tsconfig.json LICENSE package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json tsconfig.base.json .node-version scripts/run-plugin-smoke.mjs .github/workflows/publish-npm.yml` after `git fetch origin`. If it prints nothing, the package is unchanged. If it prints anything, start a new dry run.
- **Rule** (`rule-dry-run-free`): An agent may start the dry run without asking, as long as "Dry run" is on.
- **Check** (`ctrl-dry`): Look that "Dry run" is on before you start the workflow by hand. With it off, the same workflow publishes to npm for real.
- **If** (`exc-dry-run-fails`): The dry run is red. Find out why before you do anything else. For network trouble, start a new one. For a fault in the code or the package, fix it in a pull request and begin again at step 1. Nothing has been published, so the number is still free. Handled by: Release Preparer.
- **Done when:** The run has finished, and the tested commit is written down.

### 5. Fill in the GitHub Release without publishing it (`act-form`)

- **Who:** Release Preparer
- **Only when:** "Did the dry run pass, and does its log name the new version?" is "Passed, and the log names the new version"
- **Accountable:** Maintainer
- **Needs:** Commit that the dry run tested, Changelog entry of the version
- **Produces:** Filled-in release form
- **Where:** GitHub
- **Rule** (`rule-freeze`): Merge nothing that changes the package from the dry run until the release is out. When such a change is merged anyway, start a new dry run. Another merge, such as one with only documents, needs no new dry run. To see which it is, run `git diff --name-only <tested commit> origin/main -- app/src/lib lib/bpmn-plugin app/package.json app/tsconfig.json LICENSE package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json tsconfig.base.json .node-version scripts/run-plugin-smoke.mjs .github/workflows/publish-npm.yml` after `git fetch origin`. If it prints nothing, the package is unchanged. If it prints anything, start a new dry run.
- **Done when:** The maintainer has a release form with the tag `v0.X.Y` (the new number), the target main and the changelog entry as its text, or a short version that links to it. The tested commit and the log are beside it. A link that opens GitHub's new-release page with those fields filled in will do.

### 6. Publish the GitHub Release (`act-release`)

- **Who:** Maintainer
- **Inform:** Release Preparer
- **Before you start:** The tag and the version number are the same, and the date in CHANGELOG.md is the day of the release.
- **Needs:** Filled-in release form, Log of the dry run, Commit that the dry run tested
- **Produces:** Published GitHub Release
- **Where:** GitHub
- **Decide** (`gw-go`): Publish this version now? Maintainer decides. Basis: The package on main is the one that the dry run tested, and the checks on main have passed.
  - Publish: go to step 7, Build, test and publish the package to npm.
  - The package on main has changed since the dry run: go to step 4, Start a new run of the workflow "Publish to npm" on main by hand, with "Dry run" on.
  - Not today. Stop here, and begin again at step 1 on the day, because the date in CHANGELOG.md changes: the process ends.
- **Rule** (`rule-number-once`): A number that was published on npm can never be used again, not even for a correction.
- **Rule** (`rule-date`): The date of the version in CHANGELOG.md is the day it is published.
- **Rule** (`rule-freeze`): Merge nothing that changes the package from the dry run until the release is out. When such a change is merged anyway, start a new dry run. Another merge, such as one with only documents, needs no new dry run. To see which it is, run `git diff --name-only <tested commit> origin/main -- app/src/lib lib/bpmn-plugin app/package.json app/tsconfig.json LICENSE package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json tsconfig.base.json .node-version scripts/run-plugin-smoke.mjs .github/workflows/publish-npm.yml` after `git fetch origin`. If it prints nothing, the package is unchanged. If it prints anything, start a new dry run.
- **Check** (`ctrl-yes`): Only the maintainer merges, publishes the release and deprecates a version.
- **Check** (`ctrl-tested`): The package that goes out is the package that the last dry run tested.
- **Done when:** The release is public and the package at its tag is the one that the dry run tested, or the maintainer has said not today.

### 7. Build, test and publish the package to npm (`act-publish`)

- **Who:** Publish Workflow (GitHub Actions)
- **Only when:** "Publish this version now?" is "Publish"
- **Accountable:** Maintainer
- **Inform:** Release Preparer
- **Needs:** Published GitHub Release
- **Produces:** New version on npm, Log of the publication
- **Where:** GitHub Actions, npm
- **Check** (`ctrl-no-token`): Nobody publishes from their own computer or with an npm token. Only the workflow publishes.
- **If** (`exc-refused`): The publish step says "Not found", or shows an error about sign-in or permission. npm refuses the package. npm took nothing, so the number is still free. Compare the Trusted Publisher settings on npmjs.com with the table in app/docs/release-checklist.md, then run the failed job again, once. Handled by: Maintainer. Escalation: If the same error comes back, stop and write down the exact message. Do not use a token instead.
- **If** (`exc-timeout`): The publish step ends in a timeout or a server error. npm may have taken the package, and may not. Wait five minutes and run `npm view @okhp3/mermaid-diagram-bpmn version`. If it prints the new version, step 7 counts as done although the run is red. Go on with step 8. If it does not, get the maintainer's yes and run the failed job again, because that publishes. Handled by: Release Preparer.
- **If** (`exc-nothing-new`): The publish step is green, but its log says "There are no new packages that should be published". The run is green, but it published nothing. npm already has the number in lib/bpmn-plugin/package.json. If an earlier attempt at this release put it there, go on with step 8. If it is an old number, nothing went out. Show the maintainer both numbers. The maintainer decides what comes next. Handled by: Maintainer.
- **If** (`exc-exists`): The publish step says that the version already exists. npm says that the version is already there. Do not publish again. Wait five minutes and run `npm view @okhp3/mermaid-diagram-bpmn version`. If it prints the new version, step 7 counts as done although the run is red. Go on with step 8. If it does not, stop and write down the message. Handled by: Release Preparer.
- **If** (`exc-before-publish`): The install, the type check, a test or another step before the publish step fails. The run fails before it reaches the publish step. For network trouble, run the failed job again. For a fault in the code, do not run it again. The tag is public, and it keeps the fault. Correct the fault and take the next number, beginning at step 1. The public release and its tag stay as they are, unless the maintainer says otherwise. In CHANGELOG.md, the entry moves to the new number. If you cannot tell which of the two it is, show the maintainer the log. Handled by: Maintainer.
- **Done when:** The job that publishes is green, and its log names the new version.

### 8. Check the package that npm serves (`act-check`)

- **Who:** Release Preparer
- **Accountable:** Maintainer
- **Needs:** New version on npm, Log of the publication
- **Produces:** Result of the check, List of old versions that need a warning, with the text of the warning
- **Where:** npm, GitHub Actions
- **Decide** (`gw-warning`): Is there an old version that people should leave, and that npm shows no warning for? Maintainer decides. Basis: An old version needs a warning when it has a bad fault, or when it no longer works with a current Mermaid, as with 0.1.0 and 0.1.1, which got theirs on 2026-12-31.
  - An old version needs a warning: go to step 9, Put a warning on the old versions that people should leave.
  - No old version needs one: go to step 10, Correct the pages that name the version on npm.
- **If** (`exc-open-fails`): The job "Open the published package" fails, and the publish step passed. npm has the version, but the check of the published files fails. Do not publish again. A few minutes later, run `pnpm run check:public-downloads --only release`. If it passes, go on with this step. If it does not, stop and show the maintainer what it says. Handled by: Release Preparer.
- **Done when:** `npm view @okhp3/mermaid-diagram-bpmn version` prints the new number, a clean install in an empty folder draws an example, and the job "Open the published package" is green, or `pnpm run check:public-downloads --only release` passes by hand.

### 9. Put a warning on the old versions that people should leave (`act-deprecate`)

- **Who:** Maintainer
- **Only when:** "Is there an old version that people should leave, and that npm shows no warning for?" is "An old version needs a warning"
- **Consult:** Release Preparer
- **Before you start:** The maintainer is signed in to npm with `npm login`. The preparer has written out `npm deprecate "@okhp3/mermaid-diagram-bpmn@<version>" "<what to do instead>"`, one command for each version.
- **Needs:** List of old versions that need a warning, with the text of the warning
- **Produces:** Warning on the old versions
- **Where:** npm
- **Check** (`ctrl-yes`): Only the maintainer merges, publishes the release and deprecates a version.
- **Done when:** `npm view @okhp3/mermaid-diagram-bpmn@<version> deprecated` prints the warning for each of them, and the other versions are as they were.
- **Then:** go to step 10, Correct the pages that name the version on npm.

### 10. Correct the pages that name the version on npm (`act-pages`)

- **Who:** Release Preparer
- **Accountable:** Maintainer
- **Before you start:** npm shows the new version.
- **Needs:** Result of the check
- **Produces:** Draft pull request with the corrected pages
- **Where:** GitHub
- **Rule** (`rule-no-early-version`): No page says that the new version is on npm before npm has it. Only lib/bpmn-plugin/README.md may name it early, because it ships inside the package.
- **Rule** (`rule-history-stays`): Dated records and lines such as "since 0.4.0" keep the old number.
- **Done when:** The repository was searched for the old number, not only for "on npm". Every line that means "the version on npm" has the new number, also the claim in scripts/generate-manifest.mjs, and `pnpm run manifest:generate` has been run.

### 11. Merge the pull request with the corrected pages (`act-merge-pages`)

- **Who:** Maintainer
- **Before you start:** The checks of the pull request have passed and its review comments are answered.
- **Needs:** Draft pull request with the corrected pages
- **Produces:** Site that names the new version
- **Where:** GitHub
- **Check** (`ctrl-yes`): Only the maintainer merges, publishes the release and deprecates a version.
- **Done when:** The pull request is merged and GitHub Actions has deployed the site.

## For the whole process

- **Risk:** A published number cannot be used again. Something merged after the dry run goes out untested. A page can name a version that npm does not have.
- **If** (`exc-bad-version`): Somebody finds a bad fault in a version that is already on npm. A version on npm has a bad fault. The maintainer puts a warning on that version, in the way step 9 describes, while the next version is prepared from step 1. The release preparer writes the command and the text of the warning. As long as no corrected version is out, the text names the last version without the fault. The number is not used again. Handled by: Maintainer.

## Where this comes from

This skill was written from `references/process-record.yaml`. When the process changes, write the skill again from the new record. Don't edit the steps here.
