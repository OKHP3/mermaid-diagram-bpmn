/** Skills cannot import one another, so shared modules are copied. The copies must not drift. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const skills = resolve(dirname(fileURLToPath(import.meta.url)), '../../../skills');

describe.each([
  'parse-yaml-minimal.mjs', 'write-yaml-minimal.mjs', 'pns-shape.mjs', 'file-hash.mjs',
  // The validation suite runs these itself, so it holds its own copies.
  'validate-pir.mjs', 'score-intake-completeness.mjs', 'validate-pns.mjs', 'score-pns-quality.mjs',
])('copies of %s', (file) => {
  const copies = readdirSync(skills).map(name => resolve(skills, name, 'scripts', file)).filter(existsSync);

  it('exist and are identical', () => {
    expect(copies.length).toBeGreaterThan(1);
    expect(new Set(copies.map(path => readFileSync(path, 'utf8'))).size).toBe(1);
  });
});
