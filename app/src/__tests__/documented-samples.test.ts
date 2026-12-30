/**
 * Every process-map sample that readers can copy must read cleanly: no parse
 * errors, no parse warnings and nothing for the validator to report.
 *
 * Covered: README.md, the package README, app/docs, app/standards, docs, the
 * user guide and every string in app/src/pages. A sample is any text that starts like a process-map diagram, or a
 * fence tagged process-map. Samples inside TypeScript, JavaScript and HTML fences
 * count too. A line holding only `...` marks text left out on purpose. A page
 * string built with `+` or `join` is not put together, so it is not checked.
 *
 * The picture at the top of README.md must be what the plugin draws from the
 * sample in it. After an intended change: `vitest run documented-samples -u`.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createMermaid } from 'mermaid';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';
import { detect } from '../lib/bpmn-detector';
import { parseSource } from '../lib/bpmn-parser';
import { bpmnPlugin } from '../lib/bpmn-plugin';
import { validate } from '../lib/bpmn-validate';

const ROOT = resolve(__dirname, '../../..');

const inDirectory = (directory: string, extension: string) =>
  readdirSync(join(ROOT, directory))
    .filter(name => name.endsWith(extension))
    .map(name => `${directory}/${name}`);

const FILES = [
  'README.md',
  'lib/bpmn-plugin/README.md',
  ...inDirectory('app/docs', '.md'),
  ...inDirectory('app/standards', '.md'),
  ...inDirectory('docs', '.md'),
  ...inDirectory('docs/guide', '.md'),
  ...inDirectory('docs/guide/examples', '.mmd'),
  ...inDirectory('app/src/pages', '.tsx'),
];

interface Sample { where: string; source: string }

/** Diagrams in an HTML snippet: `<pre class="mermaid">` blocks and script strings. */
function fromHtml(html: string, where: (line: number) => string): Sample[] {
  const found: Sample[] = [];
  for (const pre of html.matchAll(/<pre class="mermaid">([\s\S]*?)<\/pre>/g)) found.push({ where: where(0), source: pre[1] });
  for (const script of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) found.push(...fromScript(script[1], where));
  return found;
}

/**
 * String and template literals of a script that hold a diagram. A literal that
 * is itself a code snippet (as on the site's install page) is read in turn.
 */
function fromScript(code: string, where: (line: number) => string): Sample[] {
  const found: Sample[] = [];
  const take = (text: string, offset: number) => {
    const at = where(code.slice(0, offset).split('\n').length - 1);
    if (!text.includes('\n')) return;
    if (detect(text)) found.push({ where: at, source: text });
    else if (text.includes('process-map')) {
      found.push(...(text.includes('<script') ? fromHtml(text, () => at) : fromScript(text, () => at)));
    }
  };
  const visit = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    const node = value as { type?: string; start?: number; value?: unknown; quasis?: { value: { cooked: string } }[] };
    if (node.type === 'Literal' && typeof node.value === 'string') take(node.value, node.start ?? 0);
    // What a placeholder stands for does not matter to the lines around it.
    if (node.type === 'TemplateLiteral') take(node.quasis!.map(part => part.value.cooked).join('x'), node.start ?? 0);
    Object.values(value).forEach(visit);
  };
  visit(parseSync('sample.tsx', code).program);
  return found;
}

function fromMarkdown(name: string, markdown: string): Sample[] {
  // Fences inside a block quote can be copied too.
  const text = markdown.replace(/^> ?/gm, '');
  const found: Sample[] = [];
  const fence = /^([ \t]*)(`{3,}|~{3,})[ \t]*([\w-]*)[^\n]*\n([\s\S]*?)^[ \t]*\2[ \t]*$/gm;
  for (const match of text.matchAll(fence)) {
    const [, indent, , language, raw] = match;
    const body = indent ? raw.replace(new RegExp(`^${indent}`, 'gm'), '') : raw;
    const line = text.slice(0, match.index).split('\n').length + 1;
    const where = (offset: number) => `${name}:${line + offset}`;
    if (/^(ts|tsx|js|jsx|typescript|javascript)$/.test(language)) {
      found.push(...fromScript(body, where));
    } else if (language === 'html') {
      found.push(...fromHtml(body, where));
    } else if (language === 'process-map' || detect(body)) {
      found.push({ where: where(0), source: body });
    } else if (language === 'markdown' || language === 'md') {
      found.push(...fromMarkdown(name, body));
    }
  }
  return found;
}

function samplesOf(name: string): Sample[] {
  const text = readFileSync(join(ROOT, name), 'utf8').replace(/\r\n/g, '\n');
  if (name.endsWith('.mmd')) return [{ where: `${name}:1`, source: text }];
  return name.endsWith('.md') ? fromMarkdown(name, text) : fromScript(text, line => `${name}:${line + 1}`);
}

function problemsIn(source: string): string[] {
  const { db, issues } = parseSource(source.replace(/^[ \t]*\.\.\.[ \t]*$/gm, ''));
  return [
    ...issues.map(issue => `${issue.severity} ${issue.code} (sample line ${issue.line}): ${issue.message}`),
    ...validate(db).map(problem => `${problem.code}: ${problem.message}`),
  ];
}

const SAMPLES = FILES.flatMap(samplesOf);

/** Samples that are wrong on purpose, to show what a reader sees then. */
const INTENDED_ERRORS = [
  { file: 'app/src/pages/MermaidHostDemo.tsx', code: 'NESTED_POOL' },
  { file: 'docs/bpmn-engine-skill-defects-found-by-reading-eight-mermaid-repositories.md', code: 'DEFAULT_FLOW_TWICE' },
];

const intendedError = (sample: Sample) => INTENDED_ERRORS.find(
  ({ file, code }) => sample.where.startsWith(`${file}:`) && problemsIn(sample.source).some(problem => problem.includes(code)),
);

describe('documented process-map samples', () => {
  it.each(['README.md', 'lib/bpmn-plugin/README.md', 'app/docs/dsl-spec.md', 'app/src/pages/DslReference.tsx'])(
    'finds the samples in %s', name => {
      expect(SAMPLES.filter(sample => sample.where.startsWith(`${name}:`))).not.toHaveLength(0);
    },
  );

  it.each(SAMPLES.filter(sample => !intendedError(sample)))('$where reads without errors or warnings', ({ source }) => {
    expect(problemsIn(source)).toEqual([]);
  });

  it.each(INTENDED_ERRORS)('keeps the deliberate $code sample in $file', ({ file, code }) => {
    expect(SAMPLES.filter(sample => intendedError(sample)?.code === code && sample.where.startsWith(`${file}:`)))
      .toHaveLength(1);
  });

  it.each([['light', 'default'], ['dark', 'dark']] as const)('is what the picture in README.md shows (%s)', async (name, theme) => {
    const mermaid = createMermaid();
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme });
    await mermaid.registerPlugins([bpmnPlugin]);
    const { source } = SAMPLES.find(sample => sample.where.startsWith('README.md:') && sample.source.includes('Order fulfillment'))!;
    const { svg } = await mermaid.render('order-fulfillment', source);
    await expect(svg).toMatchFileSnapshot(join(ROOT, `docs/assets/order-fulfillment-${name}.svg`));
  });
});
