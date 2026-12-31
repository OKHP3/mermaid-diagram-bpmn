#!/usr/bin/env node
/**
 * build-bpmn-exchange.mjs
 *
 * Bundles `app/src/lib/exchange/cli.ts`, with the parser and the layout of the plugin that it uses, into the one
 * file that the visual process modeling skill carries. The skill has no other way to reach that code.
 *
 *   node app/scripts/build-bpmn-exchange.mjs           write the file
 *   node app/scripts/build-bpmn-exchange.mjs --check   fail when a source or the file itself changed since
 *
 * The check compares hashes and needs no bundler, so a new version of Vite does not make the file stale.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ENTRY = resolve(ROOT, 'app/src/lib/exchange/cli.ts');
const OUT = resolve(
  process.env.BPMN_EXCHANGE_OVERRIDE ??
    resolve(ROOT, 'skills/okhp3-visual-process-modeling/scripts/bpmn-exchange.mjs'),
);
const REBUILD = 'pnpm run regen:generated';

const read = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const sha256 = text => createHash('sha256').update(text).digest('hex');

/** The entry and every file it reaches through a relative import. */
function sourcesOf(entry) {
  const found = new Set();
  const visit = path => {
    if (found.has(path)) return;
    found.add(path);
    for (const [, target] of read(path).matchAll(/\bfrom\s+'(\.[^']+)'/g)) {
      const base = target.replace(/\.js$/, '');
      const next = [`${base}.ts`, `${base}.tsx`, target].map(name => resolve(dirname(path), name)).find(existsSync);
      if (!next) throw new Error(`${relative(ROOT, path)} imports ${target}, which was not found.`);
      visit(next);
    }
  };
  visit(entry);
  return [...found].sort();
}

/**
 * The same code with `a ${b}` written as "a ".concat(b), which reads a value the same way. The security scan of Skillz
 * reads a backtick as the start of a shell command, so it gave up on this file halfway.
 */
function withoutBackticks(code, ast) {
  const string = text => JSON.stringify(text).replaceAll('`', '\\x60');
  /** The outermost templates and strings with a backtick, in the order of the code. */
  const found = root => {
    const nodes = [];
    const walk = node => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      if (node.type === 'TaggedTemplateExpression') throw new Error('A tagged template cannot be written without backticks.');
      if (node.type === 'TemplateLiteral' || (node.type === 'Literal' && node.raw?.includes('`'))) return nodes.push(node);
      Object.values(node).forEach(walk);
    };
    walk(root);
    return nodes.sort((a, b) => a.start - b.start);
  };
  const write = (root, start, end) => {
    let text = '';
    let at = start;
    for (const node of found(root)) {
      text += code.slice(at, node.start) + rewritten(node);
      at = node.end;
    }
    return text + code.slice(at, end);
  };
  const rewritten = node => {
    if (node.type === 'Literal') return node.raw.replaceAll('`', '\\x60');
    const [first, ...rest] = node.quasis.map(part => part.value.cooked);
    if (!rest.length) return string(first);
    const parts = node.expressions.flatMap((value, i) => [
      write(value, value.start, value.end),
      ...(rest[i] ? [string(rest[i])] : []),
    ]);
    return `${string(first)}.concat(${parts.join(', ')})`;
  };
  // What is left stands in comments.
  return write(ast.body, 0, code.length).replaceAll('`', "'");
}

const sources = sourcesOf(ENTRY);
const sourceHash = sha256(
  sources.map(path => `${relative(ROOT, path).replaceAll('\\', '/')}\n${read(path)}`).join('\0'),
);

if (process.argv.includes('--check')) {
  const where = relative(ROOT, OUT);
  const [, wroteSources, wroteBody, body] =
    (existsSync(OUT) && /^ \* sources: (\w+)\n \* code: {4}(\w+)\n \*\/\n([\s\S]*)$/m.exec(read(OUT))) || [];
  const problem =
    body === undefined
      ? 'is missing or has no generated header'
      : wroteBody !== sha256(body)
        ? 'was edited by hand'
        : wroteSources !== sourceHash
          ? 'is older than its sources'
          : undefined;
  if (problem) {
    console.error(`[bpmn-exchange] ${where} ${problem}. Run "${REBUILD}".`);
    process.exit(1);
  }
  console.log(`[bpmn-exchange] ${where} is up to date (${sources.length} source files).`);
} else {
  const { build, parseAst } = await import('vite');
  const [{ output }] = await build({
    configFile: false,
    root: ROOT,
    logLevel: 'warn',
    build: {
      write: false,
      minify: false,
      target: 'node20',
      lib: { entry: ENTRY, formats: ['es'], fileName: () => 'bpmn-exchange.mjs' },
      rollupOptions: { external: /^node:/ },
    },
  });
  if (output.length !== 1) throw new Error(`Expected one file, got ${output.length}.`);
  const code = withoutBackticks(output[0].code, parseAst(output[0].code)).replace(/[ \t]+$/gm, '');
  const header = `#!/usr/bin/env node
/**
 * bpmn-exchange.mjs
 *
 *   node bpmn-exchange.mjs <model.bpmn> [out.mmd|out.md]      BPMN 2.0 XML to process-map text
 *   node bpmn-exchange.mjs <diagram.mmd|notes.md> [out.bpmn]  process-map text to BPMN 2.0 XML
 *
 * One file, no dependency and no network. It reads and writes only the paths it is given.
 *
 * Generated from app/src/lib/exchange in https://github.com/OKHP3/mermaid-diagram-bpmn. Do not edit this copy.
 * sources: ${sourceHash}
 * code:    ${sha256(code)}
 */
`;
  writeFileSync(OUT, header + code);
  console.log(`[bpmn-exchange] wrote ${relative(ROOT, OUT)} from ${sources.length} source files.`);
}
