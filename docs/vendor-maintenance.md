# Vendor version maintenance

The exact current dependency declarations and lockfiles are authoritative.
[Technology versions](technology-versions.md) contains the complete generated
inventory, including current/latest comparisons, transitive packages, actions,
and source links. Dated sections of the older inventory and compatibility
documents remain historical evidence.

## Automated update path

The **Coordinated dependency updates** workflow runs daily at 09:15 UTC and can
also be dispatched manually. It maintains one candidate branch and review PR.

1. Read publisher registry metadata and select the highest stable, nondeprecated
   release at least 24 hours old. Alpha, beta, RC, undated, and future releases
   are rejected. A failed lookup fails the candidate instead of guessing.
2. Pin active workspace and standalone-fixture dependencies exactly. Unused
   catalog entries and local tarball references are preserved. Security
   overrides advance within their existing major; transitive dependencies
   continue to follow their parent packages' supported constraints.
3. Select the current stable Node LTS and Python bugfix release from their
   official release indexes. CI reads `.node-version` and `.python-version`.
   Node types follow that LTS major. The selected pnpm version is exact in
   `packageManager` and is installed before regenerating lockfiles.
4. Use the later of the npm and official GitHub release times for Mermaid on both schedules. Synchronize Mermaid's source target, fixture, CDN example/tests,
   current documentation, and release manifest. The plugin's peer range (such as `^13.0.0`) stays while the tested version is
   inside it, and starts again at the tested version when a new major arrives.
   Historical evidence is excluded from synchronization and covered by tests.
5. Refresh transitive resolutions within their parent ranges with
   `pnpm -r update --depth Infinity --lockfile-only --no-save`. Use a frozen
   install to verify that lockfile. Install and build the packed-plugin fixture to regenerate its isolated
   lockfile, then commit the candidate and workspace lockfile. The fixture's
   local-tarball lockfile remains ignored under the existing repository policy;
   its direct vendor versions are exact and every CI run rebuilds the fixture.
   Explicitly dispatch full CI for that
   exact SHA, including security/license gates, unit tests, Python maintenance
   tests, packaged-plugin smoke, Chromium/Firefox/WebKit, and visual comparison.
6. Open/update the review PR only if CI succeeds. Failed unchanged candidates
   are retried on the next run. Conflicting branches fail for maintainer review;
   history is never force-pushed. No update is automatically merged or published
   to npm. Merging the reviewed PR triggers the normal validated Pages workflow.

A blocked update names the selected Mermaid version and failing stage in the job summary. When GitHub CLI returns a dispatch URL, the watch summary links directly to the coordinated run.

The **Mermaid release detection** workflow runs hourly at minute 23 and can be
manually dispatched. It compares stable, dated, nondeprecated npm releases with
matching official `mermaid@X.Y.Z` GitHub releases, excluding tiny-package tags.
Its artifact and job summary report both newly detected and eligible versions.
A newly published release is visible immediately without bypassing the 24-hour
maturity window. GitHub scheduled jobs may be delayed; cadence is not a guarantee
of exact execution time.

Once eligible, a version newer than both main and the existing candidate
explicitly dispatches the coordinated pipeline above. An existing candidate
avoids repeated hourly dispatches; the daily pipeline retries failed unchanged
candidates. Missing publisher metadata fails detection. Detection never edits
pins, proves compatibility, merges or deploys by itself. Use `pnpm run
vendor:watch` for the same read-only check locally; `--output <path>` retains JSON.

The hourly workflow also runs `pnpm run vendor:bpmn-alarm`. It reads the diagram packages of Mermaid's releases and previews on npm, and looks for one
whose name has "bpmn" or "process" in it. When there is one, it opens an issue labeled `mermaid-bpmn`, and updates it only when there is more to
say. The plugin and Mermaid's own diagram may then answer to the same first words, so the issue says what to check.

On November 3, 2026 this check detected Mermaid 12.3.0 from both publishers.
The later npm publication timestamp was 13:18:31.144 UTC, making it eligible on
November 4 at 13:18:31.144 UTC (7:18 a.m. Central). This is detection evidence,
not a claim that 12.3.0 passed the adapter compatibility suite.

Dependabot owns GitHub Actions version updates. Its normal npm version updater
is replaced by this coordinated workflow so it cannot split the Mermaid pin
from its integration files. GitHub security alerts and security updates remain
separate; the release gate also audits dependencies on each CI run.

GitHub's built-in token can dispatch workflows explicitly. PR-triggered runs
created by that token may require a maintainer to select **Approve workflows to
run**; they are additional to the explicit CI already linked in the PR. The
repository must allow Actions to create pull requests. The updater uses scoped
contents, pull-request, and Actions write permissions and does not approve PRs.

## Runtime decisions reviewed December 22, 2026

| Component | Selection | Follow-through |
| --- | --- | --- |
| pnpm | 12.30.1 | GitHub now reads the application document of pnpm 12 lockfiles. The inventory validates both the package manager and application documents. Use the declared native pnpm or a recent Corepack with pnpm 12 support. Corepack 0.34.2 looks for an obsolete pnpm.cjs entry. |
| Node and Python | 26.15.1 LTS and 3.15.3 in CI | Replit declares Node 24, Python 3.11 and stable-25_05. Confirm available modules and test the provider environment before changing them. See [Replit's Nix channel](#replits-nix-channel). Python is maintenance-only. |
| Maturity | 24 hours | At review, plugin-react 6.4.0 and lucide-react 1.95.0 were too new. Select newly eligible versions on the next coordinated run. |
| Browsers and system dependencies | Playwright and provider managed | Install the revisions selected by Playwright. Keep native platform and manual accessibility evidence separate. |

Sources: [Mermaid releases](https://github.com/mermaid-js/mermaid/releases),
[Node support](https://nodejs.org/en/about/previous-releases),
[Python support](https://devguide.python.org/versions/),
[GitHub pnpm support](https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories),
[GitHub workflow triggers](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow).

## Replit's Nix channel

`.replit` names `stable-25_05`. NixOS stopped security updates for it after
[December 31, 2025](https://nixos.org/blog/announcements/2025/nixos-2511/). Checked on December 31, 2026:

| Channel | Security updates end | On Replit |
| --- | --- | --- |
| 25.05 | December 31, 2025 | Yes, in use |
| 25.11 | [June 30, 2026](https://nixos.org/blog/announcements/2025/nixos-2511/) | Named in public Replit projects, not confirmed |
| 26.05 | [December 31, 2026](https://nixos.org/blog/announcements/2026/nixos-2611/) | [Reported missing on October 1, 2026](https://github.com/Esteve32/GreenElephantorg/pull/40) |
| 26.11 | [June 30, 2027](https://nixos.org/blog/announcements/2026/nixos-2611/) | Not seen yet |

The last column comes from other projects on GitHub, not from Replit. Before a change, check the list in Replit itself.

Moving to 25.11 would swap one unsupported channel for another, so the setting stays until Replit offers 26.11.
The channel supplies only the system libraries that Chromium needs for local browser checks. Node and Python come from
Replit's modules, and the public site is built on GitHub.

When 26.11 appears: change `channel` in `.replit`, start the app and the local browser check once in Replit, then run
`pnpm run technology:check`.

## Local maintenance

### License and dependency checks

Scan every workspace dependency with `pnpm licenses list --recursive --json`. The application imports runtime libraries declared as development dependencies. Empty and malformed license scans fail. The release gate verifies the running package manager against the exact manifest pin.

Mermaid 13 supplies its own `LICENSE` and `THIRD_PARTY_NOTICES`. The build emits both files together as `third-party-notices.txt`. The old ELK and Khroma exceptions have been removed. Neither library occurs in the current graph.

The workspace pins the existing transitive selector parser to 6.1.6 and minimatch to 11.0.20 for [the selector parser advisory](https://github.com/advisories/GHSA-rj75-hqrm-r3gf) and the minimatch [glob](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4) advisories. Retest Tailwind typography and skill archiving when their parents change.

Three Replit Vite tools have missing license metadata. The gate records their
exact reviewed versions separately, and the Vite configuration includes them
only for `serve`, never `build`. This is a development-only exception, not a
license claim. A changed version or any other unknown license blocks the
candidate until reviewed. No blanket `Unknown` allowance is used.

### Commands

Use the exact pnpm in `packageManager`, then run:

```sh
pnpm run vendor:test
pnpm run vendor:update
pnpm install --no-frozen-lockfile
pnpm run plugin:smoke
pnpm run vendor:check
pnpm run technology:check -- --output docs/technology-versions.md --json docs/technology-versions.json
```

Run full CI before merge. On Windows, use `pnpm run plugin:smoke` so child
processes inherit the selected package manager. The plugin declaration-copy
step uses Node APIs and does not require Unix `cp`.

Replit uses `bash scripts/replit-pnpm.sh`. Verify that it reports the exact manifest pin before starting a migration. The older bundled launcher can fail on native pnpm packages. The post-merge hook sets `CI=true` for unattended dependency restoration.
