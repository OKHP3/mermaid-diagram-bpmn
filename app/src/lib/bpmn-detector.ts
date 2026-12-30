/** The diagram id that `mermaid.detectType()` returns, and the first word of a diagram. */
export const DETECTOR_KEY = 'process-map';

/**
 * The first word until 0.3.0. It is still read, but Mermaid's own BPMN diagram is
 * proposed with it, and Mermaid asks its own diagrams first (DEC-039).
 */
export const OLD_KEYWORD = 'bpmn-beta';

/** The header statement: either word, a direction, a comment. Group 1 is the word, group 2 the direction. */
export const HEADER = /^(process-map|bpmn-beta)(?:\s+(LR|RL|TB|TD|BT))?\s*(?:%%.*)?$/s;

/** The same text with the new first word, where the old one starts it. Every other character stays as it is. */
export function withNewKeyword(text: string): string {
  let at = /^\s*---\s*[\r\n][\s\S]*?[\r\n]\s*---\s*(?:[\r\n]|$)/.exec(text)?.[0].length ?? 0;
  // Blank space, directives and comments can stand before the keyword.
  for (const before = /\s+|%%\{[\s\S]*?\}%%|%%[^\r\n]*/y; ; at = before.lastIndex) {
    before.lastIndex = at;
    if (!before.test(text)) break;
  }
  const old = text.startsWith(OLD_KEYWORD, at) && detect(text);
  return old ? text.slice(0, at) + DETECTOR_KEY + text.slice(at + OLD_KEYWORD.length) : text;
}

/** A line that starts with either word, anywhere in a text. */
export const HEADER_LINE = /^[ \t]*(?:process-map|bpmn-beta)(?![\w-])/m;

/**
 * Whether `text` is a diagram of this plugin: its first statement is a keyword,
 * with an optional direction after it. Front matter, directives and comments
 * before it are skipped.
 */
export function detect(text: string, _config?: Readonly<Record<string, unknown>>): boolean {
  const body = text
    .replace(/^\s*---\s*[\r\n][\s\S]*?[\r\n]\s*---\s*(?:[\r\n]|$)/, '')
    .replace(/%%\{[\s\S]*?\}%%/g, '');
  const first = body.split(/\r\n?|\n/).map(line => line.trim()).find(line => line && !line.startsWith('%%'));
  return first !== undefined && HEADER.test(first);
}
