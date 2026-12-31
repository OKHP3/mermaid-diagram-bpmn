#!/usr/bin/env node
/**
 * check-standards-licensing.mjs
 * Looks for signs that text from a paid, copyrighted standard was copied into this repository.
 *
 * It carries no text from any standard, so it cannot compare against one. It finds three patterns:
 *   quote        a quotation of 12 words or more, next to the name of a standard
 *   clause       a clause cited down to its letter, which usually means its sentences were restated
 *   pcf-name     an APQC PCF number written with the published name of the element
 * It cannot see a paraphrase, or copied text that names no source. A reviewer still reads for those.
 *
 * Usage: node scripts/check-standards-licensing.mjs
 * Exports: findLicensingRisks(path, text), checkStandardsLicensing(root, files)
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const STANDARD = /\bBABOK\b|\bCBOK\b|\bAPQC\b|\bPCF\b|\bPMBOK\b|\bISO(?:\/IEC)? ?9001\b|\b29148\b/;
const PCF = /\bAPQC\b|\bPCF\b|\bapqc_/i;
const MIN_QUOTE_WORDS = 12;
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
    if (STANDARD.test(line) || /§/.test(line)) {
      const clause = line.match(/§ ?\d+(?:\.\d+)+ ?\(?[a-z]\)?(?![\w.])/);
      if (clause) add('clause', index + 1, line);
    }
    if (PCF.test(line)) {
      const named = line.match(/(?<![\w.§v])(?:\d{1,2}(?:\.\d{1,2}){1,4}|\d{5})(?:\s*[-:|]\s*|\s+|\)\s*)[A-Z][a-z]+(?:,? (?:and|[A-Za-z]+)){1,8}/);
      if (named) add('pcf-name', index + 1, named[0]);
    }
    if (/\bapqc_name\b/.test(line)) {
      const name = line.match(/apqc_name\W+.*["'“]([A-Z][A-Za-z ,]+)["'”]/);
      if (name) add('pcf-name', index + 1, name[1]);
    }
  });

  // In code and data, straight quotes only mark a string, so only Markdown and text are read for them.
  const isProse = ['.md', '.mdx', '.txt'].includes(extname(path));
  const quote = isProse ? /“([^“”]+)”|"([^"]+)"/g : /“([^“”]+)”/g;
  let line = 1;
  for (const paragraph of (isProse ? proseOf(text) : text).split(/(\n[ \t]*\n)/)) {
    if (STANDARD.test(paragraph)) {
      for (const match of paragraph.matchAll(quote)) {
        const quoted = match[1] ?? match[2];
        if (words(quoted) >= MIN_QUOTE_WORDS) add('quote', line + paragraph.slice(0, match.index).split('\n').length - 1, quoted);
      }
      const block = paragraph.split('\n').filter((row) => /^\s*>/.test(row)).map((row) => row.replace(/^[\s>]+/, '')).join(' ');
      if (isProse && /(^|\s)(says|states|defines|according to)\b|^\s*["“]/i.test(block) && words(block) >= MIN_QUOTE_WORDS && !quoteIn(block)) add('quote', line, block);
    }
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
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate'], { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 26 }).split('\0').filter(Boolean);
  const result = checkStandardsLicensing(root, files);
  for (const error of result.errors) console.error(`ERROR: ${error}`);
  if (!result.valid) {
    console.error(`\n${result.errors.length} possible copies of standards text. Cite the standard by name and section number, and describe the step in your own words.`);
    process.exit(1);
  }
  console.log(`Standards licensing check passed: ${result.filesChecked} files. It finds quotations, lettered clauses and named PCF elements. It cannot see a paraphrase.`);
}
