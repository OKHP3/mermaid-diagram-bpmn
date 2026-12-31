#!/usr/bin/env node
/**
 * check-scope-firewall.mjs
 * Scans a target directory recursively for employer-proprietary references
 * that must not appear in shareable process documentation.
 *
 * Usage: node scripts/check-scope-firewall.mjs <target-directory>
 * Export: checkScopeFirewall(targetDir) → { valid, errors, warnings, scan_summary }
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESTRICTED_TERMS, findRestrictedTerms } from './restricted-terms.mjs';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.local', 'coverage']);

/**
 * Scan a directory recursively for restricted terms.
 * @param {string} targetDir  Absolute or relative path to scan
 * @param {typeof RESTRICTED_TERMS} [terms]
 * @returns {{ valid: boolean, errors: string[], warnings: string[], scan_summary: object }}
 */
export function checkScopeFirewall(targetDir, terms = RESTRICTED_TERMS) {
  const errors = [];
  const warnings = [];
  let filesScanned = 0;
  let filesSkipped = 0;
  const matchesByPattern = {};
  for (const { label } of terms) matchesByPattern[label] = 0;

  if (!existsSync(targetDir)) {
    errors.push(`Target directory "${targetDir}" does not exist`);
    return {
      valid: false, errors, warnings,
      scan_summary: { files_scanned: 0, files_skipped: 0, matches_by_pattern: matchesByPattern },
    };
  }

  function scanDir(dir) {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      warnings.push(`Could not read directory: ${dir}`);
      return;
    }

    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) { filesSkipped++; continue; }
      const full = join(dir, entry.name);
      // Name the folder, not the entry: its name would repeat the term.
      for (const { label } of findRestrictedTerms(entry.name, terms)) {
        errors.push(`${relative(targetDir, dir) || '.'}: a file or folder name here contains ${label}, rename before publishing`);
        matchesByPattern[label]++;
      }
      if (entry.isDirectory()) {
        scanDir(full);
        continue;
      }
      if (!entry.isFile()) continue;
      let content;
      try {
        content = readFileSync(full);
      } catch {
        warnings.push(`Could not read file: ${relative(targetDir, full)}`);
        filesSkipped++;
        continue;
      }
      // PDFs and files with a zero byte near the start are not text.
      if (/^(?:\xff\xfe|\xfe\xff)/.test(content.subarray(0, 2).toString('latin1'))) {
        warnings.push(`Not checked, save it as UTF-8: ${relative(targetDir, full)}`);
      }
      if (content.subarray(0, 5).toString('latin1') === '%PDF-' || content.subarray(0, 8000).includes(0)) { filesSkipped++; continue; }
      filesScanned++;

      for (const { label, line } of findRestrictedTerms(content.toString('utf8'), terms)) {
        errors.push(`${relative(targetDir, full)}:${line}: contains ${label}, remove before publishing`);
        matchesByPattern[label]++;
      }
    }
  }

  scanDir(targetDir);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    scan_summary: {
      files_scanned: filesScanned,
      files_skipped: filesSkipped,
      matches_by_pattern: matchesByPattern,
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , targetDir] = process.argv;
  if (!targetDir) {
    console.log('Usage: node check-scope-firewall.mjs <target-directory>');
    console.log('Scans for employer-proprietary references that must not appear in published docs.');
    process.exit(0);
  }
  const result = checkScopeFirewall(targetDir);
  const s = result.scan_summary;
  console.log(`Scope Firewall: ${result.valid ? 'PASS' : 'FAIL'}`);
  console.log(`  Scanned: ${s.files_scanned} file(s), skipped: ${s.files_skipped}`);
  if (result.errors.length > 0) {
    for (const e of result.errors) console.error(`  ERROR: ${e}`);
    process.exit(1);
  }
  if (result.warnings.length > 0) {
    for (const w of result.warnings) console.warn(`  WARN: ${w}`);
  }
  console.log('No forbidden references found.');
}
