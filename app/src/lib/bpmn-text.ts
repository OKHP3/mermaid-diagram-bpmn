/**
 * Text measurement and wrapping, with no DOM.
 *
 * The Mermaid adapter passes the host's measurer. The workbench and tests use
 * `approximateWidth`, a table of Arial/Helvetica/Arimo advance widths, so a
 * layout is the same on every machine.
 */

/** Without control and direction characters, which a terminal would obey. */
export const printable = (text: string) => text.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ');

/** Width of `text` in pixels at `size` pixels. */
export type Measure = (text: string, size: number, bold?: boolean) => number;

/** Advance widths for ASCII 32 to 126, in thousandths of an em. */
const ADVANCE = (
  '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 ' +
  '556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 ' +
  '1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 ' +
  '667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 ' +
  '333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 ' +
  '556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'
).split(' ').map(Number);

/** Slack for fonts a little wider than the table, such as the workbench's DM Sans. */
const SLACK = 1.06;

export const approximateWidth: Measure = (text, size, bold) => {
  let units = 0;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    // East Asian and emoji glyphs are full width; other non-ASCII text is close to a digit.
    units += ADVANCE[code - 32] ?? (code >= 0x1100 ? 1000 : 600);
  }
  return (units / 1000) * size * SLACK * (bold ? 1.07 : 1);
};

export interface WrappedText {
  lines: string[];
  width: number;
}

/** Splits at written breaks: a newline, `\n`, or `<br>`. */
const hardLines = (text: string): string[] => text.split(/\\n|<br\s*\/?>|\n/i);

/** Breaks a word that is too long for a line: after a hyphen or a slash if that helps, else anywhere. */
function breakWord(word: string, limit: number, width: (s: string) => number): string[] {
  const parts: string[] = [];
  let part = '';
  const add = (text: string) => {
    if (part && width(part + text) > limit) {
      parts.push(part);
      part = '';
    }
    part += text;
  };
  for (const piece of word.match(/[^-/]*[-/]+|[^-/]+/g) ?? []) {
    if (width(piece) <= limit) add(piece);
    else for (const char of piece) add(char);
  }
  if (part) parts.push(part);
  return parts;
}

function greedy(text: string, limit: number, width: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const hard of hardLines(text)) {
    let line = '';
    for (const word of hard.trim().split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (width(joined) <= limit) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      const parts = width(word) > limit ? breakWord(word, limit, width) : [word];
      line = parts.pop() ?? '';
      lines.push(...parts);
    }
    lines.push(line);
  }
  return lines;
}

/** Text width in a monospaced font, whose characters are all 0.6 em wide. */
export const monospaceWidth: Measure = (text, size) => [...text].length * size * 0.6;

/** Width of the widest word: the least room a label needs to stay whole. */
export function longestWord(text: string, size: number, measure: Measure, bold = false): number {
  return Math.max(0, ...hardLines(text).flatMap(line => line.trim().split(/\s+/)).map(word => measure(word, size, bold)));
}

/**
 * Wraps `text` at `limit` pixels, then narrows the limit while the line count
 * stays the same, so centered labels come out balanced. Nothing is truncated.
 */
export function wrapText(text: string, limit: number, size: number, measure: Measure, bold = false): WrappedText {
  const width = (s: string) => measure(s, size, bold);
  const widest = (lines: string[]) => Math.max(0, ...lines.map(width));
  if (!text.trim()) return { lines: [], width: 0 };
  let best = greedy(text, limit, width);
  if (best.length > 1) {
    // Never narrower than the longest word, or balancing would break it.
    const word = longestWord(text, size, measure, bold);
    let low = Math.min(limit, Math.max(limit / 2, word));
    let high = limit;
    const tight = greedy(text, low, width);
    if (tight.length === best.length) { best = tight; high = low; }
    for (let step = 0; step < 6; step++) {
      const middle = (low + high) / 2;
      const lines = greedy(text, middle, width);
      if (lines.length === best.length && widest(lines) <= middle) {
        best = lines;
        high = middle;
      } else {
        low = middle;
      }
    }
  }
  return { lines: best, width: widest(best) };
}
