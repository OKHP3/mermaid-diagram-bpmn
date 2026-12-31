import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkStandardsLicensing, findLicensingRisks } from './check-standards-licensing.mjs';

// Every "quotation" here is invented. No standard says any of this.
const LONG = 'an invented sentence that is long enough to stand for a passage somebody copied out';
const rules = (path, text) => findLicensingRisks(path, text).map((risk) => `${risk.rule}:${risk.line}`);

test('a long quotation beside a standard is found, with its line', () => {
  assert.deepEqual(rules('a.md', `# Title\n\nFirst line.\nBABOK v3 says "${LONG}".\n`), ['quote:4']);
  assert.deepEqual(rules('a.md', `BPM CBOK v4 §5 says “${LONG}”.`), ['quote:1']);
  assert.deepEqual(rules('a.md', `Intro.\r\n\r\n> ISO 9001 says ${LONG}.\r\n`), ['quote:3']);
  assert.deepEqual(rules('a.ts', `const s = "APQC says “${LONG}”";`), ['quote:1']);
});

test('a citation, a short term, a string in code and an unrelated quotation pass', () => {
  assert.deepEqual(rules('a.md', 'BABOK v3 §10.45 (Use Cases and Scenarios) calls this a "task".'), []);
  assert.deepEqual(rules('a.md', `BABOK v3 applies here.\n\nA user said "${LONG}".`), []);
  assert.deepEqual(rules('a.ts', `const s = "ISO 9001:2015 §4.4: ${LONG}";`), []);
  assert.deepEqual(rules('a.md', `---\ndescription: "BABOK ${LONG}"\n---\n\n\`\`\`yaml\nx: "BABOK ${LONG}"\n\`\`\`\n`), []);
  assert.deepEqual(rules('a.md', '> ISO 9001 is a paid standard, so this guide names the section and leaves the wording to it.'), []);
});

test('a clause cited to its letter is found, and a plain section is not', () => {
  assert.deepEqual(rules('a.md', 'Keep it safe (§7.5.3b)'), ['clause:1']);
  assert.deepEqual(rules('a.md', 'Keep it safe (§7.5.3 b)'), ['clause:1']);
  assert.deepEqual(rules('a.md', 'See ISO 9001:2015 §7.5.3 and §4.4.2, or §7.5 as a whole.'), []);
});

test('other ways to write a clause or a block quotation are found', () => {
  for (const text of ['ISO 9001 §7.5.3b.', 'ISO-9001 §7.5.3.b', 'ISO 9001 clause 7.5.3(b) applies', 'See §7.5.3 (b).', 'ISO 9001:2015 Clause 7.5.3(b)', 'ISO 9001:2015, 7.5.3 b) says', 'ISO 9001 clauses 7.5.3(a) and 7.5.3(b)']) assert.deepEqual(rules('a.md', text), ['clause:1'], text);
  assert.deepEqual(rules('a.md', `BABOK says:\n\n> ${LONG}\n`), ['quote:3']);
  assert.deepEqual(rules('a.md', `BABOK says:\n\n> "${LONG}"\n`), ['quote:3']);
  assert.deepEqual(rules('a.md', `BABOK applies.\n\n> ${LONG}\n`), []);
  for (const name of ['**99.0** Invent Example Widgets', '`99.0` Invent Example Widgets', '99.0 \u2013 Invent Example Widgets', 'PCF 99.0 (Invent example widgets)']) assert.deepEqual(rules('a.md', `APQC ${name}`), ['pcf-name:1'], name);
});

test('a very long line does not hang the check', () => {
  const started = Date.now();
  findLicensingRisks('a.json', `APQC PCF ${'1.2,'.repeat(100_000)}`);
  findLicensingRisks('a.json', '{"apqc_name":""},'.repeat(1_100));
  assert.ok(Date.now() - started < 2_000);
});

test('ordinary prose near a section number passes', () => {
  for (const text of ['ISO 9001 §7.5 a document must be kept', 'See § 4.4 a good start', 'GDPR §7.5.3b', 'APQC PCF 7.4 Cross Industry', '| BABOK 10.41 Scope Modeling | APQC |', 'ISO 9001 §7.5.3 i.e. storage', '- **0.4.0**: Added the APQC PCF mapping field', 'Plugin 1.4.0 Adds the APQC field', '## 1.2.0 Added PCF codes', 'Step 2.1 Choose the PCF code']) assert.deepEqual(rules('a.md', text), [], text);
});

test('a PCF number with a name is found, and a number alone is not', () => {
  assert.deepEqual(rules('a.yaml', 'apqc_category: "99.0 Invent Example Widgets"'), ['pcf-name:1']);
  assert.deepEqual(rules('a.md', '| `apqc_name` | string | `"Invent example widgets"` |'), ['pcf-name:1']);
  assert.deepEqual(rules('a.yaml', 'apqc_category: "99.0"\napqc_id_v74: "99999.0"'), []);
  assert.deepEqual(rules('a.md', 'APQC PCF v7.4 Cross Industry, and APQC PCF v8.0 Element IDs'), []);
});

test('the archive, generated copies and binary files are skipped', () => {
  const root = mkdtempSync(join(tmpdir(), 'licensing-'));
  try {
    const files = ['docs/a.md', 'docs/archive/b.md', 'app/public/skills/c.md', 'app/public/context/d.md', 'e.png'];
    for (const file of files) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), `BABOK says "${LONG}".`);
    }
    const result = checkStandardsLicensing(root, files);
    assert.equal(result.filesChecked, 1);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0], /^docs\/a\.md:1 \[quote\]/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
