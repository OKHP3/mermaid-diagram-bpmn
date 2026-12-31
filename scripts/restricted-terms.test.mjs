import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RESTRICTED_TERMS, findRestrictedTerms, hashTerm } from './restricted-terms.mjs';
import { checkScopeFirewall } from './check-scope-firewall.mjs';

// A made-up company. The real terms are never written out.
const TERMS = [
  { kind: 'name', length: 15, hash: hashTerm('acmewidgetworks'), label: 'name' },
  { kind: 'abbreviation', length: 3, hash: hashTerm('AWW'), label: 'abbreviation' },
  { kind: 'color', length: 7, hash: hashTerm('#12ab34'), label: 'color' },
];
const labels = (text) => findRestrictedTerms(text, TERMS).map(({ label }) => label);

test('a name matches in every spacing and case', () => {
  for (const text of [
    'Acme Widget Works', 'Acme WidgetWorks', 'AcmeWidgetWorks', 'acme-widgetworks',
    'ACME_WIDGET_WORKS', 'Acme\nWidgetWorks', 'myAcmeWidgetWorksGuide', '(Acme WidgetWorks, Inc.)',
  ]) assert.deepEqual(labels(text), ['name'], text);
});

test('near misses do not match', () => {
  for (const text of ['Acme Widget', 'Acme. Widget Works', 'Acme Gadget Works', 'awws', 'flaww', 'A W W', '#12ab35', '']) {
    assert.deepEqual(labels(text), [], text);
  }
});

test('a name split by formatting still matches', () => {
  for (const text of [
    'Acme **WidgetWorks**', '[Acme](https://example.com/a_b) WidgetWorks', '<b>Acme</b> WidgetWorks',
    'Acme<br>WidgetWorks', 'Acme&nbsp;WidgetWorks', 'Acme&reg; WidgetWorks', 'Acme{" "}WidgetWorks', 'Acme&#160;WidgetWorks',
    'Acme Widget&shy;Works', 'Acme%20WidgetWorks', 'acme+widgetworks', String.raw`Acme\nWidgetWorks`,
    String.raw`Acme\u00a0WidgetWorks`, 'Acme Widget\u200bWorks', 'Acme\u2060WidgetWorks',
    '> by Acme\n> WidgetWorks', '// for Acme\n// WidgetWorks', '# for Acme\n# WidgetWorks', 'Acme\r\nWidgetWorks',
    '<a title="Acme WidgetWorks">x</a>', '[x](https://e.com/Acme%20WidgetWorks)', '[x](https://e.com/acme+widgetworks)',
    '<a href="https://e.com/?q=Acme%20WidgetWorks">', '<img alt="Acme&reg; WidgetWorks">', "Acme' WidgetWorks",
    "'Acme ' +\n  'WidgetWorks'", 'Acme<!-- x -->WidgetWorks', 'Acme<span\n class="a">WidgetWorks</span>', 'Acme&ensp;WidgetWorks',
    '/// by Acme\n/// WidgetWorks', '> > by Acme\n> > WidgetWorks', '[x](https://example.com/acme-widgetworks)',
  ]) assert.deepEqual(labels(text), ['name'], JSON.stringify(text));
});

test('an abbreviation on its own matches in any case', () => {
  for (const text of ['aww-process', 'the Aww team', 'x/aww/y', 'aww_guide', 'AWW']) {
    assert.deepEqual(labels(text), ['abbreviation'], text);
  }
});

test('an abbreviation matches inside longer words, and colors in any case', () => {
  assert.deepEqual(labels('AWW01 and AWWGuide'), ['abbreviation', 'abbreviation']);
  assert.deepEqual(labels('#12AB34 #12ab34 #12ab34ff'), ['color', 'color', 'color']);
});

test('random text in integrity values and embedded files does not count', () => {
  const digest = `${'a1+/'.repeat(20)}AWWx==`;
  assert.deepEqual(labels(`integrity: sha512-${digest}`), []);
  assert.deepEqual(labels(`url(data:image/png;base64,${digest})`), []);
  assert.deepEqual(labels(digest), ['abbreviation']);
});

test('matches report their line', () => {
  assert.deepEqual(findRestrictedTerms('one\ntwo Acme WidgetWorks\n', TERMS), [{ label: 'name', line: 2 }]);
  assert.deepEqual(findRestrictedTerms('one\r\n**two**\r\nAcme\r\nWidgetWorks\r\naww', TERMS), [
    { label: 'name', line: 3 }, { label: 'abbreviation', line: 5 },
  ]);
});

test('a large file with many matches is quick', () => {
  const text = 'Acme WidgetWorks and some other words on a line\n'.repeat(40_000);
  const started = performance.now();
  const found = findRestrictedTerms(text, TERMS);
  assert.equal(found.length, 40_000);
  assert.equal(found.at(-1).line, 40_000);
  assert.ok(performance.now() - started < 20_000);
});

test('every stored term is a full hash with a known kind', () => {
  for (const term of RESTRICTED_TERMS) {
    assert.match(term.hash, /^[0-9a-f]{64}$/);
    assert.ok(['name', 'abbreviation', 'color'].includes(term.kind));
  }
});

test('the directory scan names the file and line without repeating the term', () => {
  const dir = mkdtempSync(join(tmpdir(), 'scope-firewall-'));
  try {
    writeFileSync(join(dir, 'clean.md'), 'Nothing here.\n');
    assert.equal(checkScopeFirewall(dir, TERMS).valid, true);
    writeFileSync(join(dir, 'note.md'), 'First line\nAcme WidgetWorks\n');
    const result = checkScopeFirewall(dir, TERMS);
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0], /^note\.md:2: /);
    assert.doesNotMatch(result.errors[0], /acme/i);
    assert.equal(result.scan_summary.matches_by_pattern.name, 1);
    rmSync(join(dir, 'note.md'));
    // Text is found by content, not by extension. Paths count too.
    writeFileSync(join(dir, 'RUN.SH'), 'echo Acme WidgetWorks\n');
    writeFileSync(join(dir, 'no-extension'), 'aww\n');
    writeFileSync(join(dir, 'aww-notes.txt'), 'clean\n');
    writeFileSync(join(dir, 'image.bin'), Buffer.from('\0Acme WidgetWorks'));
    writeFileSync(join(dir, 'manual.pdf'), '%PDF-1.7\nAWW\n');
    assert.deepEqual(checkScopeFirewall(dir, TERMS).errors.map((error) => error.split(': ')[0]).sort(), [
      '.', 'RUN.SH:1', 'no-extension:1',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
