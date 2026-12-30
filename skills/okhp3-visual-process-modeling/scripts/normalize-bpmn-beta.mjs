/**
 * normalize-bpmn-beta.mjs
 * Consistent layout for a process-map file: two spaces per block, no trailing
 * spaces, single blank lines, one final newline. It changes whitespace only, so
 * no id, label, flow or comment can be lost. A file with errors is left as it is.
 * No external dependencies. Run with: node scripts/normalize-bpmn-beta.mjs <in.mmd> [out.mmd]
 */
import { readBpmnBeta } from './bpmn-beta-reader.mjs';
import { validateBpmnBeta } from './validate-bpmn-beta.mjs';

/**
 * @param {string} bpmnBetaCode
 * @returns {{ normalized: string, changes: string[] }}
 */
export function normalizeBpmnBeta(bpmnBetaCode) {
  const { valid, errors } = validateBpmnBeta(bpmnBetaCode);
  if (!valid) {
    return {
      normalized: bpmnBetaCode,
      changes: [`Not normalized: fix ${errors.length} error(s) first (see validate-bpmn-beta.mjs or repair-bpmn-beta.mjs).`],
    };
  }
  const eol = /\r\n?|\n/.exec(bpmnBetaCode)?.[0] ?? '\n';
  const out = [];
  let depth = 0;
  let verbatimUntil = null; // front matter, a multi-line directive or accDescr { }
  let headerSeen = false;
  for (const raw of bpmnBetaCode.split(/\r\n?|\n/)) {
    const line = raw.trim();
    if (verbatimUntil) {
      out.push(raw.trimEnd());
      if (verbatimUntil.test(line)) verbatimUntil = null;
      continue;
    }
    if (!line) {
      if (out.length && out.at(-1) !== '') out.push('');
      continue;
    }
    if (!headerSeen && line === '---') verbatimUntil = /^---$/;
    else if (line.startsWith('%%{') && !line.includes('}%%')) verbatimUntil = /\}%%/;
    else if (/^accDescr\s*\{[^}]*$/.test(line)) verbatimUntil = /\}/;
    if (/^(?:process-map|bpmn-beta)(?![\w-])/.test(line)) headerSeen = true;
    const code = line.replace(/(["'\u201c]).*?["'\u201d]/g, '""').replace(/\s*%%.*$/, '');
    if (code === '}') depth = Math.max(0, depth - 1);
    out.push('  '.repeat(depth) + line);
    if (code === '{' || /^(pool|lane|group|subprocess)\b.*\{$/.test(code)) depth++;
  }
  while (out.at(-1) === '') out.pop();
  const normalized = out.join(eol) + eol;
  return { normalized, changes: normalized === bpmnBetaCode ? [] : ['Normalized indentation and blank lines.'] };
}

// ─── CLI runner ───────────────────────────────────────────────────────────────

if (process.argv[1]?.endsWith('normalize-bpmn-beta.mjs')) {
  import('node:fs').then(({ readFileSync, writeFileSync }) => {
    const [file, outFile] = process.argv.slice(2);
    if (!file) {
      console.log('Usage: node scripts/normalize-bpmn-beta.mjs <input.mmd> [output.mmd]');
      process.exit(0);
    }
    try {
      const code = readFileSync(file, 'utf8');
      if (!readBpmnBeta(code).nodes.length) throw new Error(`${file} has no process-map elements to normalize`);
      const { normalized, changes } = normalizeBpmnBeta(code);
      console.log(changes.length ? changes.join('\n') : 'No changes needed. Diagram is already normalized.');
      if (outFile) {
        writeFileSync(outFile, normalized, 'utf8');
        console.log(`Output written to: ${outFile}`);
      } else {
        console.log('\n--- Normalized output ---');
        console.log(normalized);
      }
      process.exit(0);
    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });
}
