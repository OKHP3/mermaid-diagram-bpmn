#!/usr/bin/env node
/**
 * Opens one issue when Mermaid gets a BPMN diagram of its own. docs/strategy.md names that as the event that changes the plan.
 *
 *   node scripts/mermaid-bpmn-alarm.mjs             look, and print what it found
 *   node scripts/mermaid-bpmn-alarm.mjs --issue     also open or update the issue (needs GITHUB_TOKEN and GITHUB_REPOSITORY)
 *
 * Since Mermaid 13, every diagram is a package that `mermaid` depends on, such as @mermaid-js/diagram-venn. So the list of
 * packages on npm is enough, and nothing has to be downloaded or run.
 * Exit code: 0, also when it raises the alarm. 1 when it could not look.
 */

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareVersions, isStable } from './technology-inventory.mjs';

const PACKAGE = '@mermaid-js/diagram-bpmn';
const MARKER = '<!-- mermaid-bpmn-alarm:';
const LABEL = 'mermaid-bpmn';
/** From nothing to news. An issue only ever moves up. */
const STAGES = ['none', 'package', 'preview', 'stable'];

const diagrams = (metadata, version) => Object.keys(metadata.versions[version].dependencies ?? {}).filter((name) => name.startsWith('@mermaid-js/diagram-')).sort();
const isBpmn = (name) => /bpmn|process/i.test(name.slice('@mermaid-js/'.length));
const publishedAt = (metadata, version) => Date.parse(metadata.time?.[version] ?? 0);

/** What npm says. `hasPackage` tells whether the diagram is published by itself, which can come before Mermaid includes it. */
export function findBpmn(metadata, hasPackage) {
  const versions = Object.keys(metadata.versions ?? {});
  const stable = versions.filter(isStable).sort(compareVersions);
  const newest = stable.at(-1);
  if (!newest) throw new Error('npm returned no stable Mermaid version');
  // Mermaid could change how it is built. Then an empty list would look like good news for ever.
  if (!diagrams(metadata, newest).length) throw new Error(`mermaid ${newest} names no diagram packages, so this check can't see its diagrams any more. Find another way to look.`);
  const withBpmn = (list) => list.find((version) => diagrams(metadata, version).some(isBpmn));
  const inStable = withBpmn(stable);
  // Only previews that came after the newest stable version. Alpha versions of 13 are history.
  const inPreview = withBpmn(versions.filter((version) => !isStable(version) && publishedAt(metadata, version) > publishedAt(metadata, newest))
    .sort((a, b) => publishedAt(metadata, a) - publishedAt(metadata, b)));
  const version = inStable ?? inPreview ?? null;
  return {
    stage: inStable ? 'stable' : inPreview ? 'preview' : hasPackage ? 'package' : 'none',
    version,
    packages: version ? diagrams(metadata, version).filter(isBpmn) : hasPackage ? [PACKAGE] : [],
    looked: { newest, diagrams: diagrams(metadata, newest).length },
  };
}

const TITLES = {
  package: () => `Mermaid published a BPMN diagram package: ${PACKAGE}`,
  preview: ({ version }) => `A Mermaid preview has its own BPMN diagram: ${version}`,
  stable: ({ version }) => `Mermaid has its own BPMN diagram: ${version}`,
};
const NEWS = {
  package: () => 'The package is on npm. No Mermaid version includes it yet.',
  preview: ({ version }) => `\`mermaid@${version}\` includes it. That is a preview, so it can still change.`,
  stable: ({ version }) => `\`mermaid@${version}\` includes it, and everybody who updates Mermaid gets it.`,
};

export const issueText = (found) => ({
  title: TITLES[found.stage](found),
  body: `${MARKER}${found.stage} -->
${NEWS[found.stage](found)} Found by name: ${found.packages.map((name) => `\`${name}\``).join(', ')}. Check first that it really is BPMN.

[docs/strategy.md](https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/docs/strategy.md) names this as the event that changes the plan. What to look at:

1. **The first word.** Which words does Mermaid's diagram read? A text that starts with \`process-map\` must still come here. Texts that start with \`bpmn-beta\` go to Mermaid as soon as it has them (DEC-039).
2. **The test beside Mermaid.** \`app/src/lib/__tests__/bpmn-beside-mermaid.test.ts\` uses a stand-in for Mermaid's diagram. It fails once this repository has that Mermaid version. Put the real diagram in its place.
3. **The plan.** Decide what this plugin is for, next to Mermaid's own. Put the decision in \`app/docs/decisions.md\` and update the strategy.
4. **The public pages.** They say that Mermaid has no BPMN diagram, here and on the project page.

This issue is updated when the news changes. Close it when the plan is settled. It stays closed unless there is more news.`,
});

/** What to do about the issue: nothing, open one, or update the one there is. */
export function nextAction(found, issues) {
  if (found.stage === 'none') return { kind: 'nothing' };
  const before = issues.find(({ body, pull_request }) => !pull_request && body?.includes(MARKER));
  if (!before) return { kind: 'open', ...issueText(found) };
  const stage = before.body.slice(before.body.indexOf(MARKER) + MARKER.length).split(' ')[0];
  if (STAGES.indexOf(found.stage) <= STAGES.indexOf(stage)) return { kind: 'nothing', number: before.number };
  return { kind: 'update', number: before.number, comment: NEWS[found.stage](found), ...issueText(found) };
}

async function get(url, allow = []) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok && !allow.includes(response.status)) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

async function main(argv) {
  const metadata = await (await get('https://registry.npmjs.org/mermaid')).json();
  const hasPackage = (await get(`https://registry.npmjs.org/${PACKAGE.replace('/', '%2F')}`, [404])).ok;
  const found = findBpmn(metadata, hasPackage);
  console.log(found.stage === 'none' ? `No BPMN diagram in Mermaid. Looked at the ${found.looked.diagrams} diagrams of ${found.looked.newest}, newer previews and ${PACKAGE}.` : TITLES[found.stage](found));
  if (!argv.includes('--issue')) return;

  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository } = process.env;
  if (!token || !repository) throw new Error('--issue needs GITHUB_TOKEN and GITHUB_REPOSITORY');
  const github = async (path, method = 'GET', body) => {
    const response = await fetch(`https://api.github.com/repos/${repository}/issues${path}`, {
      method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error(`${method} issues${path}: HTTP ${response.status}`);
    return response.json();
  };
  if (found.stage === 'none') return;
  const action = nextAction(found, await github(`?labels=${LABEL}&state=all&per_page=100`));
  const { title, body } = action;
  if (action.kind === 'open') console.log(`Opened issue ${(await github('', 'POST', { title, body, labels: [LABEL] })).number}`);
  if (action.kind === 'update') {
    await github(`/${action.number}`, 'PATCH', { title, body, state: 'open' });
    await github(`/${action.number}/comments`, 'POST', { body: action.comment });
    console.log(`Updated issue ${action.number}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
