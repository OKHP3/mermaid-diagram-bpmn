/**
 * bpmn-check: reads bpmn-beta diagrams from files and folders and reports what is wrong, without drawing them.
 *
 * It says what the playground says, so a pull request can be stopped by the same advice that an author sees there,
 * the check that the levels of a process agree included.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { diagnose } from '../../../app/src/lib/bpmn-diagnose';
import { STYLE_ADVICE } from '../../../app/src/lib/bpmn-validate';
import { findDiagrams } from '../../../app/src/lib/exchange/markdown';

const HELP = `Usage: bpmn-check <file or folder>... [--errors-only]

Checks every bpmn-beta diagram in .mmd, .mermaid and Markdown files. Folders are searched with everything in them,
except node_modules and names that start with a dot.

  --errors-only   warnings are shown, but only errors make the command fail

Exit code: 0 nothing to fix, 1 something to fix, 2 the command could not run as asked.`;

const MARKDOWN = new Set(['.md', '.markdown']);
const DIAGRAM = new Set(['.mmd', '.mermaid']);

function filesIn(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true })
    .filter(({ name }) => name !== 'node_modules' && !name.startsWith('.'))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const inside = join(path, entry.name);
      if (entry.isDirectory()) return filesIn(inside);
      const kind = extname(entry.name).toLowerCase();
      return entry.isFile() && (MARKDOWN.has(kind) || DIAGRAM.has(kind)) ? [inside] : [];
    });
}

/** The diagrams in a file, each with the line of the file that it starts on. */
function diagramsIn(path: string): { code: string; line: number }[] {
  const text = readFileSync(path, 'utf8');
  if (MARKDOWN.has(extname(path).toLowerCase())) return findDiagrams(text);
  return /^[ \t]*bpmn-beta\b/m.test(text) ? [{ code: text, line: 1 }] : [];
}

function main(argv: string[]): number {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP);
    return 0;
  }
  const unknown = argv.find((word) => word.startsWith('-') && word !== '--errors-only');
  const paths = argv.filter((word) => !word.startsWith('-'));
  if (unknown || !paths.length) {
    console.error(unknown ? `There is no option ${unknown}.\n\n${HELP}` : HELP);
    return 2;
  }
  const count = { diagrams: 0, error: 0, warning: 0, note: 0 };
  for (const file of new Set(paths.flatMap(filesIn))) {
    for (const { code, line } of diagramsIn(file)) {
      count.diagrams++;
      const { errors, warnings } = diagnose(code);
      const tell = (kind: 'error' | 'warning' | 'note', problem: (typeof errors)[number]) => {
        count[kind]++;
        console.log(`${file}:${line + (problem.line ?? 1) - 1}: ${kind} ${problem.code}: ${problem.message}`);
      };
      for (const problem of errors) tell('error', problem);
      // Advice on style is correct BPMN either way, so it never fails the command.
      for (const problem of warnings) tell((STYLE_ADVICE as ReadonlySet<string>).has(problem.code) ? 'note' : 'warning', problem);
    }
  }
  if (!count.diagrams) {
    // A typo in a path must not look like a clean result.
    console.error('No bpmn-beta diagram found there.');
    return 2;
  }
  const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  console.log(`${some(count.diagrams, 'diagram')}: ${some(count.error, 'error')}, ${some(count.warning, 'warning')}, ${some(count.note, 'note')} on style.`);
  return count.error || (count.warning && !argv.includes('--errors-only')) ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof Error && 'code' in error)) throw error;
  console.error(error.message);
  process.exitCode = 2;
}
