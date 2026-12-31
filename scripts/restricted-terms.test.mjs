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
  for (const text of ['Acme Widget', 'Acme. Widget Works', 'Acme Gadget Works', 'aww', 'A W W', '#12ab35', '']) {
    assert.deepEqual(labels(text), [], text);
  }
});

test('an abbreviation matches inside longer words, and colors in any case', () => {
  assert.deepEqual(labels('AWW01 and AWWGuide'), ['abbreviation', 'abbreviation']);
  assert.deepEqual(labels('#12AB34 #12ab34'), ['color', 'color']);
});

test('matches report their line', () => {
  assert.deepEqual(findRestrictedTerms('one\ntwo Acme WidgetWorks\n', TERMS), [{ label: 'name', line: 2 }]);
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
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
