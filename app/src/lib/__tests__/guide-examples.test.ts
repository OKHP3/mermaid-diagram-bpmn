/**
 * The user guide in docs/guide/ shows diagrams to people and to agents. Its
 * pictures and text drawings are what the plugin draws from the example files,
 * and an example that a page prints is one of those files. That every sample in
 * the guide reads without a problem is checked in documented-samples.test.ts.
 *
 * After an intended change: `vitest run guide-examples -u`.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createMermaid } from 'mermaid';
import { describe, expect, it } from 'vitest';
import { diagnose } from '../bpmn-diagnose';
import { BPMN_EXAMPLES } from '../bpmn-examples';
import { bpmnPlugin } from '../bpmn-plugin';
import { readLevel } from '../url-share';

const GUIDE = resolve(__dirname, '../../../../docs/guide');
const read = (path: string) => readFileSync(join(GUIDE, path), 'utf8').replace(/\r\n/g, '\n');
const EXAMPLES = readdirSync(join(GUIDE, 'examples')).map(file => file.replace(/\.mmd$/, ''));
const PAGES = readdirSync(GUIDE).filter(file => file.endsWith('.md'));

/** Diagrams that a page prints without a file of their own. */
const PRINTED_ONLY = ['agents.md'];

async function host() {
  const mermaid = createMermaid();
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
  await mermaid.registerPlugins([bpmnPlugin]);
  return mermaid;
}

describe('user guide', () => {
  it.each(EXAMPLES)('shows what the plugin draws from %s', async name => {
    const mermaid = await host();
    const source = read(`examples/${name}.mmd`);
    const { svg } = await mermaid.render(`guide-${name}`, source);
    const { text } = await mermaid.render(`guide-${name}-text`, source, { format: 'ascii' });
    // The page behind a picture can be dark, so the picture brings its own white.
    await expect(svg.replace('style="', 'style="background:#fff;')).toMatchFileSnapshot(join(GUIDE, `figures/${name}.svg`));
    await expect(`${text.trimEnd()}\n`).toMatchFileSnapshot(join(GUIDE, `figures/${name}.txt`));
  });

  it('prints example files, not versions of its own', () => {
    const files = EXAMPLES.map(name => read(`examples/${name}.mmd`));
    for (const page of PAGES.filter(page => !PRINTED_ONLY.includes(page))) {
      for (const [, block] of read(page).matchAll(/```process-map\n([\s\S]*?)```/g)) {
        expect(files, `${page}: ${block.slice(0, 60)}`).toContain(block);
      }
    }
  });

  it('prints the text drawing of its first example, and links to pictures that exist', () => {
    const index = read('README.md');
    expect(index).toContain(`\`\`\`text\n${read('figures/first-diagram.txt')}\`\`\``);
    const shown = PAGES.flatMap(page => [...read(page).matchAll(/\]\(figures\/([\w-]+)\.(?:svg|txt)\)/g)].map(match => match[1]));
    expect([...new Set(shown)].sort()).toEqual([...EXAMPLES].sort());
  });

  it('sends each reader to a page and a level that exist, under the name on the map', () => {
    const links = PAGES.flatMap(page => [...read(page).matchAll(/\/playground(\?example=[^)"\s]+)/g)].map(match => match[1]));
    expect(links.length).toBeGreaterThan(10);
    for (const link of links) {
      const example = BPMN_EXAMPLES.find(({ id }) => id === new URLSearchParams(link).get('example'));
      expect(example, link).toBeDefined();
      const { pages, levels } = diagnose(example!.source);
      const { page, depth } = readLevel(link);
      if (page) expect(pages.map(({ id }) => id), link).toContain(page);
      expect(depth ?? 0, link).toBeLessThanOrEqual(levels);
    }

    const map = read('levels.md');
    const boxes = [...map.matchAll(/click (\w+) href "[^"?]+(\?[^"]+)"/g)];
    expect(boxes).toHaveLength(5);
    const { pages } = diagnose(BPMN_EXAMPLES.find(({ id }) => id === '15-order-to-cash')!.source);
    for (const [, box, link] of boxes)
      expect(map).toContain(`${box}["${pages.find(({ id }) => id === readLevel(link).page)?.label}"]`);
  });
});
