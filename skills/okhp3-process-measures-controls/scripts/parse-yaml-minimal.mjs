/**
 * parse-yaml-minimal.mjs
 * A small YAML reader with no dependencies, for PIR, PNS and register files.
 *
 * It reads block maps and lists, inline lists and maps ([a, b] and {k: v}),
 * plain and quoted scalars, block text (| and >) and comments. Anything else
 * (anchors, tags, tabs, plain or quoted values that run over lines, more than
 * one document) is an error that names the line. It never guesses or skips a
 * line.
 */

const ESCAPES = { '"': '"', '\\': '\\', '/': '/', n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', 0: '\0' };
const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;

export class YamlError extends Error {
  constructor(line, message) {
    super(`YAML line ${line}: ${message}`);
    this.name = 'YamlError';
    this.line = line;
  }
}

const fail = (line, message) => { throw new YamlError(line, message); };
const isItem = (text) => text === '-' || text.startsWith('- ');
/** "key: |", "- >-" and so on. Group 1 is the list markers before the key. */
const BLOCK_HEADER = /^((?:- +)*)((?:(?:"[^"]*"|'[^']*'|[^#:"' -][^#]*?):\s+)?)([|>])([+-]?)(?:\s+#.*)?$/;
const isComment = (rest) => rest.trim() === '' || /^\s+#/.test(rest);

/** A quoted scalar that starts at text[at]. Returns [value, index after the closing quote]. */
function quoted(text, at, line) {
  const quote = text[at];
  let value = '';
  for (let i = at + 1; i < text.length; i++) {
    const char = text[i];
    if (char === quote) {
      if (quote === "'" && text[i + 1] === "'") { value += "'"; i++; continue; }
      return [value, i + 1];
    }
    if (char === '\\' && quote === '"') {
      const next = text[++i];
      const hex = next === 'u' ? /^[0-9a-fA-F]{4}/.exec(text.slice(i + 1))?.[0] : null;
      if (hex) { value += String.fromCharCode(parseInt(hex, 16)); i += 4; continue; }
      if (!Object.hasOwn(ESCAPES, next ?? '')) fail(line, `unsupported escape \\${next ?? ''} in a quoted value`);
      value += ESCAPES[next];
      continue;
    }
    value += char;
  }
  return fail(line, 'a quoted value is not closed on this line');
}

function plain(raw, line) {
  if (/^[&*!|>%@`\]},]/.test(raw)) fail(line, `a value cannot start with "${raw[0]}"; put it in quotes`);
  if (/^(null|Null|NULL|~)$/.test(raw)) return null;
  if (/^(true|True|TRUE)$/.test(raw)) return true;
  if (/^(false|False|FALSE)$/.test(raw)) return false;
  return NUMBER.test(raw) ? Number(raw) : raw;
}

/** An inline list or map that starts at text[at]. Returns [value, index after it]. */
function flow(text, at, line) {
  const list = text[at] === '[';
  const close = list ? ']' : '}';
  const out = list ? [] : {};
  let i = at + 1;
  const space = () => { while (text[i] === ' ' || text[i] === '\t') i++; };
  const value = () => {
    space();
    if (text[i] === '[' || text[i] === '{') { const [v, end] = flow(text, i, line); i = end; return v; }
    if (text[i] === '"' || text[i] === "'") { const [v, end] = quoted(text, i, line); i = end; return v; }
    const raw = /^[^,[\]{}]*/.exec(text.slice(i))[0];
    if (!raw.trim()) fail(line, 'a value is missing in an inline list or map');
    if (/(^|\s)#|:(\s|$)/.test(raw)) fail(line, `put "${raw.trim()}" in quotes`);
    i += raw.length;
    return plain(raw.trim(), line);
  };
  for (;;) {
    space();
    if (text[i] === close) return [out, i + 1];
    if (i >= text.length) fail(line, `an inline ${list ? 'list' : 'map'} must be closed with ${close} on the same line`);
    if (list) out.push(value());
    else {
      const key = /^("[^"]*"|'[^']*'|[^:,[\]{}]+):(?=\s)/.exec(text.slice(i));
      if (!key) fail(line, 'write an inline map as {key: value, key: value}');
      i += key[0].length;
      out[key[1].trim().replace(/^(["'])(.*)\1$/, '$2')] = value();
    }
    space();
    if (text[i] === ',') i++;
    else if (text[i] !== close) fail(line, `expected "," or "${close}" in an inline ${list ? 'list' : 'map'}`);
  }
}

/** Everything after "key: " or "- ". */
function scalar(text, line, blocks) {
  if (text[0] === '\0') return blocks[Number(text.slice(1))];
  if (/^["'[{]/.test(text)) {
    const [value, end] = (text[0] === '[' || text[0] === '{' ? flow : quoted)(text, 0, line);
    if (!isComment(text.slice(end))) fail(line, `unexpected text after the value: ${text.slice(end).trim()}`);
    return value;
  }
  const raw = text.replace(/\s+#.*$/, '').trim();
  if (/:(\s|$)/.test(raw)) fail(line, `put this value in quotes, because it contains ": "`);
  if (isItem(raw)) fail(line, 'start a list on the next line');
  return plain(raw, line);
}

/** Splits "key: rest". Returns null if the text is not a map entry. */
function entry(text, line) {
  if (text[0] === '"' || text[0] === "'") {
    const [key, end] = quoted(text, 0, line);
    const colon = /^\s*:(\s+|$)/.exec(text.slice(end));
    return colon ? [key, text.slice(end + colon[0].length)] : null;
  }
  const found = /^([^[\]{}#][^#]*?):(\s+|$)/.exec(text);
  return found ? [found[1].trim(), text.slice(found[0].length)] : null;
}

/** The text of a | or > block from its lines, which keep their own indentation. */
function blockText(raws, style, chomp) {
  const first = raws.find((raw) => raw.trim());
  const margin = first ? first.length - first.trimStart().length : 0;
  const rows = raws.map((raw) => raw.slice(margin));
  let last = rows.length;
  while (last && !rows[last - 1].trim()) last--;
  const body = rows.slice(0, last);
  let value = body.join('\n');
  if (style === '>') {
    // A single break between two flush lines folds into a space.
    value = body.reduce((out, row, i) => {
      if (i === 0) return row;
      const before = body[i - 1];
      if (row && before && !/^\s/.test(row) && !/^\s/.test(before)) return `${out} ${row}`;
      if (!before && row && !/^\s/.test(row) && i > 1) return `${out}${row}`;
      return `${out}\n${row}`;
    }, '');
  }
  if (chomp === '-' || !body.length) return value;
  return value + '\n'.repeat(chomp === '+' ? rows.length - last + 1 : 1);
}

/**
 * @param {string} text  Raw YAML text
 * @returns {object}     Parsed JavaScript value. Throws YamlError with a line number.
 */
export function parseYaml(text) {
  const lines = [];
  const blocks = [];
  let ended = false;
  const source = String(text).replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  if (source.at(-1) === '') source.pop();
  for (let index = 0; index < source.length; index++) {
    const raw = source[index];
    const line = index + 1;
    let content = raw.trim();
    if (!content || content.startsWith('#')) continue;
    const indent = raw.length - raw.trimStart().length;
    if (raw.slice(0, indent).includes('\t')) fail(line, 'indent with spaces, not tabs');
    if (ended) fail(line, 'text after the end of the document');
    if (indent === 0 && /^(---|\.\.\.)(\s+#.*)?$/.test(content)) {
      if (!lines.length && content.startsWith('---')) continue;
      if (content.startsWith('...')) { ended = true; continue; }
      fail(line, 'only one YAML document per file is supported');
    }
    const header = BLOCK_HEADER.exec(content);
    if (header) {
      const [, markers, key, style, chomp] = header;
      // The block is indented past its key, or past the "-" of a bare item.
      const parent = indent + (key ? markers.length : Math.max(0, markers.length - 2));
      const raws = [];
      while (index + 1 < source.length) {
        const next = source[index + 1];
        if (next.trim() && next.length - next.trimStart().length <= parent) break;
        raws.push(next);
        index++;
      }
      content = `${markers}${key}\0${blocks.push(blockText(raws, style, chomp)) - 1}`;
    }
    lines.push({ line, indent, text: content });
  }

  let pos = 0;
  let depth = 0;

  function block(indent) {
    if (++depth > 100) fail(lines[pos].line, 'nested too deep');
    const first = lines[pos];
    let out;
    if (isItem(first.text)) {
      out = [];
      while (lines[pos]?.indent === indent && isItem(lines[pos].text)) {
        const { line, text: item } = lines[pos];
        const content = item.slice(1).trimStart();
        if (!content || content.startsWith('#')) {
          pos++;
          out.push(lines[pos]?.indent > indent ? block(lines[pos].indent) : null);
        } else if (isItem(content) || entry(content, line)) {
          // "- key: value" opens a map (or list) at the column of its first character.
          const column = indent + item.length - content.length;
          lines[pos] = { line, indent: column, text: content };
          out.push(block(column));
        } else {
          pos++;
          out.push(scalar(content, line, blocks));
          if (lines[pos]?.indent > indent) fail(lines[pos].line, 'a value cannot continue on the next line');
        }
      }
    } else if (!entry(first.text, first.line)) {
      if (depth > 1 || lines.length > 1) fail(first.line, `expected "key: value" or "- item", found: ${first.text}`);
      pos++;
      out = scalar(first.text, first.line, blocks);
    } else {
      out = {};
      while (lines[pos]?.indent === indent && !isItem(lines[pos].text)) {
        const { line, text: current } = lines[pos];
        const found = entry(current, line);
        if (!found) fail(line, `expected "key: value", found: ${current}`);
        const [key, rest] = found;
        if (Object.hasOwn(out, key)) fail(line, `the key "${key}" appears twice`);
        pos++;
        const next = lines[pos];
        let value = null;
        if (rest && !rest.startsWith('#')) {
          value = scalar(rest, line, blocks);
          if (next?.indent > indent) fail(next.line, 'a value cannot continue on the next line');
        } else if (next && (next.indent > indent || (next.indent === indent && isItem(next.text)))) {
          value = block(next.indent);
        }
        Object.defineProperty(out, key, { value, enumerable: true, writable: true, configurable: true });
      }
    }
    if (lines[pos]?.indent > indent) fail(lines[pos].line, 'unexpected indentation');
    depth--;
    return out;
  }

  if (!lines.length) return {};
  const result = block(lines[0].indent);
  if (pos < lines.length) fail(lines[pos].line, 'this line does not fit the indentation above it');
  return result;
}

/**
 * Load and parse a YAML or JSON file.
 * @param {string} filePath
 * @returns {object}
 */
export async function loadFile(filePath) {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const abs = resolve(filePath);
  const text = readFileSync(abs, 'utf-8');
  if (filePath.endsWith('.json')) return JSON.parse(text);
  return parseYaml(text);
}

/**
 * Load a file that has to hold at least one field. An empty file, a list or a
 * single value is an error, so that no script reports on a document that is not there.
 */
export async function loadDocument(filePath, anyOf) {
  const doc = await loadFile(filePath);
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !Object.keys(doc).length) {
    throw new Error(`${filePath} holds no fields`);
  }
  if (anyOf && !anyOf.some((key) => key in doc)) {
    throw new Error(`${filePath} has none of these fields: ${anyOf.join(', ')}`);
  }
  return doc;
}
