/**
 * Reads every example in a copy of Mermaid's own repository and checks that nothing in them is lost:
 *
 *     node lib/mermaid-steps/test/examples.mjs path/to/mermaid/e2e/diagrams
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { plain, readAsSteps, stepsText, writers } from '../src/index.ts';

const root = process.argv[2];
if (!root) throw new Error('Name the folder e2e/diagrams of a copy of Mermaid.');
const { createMermaid } = await import(pathToFileURL(createRequire(new URL('../../../app/package.json', import.meta.url)).resolve('mermaid')).href);
const flat = steps => steps.flatMap(step => [step, ...flat(step.steps)]);
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(file => file.isFile() && file.name.endsWith('.mmd')).map(file => join(file.parentPath, file.name));
const read = {};
let lost = 0;
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const mermaid = createMermaid();
  let prepared;
  try { prepared = await mermaid.prepare(source); } catch { continue; }
  if (!writers.has(prepared.diagramType)) continue;
  read[prepared.diagramType] = (read[prepared.diagramType] ?? 0) + 1;
  const { model } = prepared.parse;
  const written = await readAsSteps(mermaid, source);
  const text = stepsText(written).toLowerCase();
  const ids = new Set(flat(written.steps).map(step => step.id));
  const closed = JSON.stringify(model).includes('"collapsed"') || model.states?.some(state => state.folded);
  const messages = statements => statements.flatMap(one => (one.kind === 'message' || one.kind === 'note' ? [one.text] : one.sections ? one.sections.flatMap(section => [section.label, ...messages(section.statements)]) : one.statements ? messages(one.statements) : []));
  const nameless = ['start', 'end', 'stop', 'sm-circ', 'fr-circ', 'small-circle', 'framed-circle'];
  const wanted = [
    ...[...model.vertices ?? [], ...model.states ?? []].filter(box => !closed && !nameless.includes(box.type ?? box.kind) && !model.subgraphs?.some(group => group.id === box.id)).filter(box => !ids.has(box.id)).map(box => `box ${box.id}`),
    ...[...(model.edges ?? []).filter(edge => edge.stroke !== 'invisible').map(edge => plain(edge.text, edge.labelType === 'markdown')), ...(model.transitions ?? []).map(edge => plain(edge.label)), ...(closed ? [] : (model.subgraphs ?? []).map(group => plain(group.title, group.labelType === 'markdown'))), ...messages(model.statements ?? []).map(words => plain(words))]
      .filter(words => !closed && !text.includes(words.toLowerCase().replace(/[:.]$/, ''))).map(words => `words "${words}"`),
    ...(/\bundefined\b|\[object/.test(text) && !/undefined/i.test(source) ? ['a sentence with a hole in it'] : []),
  ];
  if (wanted.length) { lost++; console.log(`${relative(root, file)}: ${wanted.join(', ')}`); }
}
console.log(read, `${Object.values(read).reduce((sum, n) => sum + n, 0)} examples read, ${lost} with something lost`);
process.exitCode = lost ? 1 : 0;
