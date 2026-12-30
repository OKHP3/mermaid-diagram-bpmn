/**
 * xml.ts
 *
 * A small strict XML reader for BPMN files. No dependency, no network, no file access.
 *
 * A BPMN file comes from somebody else, so the reader refuses what it does not need: a document
 * type (the way in for entity attacks), entities beyond XML's own five, and files that are too
 * big or too deep. Malformed XML is an error with a line, never a guess.
 */

export interface XmlElement {
  /** Namespace address, or '' when there is none. */
  ns: string;
  /** Name without its prefix. */
  name: string;
  /** Attributes without a namespace by name, others as `{namespace}name`. */
  attrs: Map<string, string>;
  children: XmlElement[];
  /** The character data directly inside, in one string. */
  text: string;
  /** How much of the outer element's text comes before this element. */
  offset: number;
  line: number;
}

export class XmlError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(`Line ${line}: ${message}`);
    this.name = 'XmlError';
  }
}

const MAX_DEPTH = 200;
const MAX_ELEMENTS = 500_000;
const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const NAME = /[\p{L}_:][\p{L}\p{M}\p{N}_:.\-\u00b7]*/uy;
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

const legal = (code: number) =>
  code === 9 ||
  code === 10 ||
  code === 13 ||
  (code >= 32 && code <= 0xd7ff) ||
  (code >= 0xe000 && code <= 0xfffd) ||
  (code >= 0x10000 && code <= 0x10ffff);

/** Bytes to text, by the byte order mark or the encoding the file declares. */
export function decodeXml(bytes: Uint8Array): string {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b)
    throw new XmlError(
      'This is a zip archive, not BPMN XML. Export the model as "BPMN 2.0 XML" from the tool that made it.',
      1,
    );
  const mark =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : undefined;
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  const declared = /^(?:\u00ef\u00bb\u00bf)?\s*<\?xml[^>]*?encoding\s*=\s*["']([\w.:-]+)["']/.exec(head)?.[1];
  // A file that says UTF-16 in single bytes was saved again by something else.
  const name = mark ?? (declared && !/^utf-?16/i.test(declared) ? declared : 'utf-8');
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(name, { fatal: true });
  } catch {
    throw new XmlError(`This file uses the encoding "${name}", which cannot be read here.`, 1);
  }
  try {
    return decoder.decode(bytes);
  } catch {
    throw new XmlError(`This file says it is ${name}, but some of its bytes are not.`, 1);
  }
}

export function parseXml(source: string): XmlElement {
  const text = source.replace(/^\ufeff/, '');
  let at = 0;
  let count = 0;
  const lineAt = (index: number) => {
    let line = 1;
    for (let i = text.indexOf('\n'); i >= 0 && i < index; i = text.indexOf('\n', i + 1)) line++;
    return line;
  };
  const fail = (message: string, index = at): never => {
    throw new XmlError(message, lineAt(index));
  };
  const until = (end: string, what: string) => {
    const stop = text.indexOf(end, at);
    if (stop < 0) fail(`${what} is never closed.`);
    const found = text.slice(at, stop);
    at = stop + end.length;
    return found;
  };
  const space = () => {
    while (at < text.length && /[ \t\r\n]/.test(text[at])) at++;
  };
  const name = () => {
    NAME.lastIndex = at;
    const found = NAME.exec(text);
    if (!found) return fail('A name is missing here.');
    at += found[0].length;
    return found[0];
  };
  const check = (raw: string, start: number) => {
    // eslint-disable-next-line no-control-regex
    const bad = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.exec(raw);
    if (bad) fail('A control character is not allowed in XML.', start + bad.index);
  };
  const entities = (raw: string, start: number) => {
    check(raw, start);
    return raw.replace(/&([^;&\s]{0,32};?)/g, (whole, body: string, offset: number) => {
      const inner = body.endsWith(';') ? body.slice(0, -1) : undefined;
      if (inner !== undefined && Object.hasOwn(NAMED, inner)) return NAMED[inner];
      const number = inner === undefined ? null : /^#(?:x([0-9a-f]{1,6})|(\d{1,7}))$/i.exec(inner);
      const code = number ? parseInt(number[1] ?? number[2], number[1] ? 16 : 10) : -1;
      if (!legal(code)) fail(`"${whole}" is not a character reference that XML allows.`, start + offset);
      return String.fromCodePoint(code);
    });
  };

  const stack: { element: XmlElement; tag: string; scope: Map<string, string> }[] = [];
  let root: XmlElement | undefined;
  // Kept aside so the line of an element costs one pass over the text, not one each.
  let lineIndex = 0;
  let line = 1;
  const advance = (index: number) => {
    for (let i = text.indexOf('\n', lineIndex); i >= 0 && i < index; i = text.indexOf('\n', i + 1)) line++;
    lineIndex = index;
    return line;
  };

  while (at < text.length) {
    if (text[at] !== '<') {
      const start = at;
      const next = text.indexOf('<', at);
      at = next < 0 ? text.length : next;
      const raw = text.slice(start, at);
      const top = stack[stack.length - 1];
      if (top) top.element.text += entities(raw, start).replace(/\r\n?/g, '\n');
      else if (raw.trim()) fail('There is text outside the outer element.', start);
      continue;
    }
    if (text.startsWith('<!--', at)) {
      at += 4;
      until('-->', 'A comment');
      continue;
    }
    if (text.startsWith('<?', at)) {
      at += 2;
      until('?>', 'An instruction');
      continue;
    }
    if (text.startsWith('<![CDATA[', at)) {
      if (!stack.length) fail('There is text outside the outer element.');
      const start = (at += 9);
      const raw = until(']]>', 'A CDATA section');
      check(raw, start);
      stack[stack.length - 1].element.text += raw.replace(/\r\n?/g, '\n');
      continue;
    }
    if (text.startsWith('<!', at))
      fail(
        'This file has a document type declaration. BPMN files do not need one, and it can hide an attack, so it is not read.',
      );
    if (text.startsWith('</', at)) {
      const start = at;
      at += 2;
      const tag = name();
      space();
      if (text[at] !== '>') fail(`</${tag} is not closed.`);
      at++;
      const top = stack.pop();
      if (!top || top.tag !== tag)
        fail(
          top
            ? `</${tag}> closes <${top.tag}>, which was opened on line ${top.element.line}.`
            : `</${tag}> closes nothing.`,
          start,
        );
      continue;
    }

    const start = at++;
    if (root && !stack.length) fail('A document has one outer element.', start);
    const tag = name();
    const written = new Map<string, string>();
    let empty = false;
    for (;;) {
      const before = at;
      space();
      if (text.startsWith('/>', at)) {
        at += 2;
        empty = true;
        break;
      }
      if (text[at] === '>') {
        at++;
        break;
      }
      if (at >= text.length) fail(`<${tag} is never closed.`, start);
      if (before === at) fail(`A space is missing in <${tag}>.`);
      const key = name();
      space();
      if (text[at] !== '=') fail(`The attribute ${key} has no value.`);
      at++;
      space();
      const quote = text[at];
      if (quote !== '"' && quote !== "'") fail(`The value of ${key} has no quotes.`);
      const from = ++at;
      const raw = until(quote, `The value of ${key}`);
      if (raw.includes('<')) fail(`The value of ${key} holds a <.`, from);
      if (written.has(key)) fail(`<${tag}> has two attributes ${key}.`, from);
      // A line break as such is a space in a value; one written as &#10; stays.
      written.set(key, entities(raw.replace(/\r\n|[\t\r\n]/g, ' '), from));
    }
    if (++count > MAX_ELEMENTS) fail('This file has more elements than any process needs.', start);
    if (stack.length >= MAX_DEPTH) fail('This file is nested too deep.', start);

    const outer = stack[stack.length - 1];
    let scope =
      outer?.scope ??
      new Map([
        ['xml', XML_NS],
        ['', ''],
      ]);
    for (const [key, value] of written) {
      const prefix = key === 'xmlns' ? '' : key.startsWith('xmlns:') ? key.slice(6) : undefined;
      if (prefix === undefined) continue;
      if (scope === outer?.scope || !outer) scope = new Map(scope);
      scope.set(prefix, value);
    }
    const resolve = (full: string, attribute: boolean): [string, string] => {
      const colon = full.indexOf(':');
      if (colon < 0) return [attribute ? '' : scope.get('')!, full];
      const ns = scope.get(full.slice(0, colon));
      if (ns === undefined) return fail(`The prefix of ${full} is never declared.`, start);
      return [ns, full.slice(colon + 1)];
    };
    const [ns, local] = resolve(tag, false);
    const attrs = new Map<string, string>();
    for (const [key, value] of written) {
      if (key === 'xmlns' || key.startsWith('xmlns:')) continue;
      const [space, own] = resolve(key, true);
      attrs.set(space ? `{${space}}${own}` : own, value);
    }
    const element: XmlElement = {
      ns,
      name: local,
      attrs,
      children: [],
      text: '',
      offset: outer?.element.text.length ?? 0,
      line: advance(start),
    };
    if (outer) outer.element.children.push(element);
    else root = element;
    if (!empty) stack.push({ element, tag, scope });
  }
  if (stack.length) fail(`<${stack[stack.length - 1].tag}> is never closed.`, text.length);
  return root ?? fail('This file is empty.');
}

/** Elements of formatted text that start on a line of their own. */
const BLOCK = /^(p|div|br|hr|li|ul|ol|dl|dt|dd|tr|table|h[1-6]|pre|blockquote)$/i;

/** All words inside an element in reading order, for text that carries markup such as HTML. */
export function allText(element: XmlElement): string {
  if (!element.children.length) return element.text.trim();
  const read = (el: XmlElement): string => {
    let out = '';
    let from = 0;
    for (const child of el.children) {
      const inner = /^(style|script)$/i.test(child.name) ? '' : read(child);
      const separator = BLOCK.test(child.name) ? '\n' : /^(td|th)$/i.test(child.name) ? ' ' : '';
      out += el.text.slice(from, child.offset) + separator + inner + separator;
      from = child.offset;
    }
    return out + el.text.slice(from);
  };
  return read(element)
    .split('\n')
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Text for an attribute or an element. Characters that XML has no place for are left out. */
export function escapeXml(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (!legal(code)) continue;
    out +=
      char === '&'
        ? '&amp;'
        : char === '<'
          ? '&lt;'
          : char === '>'
            ? '&gt;'
            : char === '"'
              ? '&quot;'
              : code === 10
                ? '&#10;'
                : code === 13
                  ? '&#13;'
                  : code === 9
                    ? '&#9;'
                    : char;
  }
  return out;
}
