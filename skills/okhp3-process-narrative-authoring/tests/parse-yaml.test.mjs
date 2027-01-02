/**
 * parse-yaml.test.mjs: the bundled YAML reader reads or refuses, never guesses.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml } from '../scripts/parse-yaml-minimal.mjs';

test('reads inline lists and maps', () => {
  assert.deepEqual(parseYaml('a: [x, y]\nb: ["p, q", \'it\'\'s\', 3, true, null] # note\nc: [[1], []]\nd: {role_id: r1, ids: [a]}'), {
    a: ['x', 'y'], b: ['p, q', "it's", 3, true, null], c: [[1], []], d: { role_id: 'r1', ids: ['a'] },
  });
  assert.deepEqual(parseYaml('- [a, b]\n- key: [c]'), [['a', 'b'], { key: ['c'] }]);
});

test('reads maps, lists, comments, quotes and CRLF', () => {
  assert.deepEqual(parseYaml('---\r\n# c\r\nv: "1.0"   # c\r\nn: 1.0\r\nk: # c\r\n- id: a # c\r\n  list:\r\n    - "x: #y"\r\n  who: Manager\'s #1\r\n'), {
    v: '1.0', n: 1, k: [{ id: 'a', list: ['x: #y'], who: "Manager's" }],
  });
  assert.deepEqual(parseYaml('a: "q\\"\\n\\\\"\nyes: yes'), { a: 'q"\n\\', yes: 'yes' });
});

test('reads block text', () => {
  assert.deepEqual(parseYaml('a: >\n  one\n  two\n\n  three\nb: |-\n  # kept\n    in\nc:\n  - >-\n    x\n    y\n  - k: |\n      z\n    l: 1'), {
    a: 'one two\nthree\n', b: '# kept\n  in', c: ['x y', { k: 'z\n', l: 1 }],
  });
});

test('empty input', () => assert.deepEqual(parseYaml('\n# only a comment\n'), {}));

const unreadable = [
  ['a: 1\njust text', 2], ['a:\n  b: 1\n c: 2', 3], ['a: 1\n  b: 2', 2], ['a: one\n  two', 2], ['a: [x,\n  y]', 1],
  ['a: "x', 1], ['a: "x" y', 1], ["a: ['x]", 1], ['a: &ref 1', 1], ['a: *ref', 1], ['a: !tag x', 1], ['a:\n\tb: 1', 2],
  ['a: b: c', 1], ['a: - b', 1], ['a:1\nb: 2', 1], ['a: 1\na: 2', 2], ['a: 1\n---\nb: 2', 2], ['- a\nb: 1', 2],
  ['a: {b}', 1], ['a: [,]', 1], ['a: "\\q"', 1], ['a: |2\n  x', 1],
];

test('refuses what it cannot read, with the line number', () => {
  for (const [source, line] of unreadable) {
    assert.throws(() => parseYaml(source), (error) => error.line === line && error.message.startsWith('YAML line ' + line + ': '), JSON.stringify(source));
  }
});
