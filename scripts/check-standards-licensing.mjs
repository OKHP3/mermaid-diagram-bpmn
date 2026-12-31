#!/usr/bin/env node
/**
 * check-standards-licensing.mjs
 * Looks for signs that text from a paid, copyrighted standard was copied into this repository.
 *
 * It carries no text from any standard, so it cannot compare against one. It finds three patterns:
 *   quote        a quotation of 12 words or more, next to the name of a standard
 *   clause       a clause cited down to its letter, which usually means its sentences were restated
 *   pcf-name     an APQC PCF number written with the published name of the element
 * It cannot see a paraphrase, copied text that names no source, or a PCF number and its name on separate lines.
 * For quotations it skips front matter and code blocks, and in code and data it reads only curly quotes. A reviewer still reads for those.
 *
 * Usage: node scripts/check-standards-licensing.mjs
 * Exports: findLicensingRisks(path, text), checkStandardsLicensing(root, files)
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const STANDARD = /\bBABOK\b|\bBody of Knowledge\b|\bCBOK\b|\bAPQC\b|\bPCF\b|\bPMBOK\b|\bISO(?:\/IEC)?[ -]?9001\b|\b29148\b/;
/** Laws and other documents that are free to read, and cite their sections with the same sign. */
const FREE = /\bGDPR\b|\bHIPAA\b|\bSOX\b|\bC\.?F\.?R\b|\bU\.?S\.?C\b|\bNIST\b/;
/** 7.5.3b, 7.5.3.b, 7.5.3 (b), and 7.5.3 b where the letter ends the phrase. In "§7.5 a document" it is a word. */
const CLAUSE = /(?:§|\b[Cc]lauses?|\b9001(?::\d{4})?,?) ?\d+(?:\.\d+)+(?:[a-z](?![\w-])|\.[a-z](?![\w-])| ?\([a-z]\)| [a-z]\)| [a-z](?=\s*(?:[),;:|\]]|\.(?:\s|$)|$)))/;
const PCF = /\bAPQC\b|\bPCF\b|\bapqc_/i;
const MIN_QUOTE_WORDS = 12;
/** Nobody writes a line this long. It is packed data, and the patterns are slow on it. */
const MAX_LINE = 20_000;
const EXTENSIONS = new Set(['.md', '.mdx', '.txt', '.yaml', '.yml', '.json', '.mjs', '.js', '.ts', '.tsx', '.html', '.mmd']);
/** History keeps its wording, and generated copies repeat a source that is checked. */
const SKIP = [
  /^docs\/archive\//, /^app\/public\/(skills|context)\//, /(^|\/)pnpm-lock\.yaml$/,
  /^scripts\/check-standards-licensing(\.test)?\.mjs$/,
];

const words = (text) => text.split(/\s+/).filter((word) => /[A-Za-z]/.test(word)).length;

/** Blank out what is not prose, and keep the line numbers. */
function proseOf(text) {
  const blank = (match) => match.replace(/[^\n]/g, '');
  return text
    .replace(/^---\n[\s\S]*?\n---(?=\n|$)/, blank)
    .replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1[^\n]*$/gm, blank)
    .replace(/`[^`\n]*`/g, '');
}

/** @returns {{ rule: string, line: number, excerpt: string }[]} */
export function findLicensingRisks(path, source) {
  const text = source.replace(/\r\n/g, '\n');
  const found = [];
  const add = (rule, line, excerpt) => found.push({ rule, line, excerpt: excerpt.trim().replace(/\s+/g, ' ').slice(0, 100) });

  text.split('\n').forEach((line, index) => {
    if (line.length > MAX_LINE) return;
    if (CLAUSE.test(line) && (STANDARD.test(line) || (/§/.test(line) && !FREE.test(line)))) add('clause', index + 1, line);
    if (PCF.test(line)) {
      // "PCF 7.4 Cross Industry" is the name of an edition, and a section of another standard is not an element.
      const named = line.replace(/[*`]/g, '').match(/(?<![\w.§v])(?<!\b(?:BABOK|CBOK|PMBOK|ISO)\b[^|]{0,60})(?<!\b(?:[Vv]ersion|[Pp]lugin|[Ss]ection|[Ss]kill|[Ss]tep|[Tt]able|[Ff]igure|[Rr]elease|Node) )(?!0\.)(?:\d{1,2}(?:\.\d{1,2}){1,4}|\d{5})(?:\s*[-:|\u2013\u2014]\s*|\s+\(?|\)\s*)(?!Cross.Industry|(?:Add|Fix|Chang|Releas|Remov|Updat)(?:s|es|ed)\b)[A-Z][a-z]+(?:,? (?:and|[A-Za-z]+)){1,8}/);
      if (named) add('pcf-name', index + 1, named[0]);
    }
    if (/\bapqc_name\b/.test(line)) {
      const name = line.match(/apqc_name\W{1,5}.{0,80}?["'“]([A-Z][A-Za-z ,]+)["'”]/);
      if (name) add('pcf-name', index + 1, name[1]);
    }
  });

  // In code and data, straight quotes only mark a string, so only Markdown and text are read for them.
  const isProse = ['.md', '.mdx', '.txt'].includes(extname(path));
  const quote = isProse ? /“([^“”]+)”|"([^"]+)"/g : /“([^“”]+)”/g;
  let line = 1;
  let introduced = false; // The paragraph before names a standard and ends in a colon.
  for (const paragraph of (isProse ? proseOf(text) : text).split(/(\n[ \t]*\n)/)) {
    if (STANDARD.test(paragraph) || (introduced && /^\s*>/.test(paragraph))) {
      for (const match of paragraph.matchAll(quote)) {
        const quoted = match[1] ?? match[2];
        if (words(quoted) >= MIN_QUOTE_WORDS) add('quote', line + paragraph.slice(0, match.index).split('\n').length - 1, quoted);
      }
      const block = paragraph.split('\n').filter((row) => /^\s*>/.test(row)).map((row) => row.replace(/^[\s>]+/, '')).join(' ');
      if (isProse && (introduced || /(^|\s)(says|states|defines|according to)\b|^\s*["“]/i.test(block)) && words(block) >= MIN_QUOTE_WORDS && !quoteIn(block)) add('quote', line, block);
    }
    if (paragraph.trim()) introduced = STANDARD.test(paragraph) && /:\s*$/.test(paragraph);
    line += paragraph.split('\n').length - 1;
  }
  return found;
}

const quoteIn = (text) => [...text.matchAll(/“([^“”]+)”|"([^"]+)"/g)].some((m) => words(m[1] ?? m[2]) >= MIN_QUOTE_WORDS);

export function checkStandardsLicensing(root, files) {
  const checked = files.filter((file) => EXTENSIONS.has(extname(file)) && !SKIP.some((pattern) => pattern.test(file)));
  const errors = [];
  for (const file of checked) {
    for (const { rule, line, excerpt } of findLicensingRisks(file, readFileSync(join(root, file), 'utf8'))) {
      errors.push(`${file}:${line} [${rule}] ${excerpt}`);
    }
  }
  return { valid: errors.length === 0, errors, filesChecked: checked.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  // Tracked files, and new ones not yet added.
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate'], { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 26 }).split('\0')
    .filter((file) => file && existsSync(join(root, file)));
  const result = checkStandardsLicensing(root, files);
  for (const error of result.errors) console.error(`ERROR: ${error}`);
  if (!result.valid) {
    console.error(`\n${result.errors.length} possible copies of standards text. Cite the standard by name and section number, and describe the step in your own words.`);
    process.exit(1);
  }
  console.log(`Standards licensing check passed: ${result.filesChecked} files. It finds quotations, lettered clauses and named PCF elements. It cannot see a paraphrase.`);
}
