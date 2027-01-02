/**
 * repair-bpmn-beta.mjs
 * Fixes the errors that have one safe answer. It edits single lines, never
 * removes one, and never invents a step, an event or an id.
 *
 *   R1  Missing process-map header
 *   R2  Unquoted element label, when the word before it is clearly the id
 *   R3  "# pns:" trace line, which is not a comment (use "%% pns:")
 *   R4  "-.->" and "..." (write "~~>" and "---")
 *   R5  "event:message" and "event:timer" (write "intermediate:...")
 *
 * Everything else is reported for a person to decide.
 * Usage: node scripts/repair-bpmn-beta.mjs <file.mmd> [--write]
 */

import { readBpmnBeta } from './bpmn-beta-reader.mjs';
import { validateBpmnBeta } from './validate-bpmn-beta.mjs';

const UNQUOTED = /^(\s*(start|end|intermediate|throw|boundary|task|subprocess|call|xor|and|or|event-gateway|complex|note|data|store|pool|lane|group)(?::[\w-]+)?\s+([\p{L}\p{N}_-]+)\s+)([^"'[\](){}\n]+?)(\s*\{)?(\s*%%.*)?$/u;
const HOST = /^(.+?)(\s+on\s+([\p{L}\p{N}_-]+)(?:\s+non-interrupting)?)$/u;
/** The usual shapes of an id, such as t1, gw-12, step_1 or T1 for a task. */
const isPlainId = (id, keyword) => /^[a-z]{1,4}-?\d+$/.test(id) || /^\w*[a-z\d]_[a-z\d]\w*$/i.test(id)
  || new RegExp(`^${/^(xor|and|or|event-gateway|complex)$/.test(keyword) ? 'G' : keyword[0].toUpperCase()}\\d+$`).test(id);
/** A marker or a type first, as in `task t1 user Review`, or more than one statement on the line. */
const TWO_READINGS = [
  [/^(task|subprocess|call)$/, /^(loop|parallel|sequential|compensation)\s/],
  [/^(task|call)$/, /^(user|service|script|send|receive|manual|rule)\s+\p{Lu}/u],
  [/^(start|end|intermediate|throw|boundary)$/, /^(message|timer|error|escalation|signal|conditional|link|compensation|cancel|terminate|multiple|parallel-multiple)$/],
  [/./, /[-=~.]+>|-{3}|;\s*(start|end|intermediate|throw|boundary|task|subprocess|call|xor|and|or|note|data|store|pool|lane|group)\s/],
];
/** In `task t1 Check parallel` the last word can be a marker or part of the name. */
const MARKER_LAST = /(^|\s)(loop|parallel|sequential|compensation)$/;

/** The ids that flows, boundary events, links and views use, so `task Review the order` is not read as an id and a name. */
function usedIds({ flows, nodes, links, views }) {
  return new Set([...flows.flatMap((f) => [f.source, f.target]), ...nodes.map((n) => n.attachedTo), ...links.map((l) => l.id), ...views.map((v) => v.id)]);
}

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
  const reportedLines = () => {
    const reported = new Map();
    for (const issue of readBpmnBeta(lines.join('\n')).issues) reported.set(issue.line - 1, [...(reported.get(issue.line - 1) ?? []), issue.code]);
    return [...reported].sort(([a], [b]) => a - b);
  };
  for (const [i] of reportedLines()) {
    edit(i, lines[i].replace(/^(\s*)#\s*(pns:\S+)\s*$/, '$1%% $2'), 'R3', 'wrote the trace line as a %% comment');
    edit(i, lines[i].replace(/^(\s*)event:(message|timer)\b/, '$1intermediate:$2'), 'R5', 'wrote event:... as intermediate:...');
  }
  // Read again, since a flow is also reported when only its element was spelled wrong.
  for (const [i, codes] of reportedLines()) {
    if (!codes.includes('OTHER_SPELLING')) continue;
    // Only between two ids at the start of a line, so label text is never touched. "...>" is a data link.
    edit(i, lines[i].replace(/^(\s*[\p{L}\p{N}_-]+\s*)-\.+->/u, '$1~~>').replace(/^(\s*[\p{L}\p{N}_-]+\s*)\.\.\.+(?![.>])/u, '$1---'), 'R4', 'wrote the flow operator the canonical way');
  }

  const model = readBpmnBeta(lines.join('\n'));
  const used = usedIds(model);
  const declaredOn = new Map(model.nodes.map((n) => [n.id, n.line]));
  for (const [i, codes] of reportedLines()) {
    const found = codes.includes('UNEXPECTED_TEXT') && lines[i].match(UNQUOTED);
    if (!found) continue;
    const [, head, keyword, id, words, brace = '', comment = ''] = found;
    // A flow names steps and pools, so an id that another line declares says nothing about this one.
    const named = used.has(id) && keyword !== 'lane' && (declaredOn.get(id) ?? i + 1) === i + 1;
    if (!named && !isPlainId(id, keyword)) continue;
    const [, label, on, host] = (keyword === 'boundary' && words.match(HOST)) || [undefined, words, ''];
    if (host && !declaredOn.has(host)) continue;
    if (keyword === 'boundary' && declaredOn.has(words.match(/^on\s+(\S+)/)?.[1])) continue;
    if (TWO_READINGS.some(([kinds, start]) => kinds.test(keyword) && start.test(label.trim()))) continue;
    if (/^(task|subprocess|call)$/.test(keyword) && MARKER_LAST.test(label)) continue;
    edit(i, `${head}"${label.trim()}"${on}${brace}${comment}`, 'R2', `quoted the label "${label.trim()}"`);
  }

  if (readBpmnBeta(lines.join('\n')).issues.some((i) => i.code === 'MISSING_HEADER')) {
    // Only front matter and %%{ } directives may stand above the header.
    const before = lines.join('\n').match(/^\uFEFF?(?:\s*\n)*(?:---[ \t]*\n[\s\S]*?\n---[ \t]*\n)?(?:\s*%%\{[\s\S]*?\}%%[ \t]*\n)*/)[0];
    lines.splice(before.split('\n').length - 1, 0, 'process-map');
    if (before === '\uFEFF') lines.splice(0, 2, '\uFEFFprocess-map', lines[1].slice(1));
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
