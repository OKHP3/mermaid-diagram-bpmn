/**
 * Reads every example in a copy of Mermaid's own repository and checks that every word in the drawing is in the steps:
 *
 *     node lib/mermaid-steps/test/examples.mjs path/to/mermaid/e2e/diagrams
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readAsSteps, stepsText, writers } from '../src/index.ts';

const root = process.argv[2];
if (!root) throw new Error('Name the folder e2e/diagrams of a copy of Mermaid.');
const { createMermaid } = await import(pathToFileURL(createRequire(new URL('../../../app/package.json', import.meta.url)).resolve('mermaid')).href);
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(file => file.isFile() && file.name.endsWith('.mmd')).map(file => join(file.parentPath, file.name));
const ENTITIES = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
/** The words in the drawing, as Mermaid laid them out. */
const drawn = svg => [...svg.replace(/<style[\s\S]*?<\/style>/g, '').matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
  .map(([, inner]) => inner.replace(/<\/?[a-z][^>]*>/g, ' ').replace(/&(?:#(\d+)|(\w+));/g, (whole, code, name) => (code ? String.fromCodePoint(code) : ENTITIES[name] ?? whole))).join(' ')
  // Pictures without an alt text, icons beside words, and the tab on a frame, which the steps say in words of their own.
  .replace(/<img[^>]*>?/gi, ' ').replace(/\bfa[a-z]*:fa-[\w-]+/g, ' ').split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word) && !/^(alt|opt|loop|par|critical|break)$/.test(word));
const same = text => text.toLowerCase().normalize('NFKC').replace(/[\u00ad\u200b]/g, '');
const read = {};
let lost = 0;
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const mermaid = createMermaid();
  let type, svg;
  try { ({ diagramType: type } = await mermaid.prepare(source)); if (!writers.has(type)) continue; ({ svg } = await mermaid.render('x', source)); } catch { continue; }
  const text = stepsText(await readAsSteps(mermaid, source));
  const words = same(text).replace(/\s+/g, '');
  read[type] = (read[type] ?? 0) + 1;
  const missing = [...new Set(drawn(svg).map(word => same(word).replace(/^[^\p{L}\p{N}<]+|[^\p{L}\p{N}>]+$/gu, '')).filter(word => word && !words.includes(word)))];
  if (/\bundefined\b|\[object/.test(text) && !/undefined/i.test(source)) missing.push('(a sentence with a hole in it)');
  // Another type in a block is named and not told, so its words are not expected.
  if (missing.length && !/ is not told here/.test(text.replace(/\bwhich is/g, ' is'))) { lost++; console.log(`${relative(root, file)}: ${missing.join(' ')}`); }
}
console.log(read, `${Object.values(read).reduce((sum, n) => sum + n, 0)} examples read, ${lost} with something lost`);
process.exitCode = lost ? 1 : 0;
