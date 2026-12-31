/**
 * restricted-terms.mjs
 * Finds restricted names, abbreviations and brand colors in text. The terms
 * are stored as SHA-256 hashes so the checks do not spell out what they block.
 * The hashes keep the words out of the repository text. They are not a secret.
 *
 * Kinds:
 *   name          letters and digits, any case. Spaces, hyphens, underscores,
 *                 markup, escapes and invisible characters between the letters
 *                 are ignored, so a name split by formatting still matches.
 *   abbreviation  capitals, matched inside longer words too. Any case matches
 *                 when no letter or digit touches it.
 *   color         a six-digit hex color, any case, with or without alpha digits.
 *
 * Not found: a name in lowercase run into another word, an abbreviation in
 * lowercase inside a longer word, a color written without its # sign, and a
 * name whose words are joined by other punctuation, such as a slash or a dot.
 */
import { createHash } from 'node:crypto';

export const RESTRICTED_TERMS = [
  { kind: 'name', length: 19, hash: 'd36ca2df2ada1b096e9964a71a428fac4bc5e1f0a2156e47864c0f132d8fa35c', label: 'restricted organization name' },
  { kind: 'abbreviation', length: 3, hash: 'd977af2aeb54b20524848814f0875ea14ba33357ba2830ad284ee20e4430c192', label: 'restricted organization abbreviation' },
  { kind: 'color', length: 7, hash: 'e6652444502efbcfedc221d3b151b6e3831c9045031197272d2fac864c271ce5', label: 'restricted brand color (first)' },
  { kind: 'color', length: 7, hash: 'a530bb942527053ce1847ab6fc532b51d05b8920d4faceae6329ca50cdc7716b', label: 'restricted brand color (second)' },
];

const ALPHANUMERIC = /[A-Za-z0-9]/;
const SEPARATOR = /[\s\-_\u00ae\u2010-\u2015\u2122]/;
// A name can start at the beginning of a word or at a capital inside one.
const NAME_START = /(?<![A-Za-z0-9])[A-Za-z0-9]|[A-Z]/g;
// Characters and escapes that can sit inside a name: entities, URL and string
// escapes, invisible characters, emphasis and quote marks, and the prefix of a
// wrapped quote, comment or heading line.
const MARKS = /&(?:[a-z]{2,8}|#\d+|#x[0-9a-f]+);|%[0-9a-f]{2}|\\u[0-9a-f]{4}|\\x[0-9a-f]{2}|\\[nrt]|[\u00ad\u200b-\u200d\u2060\ufeff*~`[\]{}+'"\u2018\u2019]|(?<=\n[ \t]{0,40})(?:>[> \t]*|\/\/[/!]?|#+)/gi;
// Whole tags, HTML comments and link targets.
const WRAPPERS = /<!--[^<>]{0,300}-->|<\/?[a-z][^<>]{0,300}>|\]\([^()\n]{0,300}\)/gi;
// Package integrity values are random text, so letters in them mean nothing.
// The same goes for files embedded as base64.
const INTEGRITY = /(?:sha(?:256|384|512)-|;base64,)[A-Za-z0-9+/]{40,}={0,2}/g;

export function hashTerm(term) {
  return createHash('sha256').update(term).digest('hex');
}

/** Replace each find with separators of the same length, so offsets hold. */
function blank(text, pattern) {
  return text.replace(pattern, (found) => found.replace(/[^\n]/g, '-'));
}

/** Collect `length` letters and digits from `start`, skipping separators. */
function lettersFrom(text, start, length) {
  let letters = '';
  for (let i = start; i < text.length && letters.length < length; i++) {
    if (ALPHANUMERIC.test(text[i])) letters += text[i];
    else if (!SEPARATOR.test(text[i])) return null;
  }
  return letters.length === length ? letters.toLowerCase() : null;
}

function* candidates(text, { kind, length }) {
  if (kind === 'name') {
    // Marks go first, so a name inside a tag or link target still reads as one.
    // Then the tags and targets go, so a name split by them does too.
    const versions = [blank(text, MARKS), blank(blank(text, WRAPPERS), MARKS)];
    const seen = new Set();
    for (const version of versions[0] === versions[1] ? [versions[0]] : versions) {
      for (const match of version.matchAll(NAME_START)) {
        if (seen.has(match.index)) continue;
        const value = lettersFrom(version, match.index, length);
        if (!value) continue;
        const matched = yield { value, index: match.index };
        if (matched) seen.add(match.index);
      }
    }
  } else if (kind === 'abbreviation') {
    for (const match of blank(text, INTEGRITY).matchAll(/[A-Za-z0-9]+/g)) {
      const word = match[0];
      if (word.length === length) {
        yield { value: word.toUpperCase(), index: match.index };
        continue;
      }
      for (const capitals of word.matchAll(/[A-Z]+/g)) {
        for (let i = 0; i + length <= capitals[0].length; i++) {
          yield { value: capitals[0].slice(i, i + length), index: match.index + capitals.index + i };
        }
      }
    }
  } else if (kind === 'color') {
    for (const match of text.matchAll(/#[0-9a-f]{6}/gi)) {
      yield { value: match[0].toLowerCase(), index: match.index };
    }
  } else {
    throw new Error(`Unknown restricted term kind: ${kind}`);
  }
}

/** Turn offsets into line numbers in one pass over the text. */
function lineNumbers(text, offsets) {
  const lines = new Map();
  let line = 1;
  let at = 0;
  for (const offset of [...new Set(offsets)].sort((a, b) => a - b)) {
    for (let next = text.indexOf('\n', at); next !== -1 && next < offset; next = text.indexOf('\n', at)) {
      line++;
      at = next + 1;
    }
    lines.set(offset, line);
  }
  return lines;
}

/**
 * @param {string} text
 * @param {typeof RESTRICTED_TERMS} [terms]
 * @returns {{ label: string, line: number }[]} one entry per match, by term
 */
export function findRestrictedTerms(text, terms = RESTRICTED_TERMS) {
  const matches = [];
  for (const term of terms) {
    const checked = new Map();
    const search = candidates(text, term);
    let step = search.next();
    while (!step.done) {
      const { value, index } = step.value;
      let matched = checked.get(value);
      if (matched === undefined) {
        matched = hashTerm(value) === term.hash;
        // Large files hold many distinct candidates. Keep the memory flat.
        if (checked.size >= 50_000) checked.clear();
        checked.set(value, matched);
      }
      if (matched) matches.push({ label: term.label, index });
      step = search.next(matched);
    }
  }
  const lines = lineNumbers(text, matches.map(({ index }) => index));
  return matches.map(({ label, index }) => ({ label, line: lines.get(index) }));
}
