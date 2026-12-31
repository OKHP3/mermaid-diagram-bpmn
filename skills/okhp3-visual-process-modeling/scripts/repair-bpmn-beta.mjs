/**
 * repair-bpmn-beta.mjs
 * Fixes the errors that have one safe answer. It edits single lines, never
 * removes one, and never invents a step, an event or an id.
 *
 *   R1  Missing process-map header
 *   R2  Unquoted element label
 *   R3  "# pns:" trace line, which is not a comment (use "%% pns:")
 *   R4  "-.->" and "..." (write "~~>" and "---")
 *   R5  "event:message" and "event:timer" (write "intermediate:...")
 *
 * Everything else is reported for a person to decide.
 * Usage: node scripts/repair-bpmn-beta.mjs <file.mmd> [--write]
 */

import { readBpmnBeta } from './bpmn-beta-reader.mjs';
import { validateBpmnBeta } from './validate-bpmn-beta.mjs';

const UNQUOTED = /^(\s*(start|end|intermediate|throw|boundary|task|subprocess|call|xor|and|or|event-gateway|complex|note|data|store|pool|lane|group)(?::[\w-]+)?\s+([\p{L}\p{N}_-]+)\s+)([^"'[\](){}\n]+?)(\s+on\s+[\p{L}\p{N}_-]+(?:\s+non-interrupting)?)?(\s*\{)?(\s*%%.*)?$/u;
/** `start message s1` is a spelling problem, not a missing pair of quotes. */
const TRIGGER_WORDS = /^(none|message|timer|conditional|signal|error|escalation|link|terminate|cancel|compensation|multiple|parallel-multiple)$/;

/**
 * @param {string} source
 * @returns {{ valid: boolean, errors: object[], warnings: object[], repaired: string, repairs_applied: string[] }}
 */
export function repairBpmnBeta(source) {
  const repairs = [];
  const eol = source.match(/\r\n?|\n/)?.[0] ?? '\n';
  const lines = source.split(/\r\n?|\n/);
  const edit = (i, next, rule, what) => {
    if (next === lines[i]) return;
    lines[i] = next;
    repairs.push(`${rule}: line ${i + 1}: ${what}`);
  };

  // Front matter, directives and accDescr { } hold the author's own text. The reader
  // reports nothing inside them, so only a line it reports is ever changed.
  const reported = new Set(readBpmnBeta(lines.join('\n')).issues.map((issue) => issue.line - 1));
  lines.forEach((line, i) => {
    if (!reported.has(i)) return;
    edit(i, line.replace(/^(\s*)#\s*(pns:\S+)\s*$/, '$1%% $2'), 'R3', 'wrote the trace line as a %% comment');
    edit(i, lines[i].replace(/^(\s*)event:(message|timer)\b/, '$1intermediate:$2'), 'R5', 'wrote event:... as intermediate:...');
    // Only between two ids at the start of a line, so label text is never touched.
    edit(i, lines[i].replace(/^(\s*[\p{L}\p{N}_-]+\s*)-\.+->/u, '$1~~>').replace(/^(\s*[\p{L}\p{N}_-]+\s*)\.\.\.+/u, '$1---'), 'R4', 'wrote the flow operator the canonical way');
  });

  for (const issue of readBpmnBeta(lines.join('\n')).issues) {
    if (issue.code !== 'UNEXPECTED_TEXT') continue;
    const i = issue.line - 1;
    const found = lines[i].match(UNQUOTED);
    if (!found || TRIGGER_WORDS.test(found[3])) continue;
    const [, head, , , label, on = '', brace = '', comment = ''] = found;
    edit(i, `${head}"${label.trim()}"${on}${brace}${comment}`, 'R2', `quoted the label "${label.trim()}"`);
  }

  if (readBpmnBeta(lines.join('\n')).issues.some((i) => i.code === 'MISSING_HEADER')) {
    // Only front matter and %%{ } directives may stand above the header.
    const before = lines.join('\n').match(/^(?:\s*\n)*(?:---\n[\s\S]*?\n---\n)?(?:\s*%%\{[\s\S]*?\}%%[ \t]*\n)*/)[0];
    lines.splice(before.split('\n').length - 1, 0, 'process-map');
    repairs.push('R1: added the missing process-map header');
  }

  const repaired = lines.join(eol);
  const { valid, errors, warnings } = validateBpmnBeta(repaired);
  return { valid, errors, warnings, repaired, repairs_applied: repairs };
}

// ─── CLI runner ───────────────────────────────────────────────────────────────

if (process.argv[1]?.endsWith('repair-bpmn-beta.mjs')) {
  import('node:fs').then((fs) => {
    const file = process.argv[2];
    if (!file) {
      console.log('Usage: node scripts/repair-bpmn-beta.mjs <file.mmd> [--write]');
      process.exit(0);
    }
    try {
      const result = repairBpmnBeta(fs.readFileSync(file, 'utf8'));
      if (!readBpmnBeta(result.repaired).nodes.length) throw new Error(`${file} has no process-map elements to repair`);
      console.log(`Repairs applied: ${result.repairs_applied.length}`);
      result.repairs_applied.forEach((r) => console.log(`  ${r}`));
      if (result.valid) {
        console.log('Post-repair check: PASS');
      } else {
        console.log(`Post-repair check: FAIL (${result.errors.length} error(s) need a person)`);
        result.errors.forEach((e, i) => console.log(`  [${i + 1}] [${e.ruleId}] ${e.message}`));
      }
      if (process.argv.includes('--write')) {
        fs.writeFileSync(file, result.repaired, 'utf8');
        console.log(`Wrote repaired diagram to: ${file}`);
      } else {
        console.log('\n--- Repaired diagram ---');
        console.log(result.repaired);
      }
      process.exit(result.valid ? 0 : 1);
    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });
}
