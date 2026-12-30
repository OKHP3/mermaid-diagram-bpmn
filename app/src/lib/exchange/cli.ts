/**
 * bpmn-exchange.mjs
 *
 *   node bpmn-exchange.mjs <model.bpmn> [out.mmd|out.md]     BPMN 2.0 XML to process-map text
 *   node bpmn-exchange.mjs <diagram.mmd|notes.md> [out.bpmn] process-map text to BPMN 2.0 XML
 *
 * One file, no dependency, no network. It reads and writes only the paths it is given.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { BpmnTextError, exportBpmn } from './export';
import { BpmnFileError, importBpmn } from './import';
import type { IdStyle } from './import';
import { findDiagrams } from './markdown';
import { XmlError, decodeXml } from './xml';

const HELP = `Usage: node bpmn-exchange.mjs <input> [output] [options]

  model.bpmn            read a BPMN 2.0 XML file and write process-map text (.mmd, or .md with a fenced block)
  diagram.mmd, notes.md read process-map text and write a BPMN 2.0 XML file

  --report <file.json>  write what was carried over, changed and left out
  --ids auto|short|keep ids in the text: keep the readable ones (auto), number all, or keep all
  --ids-from <file.json> on the way back, use the ids of the original file from an import report
  --diagram <n>         which diagram of a Markdown file to export
  --force               replace an existing output file
Without an output path the result goes to the screen. The report goes to stderr either way.`;

const MAX_BYTES = 50 * 1024 * 1024;

/** The ids of the original file, from the report of an import. */
function readIds(path: string): Record<string, string> {
  try {
    const { ids } = JSON.parse(readFileSync(path, 'utf8')) as { ids?: Record<string, string> };
    if (ids && typeof ids === 'object') return ids;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  throw new BpmnFileError(`${path} is not a report that this script wrote when it opened a file.`);
}

function main(argv: string[]): number {
  const paths: string[] = [];
  const options: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (word === '--help' || word === '-h') {
      console.log(HELP);
      return 0;
    }
    if (word === '--force') options.force = 'yes';
    else if (/^--(report|ids|ids-from|diagram)$/.test(word)) {
      if (argv[i + 1] === undefined) {
        console.error(`${word} needs a value.`);
        return 2;
      }
      options[word.slice(2)] = argv[++i];
    } else if (word.startsWith('--')) {
      console.error(`There is no option ${word}.\n\n${HELP}`);
      return 2;
    } else paths.push(word);
  }
  const [input, output] = paths;
  if (!input || paths.length > 2) {
    console.error(HELP);
    return 2;
  }
  const named = [input, output, options.report].filter(path => path !== undefined).map(path => resolve(path));
  if (new Set(named).size < named.length) {
    console.error('The input, the output and the report need three different names.');
    return 2;
  }
  for (const path of [output, options.report]) {
    if (path && !options.force && existsSync(path)) {
      console.error(`${path} exists. Choose another name, or add --force to replace it.`);
      return 2;
    }
  }
  const bytes = readFileSync(input);
  if (bytes.length > MAX_BYTES) {
    console.error('This file is larger than 50 MB.');
    return 1;
  }
  const save = (text: string) => {
    if (output) writeFileSync(output, text);
    else process.stdout.write(text);
  };
  const report = (value: unknown) => {
    if (options.report) writeFileSync(options.report, `${JSON.stringify(value, null, 2)}\n`);
  };

  const looksLikeXml =
    /^(\ufeff|\u00ef\u00bb\u00bf)?\s*</.test(bytes.subarray(0, 200).toString('latin1')) ||
    bytes[0] === 0xff ||
    bytes[0] === 0xfe ||
    (bytes[0] === 0x50 && bytes[1] === 0x4b);
  if (/\.(bpmn2?|xml)$/i.test(input) || (looksLikeXml && !/\.(md|markdown|mmd|mermaid)$/i.test(input))) {
    const ids = (options.ids ?? 'auto') as IdStyle;
    if (!['auto', 'short', 'keep'].includes(ids)) {
      console.error('--ids is auto, short or keep.');
      return 2;
    }
    const result = importBpmn(decodeXml(bytes), { ids });
    const wrong = result.report.diagnostics.filter(({ severity }) => severity === 'error');
    save(output && /^\.(md|markdown)$/i.test(extname(output)) ? `\`\`\`mermaid\n${result.text}\`\`\`\n` : result.text);
    report(result.report);
    const say = (effect: string) =>
      result.report.losses
        .filter(loss => loss.effect === effect)
        .map(({ count, message }) => `  ${count > 1 || !/^the /.test(message) ? `${count} × ` : ''}${message}`);
    const [changed, left] = [say('changed'), say('left-out')];
    console.error(
      [
        `${basename(input)}: ${Object.entries(result.report.carried)
          .map(([what, count]) => `${count} ${what}`)
          .join(', ')}`,
        ...(changed.length ? ['Changed:', ...changed] : []),
        ...(left.length ? ['Left out:', ...left] : []),
        ...wrong.map(({ message }) => `The plugin cannot draw this text: ${message}`),
      ].join('\n'),
    );
    return wrong.length ? 1 : 0;
  }

  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  let code = text;
  if (/\.(md|markdown)$/i.test(input) || findDiagrams(text).length) {
    const found = findDiagrams(text);
    if (!found.length) {
      console.error('This file has no mermaid block that starts with process-map.');
      return 1;
    }
    const wanted = options.diagram === undefined ? undefined : Number(options.diagram);
    if (wanted === undefined && found.length > 1) {
      console.error(
        `This file has ${found.length} process-map diagrams, on lines ${found.map(({ line }) => line).join(', ')}. Say which with --diagram 1 to ${found.length}.`,
      );
      return 2;
    }
    const chosen = found[(wanted ?? 1) - 1];
    if (!chosen) {
      console.error(`There is no diagram ${options.diagram}. The file has ${found.length}.`);
      return 2;
    }
    code = chosen.code;
  }
  const ids = options['ids-from'] ? readIds(options['ids-from']) : undefined;
  const result = exportBpmn(code, { ids });
  save(result.xml);
  report(result.report);
  console.error(
    [
      `${basename(input)}: ${Object.entries(result.report.written)
        .map(([what, count]) => `${count} ${what}`)
        .join(', ')}`,
      ...result.report.notes.map(({ message, ids: at }) => `  ${message} (${at.join(', ')})`),
      ...result.report.warnings.map(({ line, message }) => `  Line ${line}: ${message}`),
    ].join('\n'),
  );
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  const known = error instanceof XmlError || error instanceof BpmnFileError || error instanceof BpmnTextError;
  const file = error instanceof Error && 'code' in error;
  if (!known && !file) throw error;
  console.error((error as Error).message);
  process.exitCode = 1;
}
