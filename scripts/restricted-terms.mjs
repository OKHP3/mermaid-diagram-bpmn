/**
 * restricted-terms.mjs
 * Finds restricted names, abbreviations and brand colors in text. The terms
 * are stored as SHA-256 hashes so the checks do not spell out what they block.
 * The hashes keep the words out of the repository text. They are not a secret.
 *
 * Kinds:
 *   name          letters and digits only, any case. Spaces, hyphens and
 *                 underscores between the letters are ignored, so every spacing
 *                 of a name matches the same hash.
 *   abbreviation  capital letters, matched inside longer words too.
 *   color         a six-digit hex color, any case.
 */
import { createHash } from 'node:crypto';

export const RESTRICTED_TERMS = [
  { kind: 'name', length: 19, hash: 'd36ca2df2ada1b096e9964a71a428fac4bc5e1f0a2156e47864c0f132d8fa35c', label: 'restricted organization name' },
  { kind: 'abbreviation', length: 3, hash: 'd977af2aeb54b20524848814f0875ea14ba33357ba2830ad284ee20e4430c192', label: 'restricted organization abbreviation' },
  { kind: 'color', length: 7, hash: 'e6652444502efbcfedc221d3b151b6e3831c9045031197272d2fac864c271ce5', label: 'restricted brand color (first)' },
  { kind: 'color', length: 7, hash: 'a530bb942527053ce1847ab6fc532b51d05b8920d4faceae6329ca50cdc7716b', label: 'restricted brand color (second)' },
];

const ALPHANUMERIC = /[A-Za-z0-9]/;
const SEPARATOR = /[\s\-_\u00ae\u2122\u2010-\u2015]/;
// A name can start at the beginning of a word or at a capital inside one.
const NAME_START = /(?<![A-Za-z0-9])[A-Za-z0-9]|[A-Z]/g;

export function hashTerm(term) {
  return createHash('sha256').update(term).digest('hex');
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
    for (const match of text.matchAll(NAME_START)) {
      const value = lettersFrom(text, match.index, length);
      if (value) yield { value, index: match.index };
    }
  } else if (kind === 'abbreviation') {
    for (const match of text.matchAll(/[A-Z]+/g)) {
      for (let i = 0; i + length <= match[0].length; i++) {
        yield { value: match[0].slice(i, i + length), index: match.index + i };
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

/**
 * @param {string} text
 * @param {typeof RESTRICTED_TERMS} [terms]
 * @returns {{ label: string, line: number }[]} one entry per match, by term
 */
export function findRestrictedTerms(text, terms = RESTRICTED_TERMS) {
  const found = [];
  for (const term of terms) {
    const checked = new Map();
    for (const { value, index } of candidates(text, term)) {
      if (!checked.has(value)) checked.set(value, hashTerm(value) === term.hash);
      if (checked.get(value)) {
        found.push({ label: term.label, line: text.slice(0, index).split('\n').length });
      }
    }
  }
  return found;
}
