/**
 * bpmn-parser.ts
 *
 * Reads process-map text into a `BpmnDb`.
 *
 * The rule that shapes this file: every line is either understood or reported.
 * A process diagram that silently loses a step is worse than one that does not
 * draw, so an unrecognized line is an error with a position and, where one is
 * likely, the correction. Parsing continues after an error, so an author sees
 * every problem at once.
 *
 * Two spellings of the same keyword are in use: this project's (`task:user t1`,
 * braces, `~~>`) and the one proposed for Mermaid core in issue #8160
 * (`user task t1`, indentation, `-.->`). Both are read. See DEC-027.
 */

import { BpmnDb, isActivity, isStep } from './bpmn-db';
import type { BpmnFlow, BpmnNode, BpmnView, EventTrigger } from './bpmn-db';
import { DETECTOR_KEY, HEADER, OLD_KEYWORD } from './bpmn-detector';
import { ParseError } from './bpmn-error';
import type { ParseErrorCode } from './bpmn-error';
import { LINK_TARGETS, safeHref } from './bpmn-links';
import type { BpmnLink, LinkTarget } from './bpmn-links';
export { BpmnDb } from './bpmn-db';
export { ParseError } from './bpmn-error';
export type { ParseErrorCode } from './bpmn-error';
export type { BpmnNode, BpmnFlow, BpmnPool, BpmnLane, BpmnGroup, BpmnView, EventTrigger } from './bpmn-db';

// ── Vocabulary ────────────────────────────────────────────────────────────────

type Position = 'start' | 'intermediate' | 'throw' | 'boundary' | 'end';

/** Which positions draw each trigger (BPMN 2.0.2, table 10.93). */
export const EVENT_TRIGGERS: Readonly<Record<EventTrigger, readonly Position[]>> = {
  message: ['start', 'intermediate', 'throw', 'boundary', 'end'],
  timer: ['start', 'intermediate', 'boundary'],
  conditional: ['start', 'intermediate', 'boundary'],
  signal: ['start', 'intermediate', 'throw', 'boundary', 'end'],
  error: ['boundary', 'end'],
  escalation: ['throw', 'boundary', 'end'],
  link: ['intermediate', 'throw'],
  terminate: ['end'],
  cancel: ['boundary', 'end'],
  compensation: ['throw', 'boundary', 'end'],
  multiple: ['start', 'intermediate', 'throw', 'boundary', 'end'],
  'parallel-multiple': ['start', 'intermediate', 'boundary'],
};

/** Boundary events that always end, or never touch, their activity (BPMN 2.0.2, table 10.90). */
const ALWAYS_SOLID: ReadonlySet<string> = new Set(['error', 'cancel', 'compensation']);

export const TASK_TYPES = ['user', 'service', 'script', 'send', 'receive', 'manual', 'rule'] as const;
/** What a call can run instead of a process (BPMN 2.0.2, 10.3.7). */
export const GLOBAL_TASK_TYPES = ['task', 'user', 'manual', 'script', 'rule'] as const;
/** Words after the label of an activity, drawn at its lower edge. */
export const ACTIVITY_MARKERS = ['loop', 'parallel', 'sequential', 'compensation'] as const;
export const DATA_ROLES = ['input', 'output', 'collection'] as const;

const TASK_ALIASES: Readonly<Record<string, string>> = {
  businessrule: 'rule', 'business-rule': 'rule', business_rule: 'rule',
};

type Declares =
  | { block: 'pool' | 'lane' | 'group' }
  | { kind: 'event'; at: Position }
  | { kind: Exclude<BpmnNode['kind'], 'event'>; subtype?: string };

/** Every word that can start a declaration. */
export const KEYWORDS: Readonly<Record<string, Declares>> = {
  pool: { block: 'pool' }, lane: { block: 'lane' }, group: { block: 'group' },
  start: { kind: 'event', at: 'start' }, end: { kind: 'event', at: 'end' },
  intermediate: { kind: 'event', at: 'intermediate' }, throw: { kind: 'event', at: 'throw' },
  boundary: { kind: 'event', at: 'boundary' },
  task: { kind: 'task' }, subprocess: { kind: 'subprocess' }, call: { kind: 'call' },
  xor: { kind: 'gateway', subtype: 'xor' }, and: { kind: 'gateway', subtype: 'and' },
  or: { kind: 'gateway', subtype: 'or' }, 'event-gateway': { kind: 'gateway', subtype: 'event' },
  complex: { kind: 'gateway', subtype: 'complex' },
  note: { kind: 'note' }, data: { kind: 'data' }, store: { kind: 'store' },
  'data-input': { kind: 'data', subtype: 'input' }, 'data-output': { kind: 'data', subtype: 'output' },
  'data-collection': { kind: 'data', subtype: 'collection' }, 'data-store': { kind: 'store' },
};
const lookup = (word: string) => (Object.hasOwn(KEYWORDS, word) ? KEYWORDS[word] : undefined);

/** Words people reach for from other notations, and what to write instead. */
const HINTS: Readonly<Record<string, string>> = {
  gateway: 'xor (exclusive), and (parallel) or or (inclusive)', exclusive: 'xor', decision: 'xor', parallel: 'and', inclusive: 'or', fork: 'and', join: 'and',
  activity: 'task', process: 'subprocess', step: 'task', usertask: 'task:user', servicetask: 'task:service',
  event: 'start, intermediate or end', catch: 'intermediate', annotation: 'note', participant: 'pool', actor: 'pool',
  swimlane: 'lane', database: 'store', document: 'data', stop: 'end', finish: 'end', begin: 'start', link: 'click', href: 'click', url: 'click',
};

// ── Results ───────────────────────────────────────────────────────────────────

/** A problem in the source. Offsets are UTF-16 positions in the text given to the parser. */
export interface SourceIssue {
  severity: 'error' | 'warning';
  code: ParseErrorCode;
  message: string;
  line: number;
  start: number;
  end: number;
}

export type TokenKind = 'keyword' | 'type' | 'id' | 'label' | 'operator' | 'brace' | 'text' | 'comment' | 'invalid';
export interface SourceToken { kind: TokenKind; start: number; end: number }

/** An id where it is written, for editors: definitions, references and rename. */
export interface SourceSymbol {
  name: string;
  kind: 'node' | 'pool' | 'lane' | 'group';
  role: 'def' | 'ref';
  start: number;
  end: number;
}

export interface SourceBlock { id: string; type: string; start: number; end: number }

export interface ParsedSource {
  db: BpmnDb;
  issues: SourceIssue[];
  tokens: SourceToken[];
  symbols: SourceSymbol[];
  /** Source span of every statement, by element or flow id. A block spans to its close. */
  spans: SourceBlock[];
}

// ── Lexing one line ───────────────────────────────────────────────────────────

type FlowKind = 'sequence' | 'default' | 'message' | 'association' | 'directed';
interface Piece { text: string; start: number; end: number }
type Lexeme = Piece & (
  | { type: 'word' | 'open' | 'close' | 'colon' | 'junk' }
  | { type: 'label'; closed: boolean; bare?: boolean }
  | { type: 'flow'; flow: FlowKind; label?: Piece }
);

/** Letters of any script with their combining marks and joiners, digits and `_`. */
const PART = '[\\p{L}\\p{N}_][\\p{L}\\p{M}\\p{N}_\\u200c\\u200d]*';
/** Pattern of an id or keyword: such parts, with a hyphen only between them. */
export const WORD_PATTERN = `${PART}(?:-${PART})*`;
const WORD = new RegExp(WORD_PATTERN, 'uy');
/** An id, its `@{ ... }`, and the rest of the line. */
const VIEW = new RegExp(`^(${WORD_PATTERN})(@\\{[^}]*\\}?)(.*)$`, 'su');
const OPERATORS: readonly (readonly [RegExp, FlowKind])[] = [
  [/-\.+->/y, 'message'],
  [/~~+>/y, 'message'],
  [/==+>/y, 'default'],
  [/--+>/y, 'sequence'],
  [/\.\.+>/y, 'directed'],
  [/---+(?![->])/y, 'association'],
  [/\.\.\.+/y, 'association'],
];
const LABELED_FLOW = /--\s+(\S.*?)\s+--+>/sy;
const FRONT_MATTER_END = /^---$/;
const DIRECTIVE_END = /\}%%/;
const QUOTES: Readonly<Record<string, string>> = { '"': '"', "'": "'", '\u201c': '\u201d', '\u201d': '\u201d', '\u2018': '\u2019', '\u2019': '\u2019' };
/** An arrow in a label that has no quotes is the next flow, not text. */
const ARROW = /--+>|==+>|~~+>|\.\.+>|-\.+->|---/;

function at(pattern: RegExp, text: string, index: number): RegExpExecArray | null {
  pattern.lastIndex = index;
  return pattern.exec(text);
}

const unquote = (piece: Piece): Piece => {
  const quoted = /^(["'\u2018\u201c])(.*)(["'\u2019\u201d])$/s.exec(piece.text);
  return quoted ? { ...piece, text: quoted[2] } : piece;
};

/** Mermaid's `#quot;` style entities, so a label can hold a double quote. */
const decode = (text: string) => text
  .replace(/\\(["'])/g, '$1')
  .replace(/[#&](quot|amp|lt|gt|apos|\d{1,6});/g, (whole, name: string) => {
    const named: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'" };
    const code = Number(name);
    return named[name] ?? (code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : whole);
  });

/** The quoted label that starts at `i`. An apostrophe inside a word does not end it. */
function quotedLabel(text: string, i: number, base: number): Lexeme & { type: 'label' } {
  const closing = QUOTES[text[i]];
  let end = i + 1;
  while (end < text.length) {
    const char = text[end];
    if ((char === closing || (closing === '\u201d' && char === '"'))
      && !((closing === "'" || closing === '\u2019') && /^[\p{L}\p{N}]/u.test(text.slice(end + 1)))) break;
    end += char === '\\' ? 2 : 1;
  }
  const closed = end < text.length;
  const stop = Math.min(text.length, closed ? end + 1 : end);
  return { type: 'label', text: decode(text.slice(i + 1, closed ? end : text.length)), closed, start: base + i, end: base + stop };
}

function lexLine(text: string, base: number, tokens: SourceToken[]): Lexeme[] {
  const out: Lexeme[] = [];
  const push = (lexeme: Lexeme) => out.push(lexeme);
  const lastArrow = text.lastIndexOf('-->');
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (/\s/.test(char)) { i++; continue; }
    if (text.startsWith('%%', i)) {
      tokens.push({ kind: 'comment', start: base + i, end: base + text.length });
      break;
    }
    if (QUOTES[char]) {
      push(quotedLabel(text, i, base));
      i = out[out.length - 1].end - base;
      continue;
    }
    const word = at(WORD, text, i);
    if (word) {
      push({ type: 'word', text: word[0], start: base + i, end: base + i + word[0].length });
      i += word[0].length;
      continue;
    }
    if (char === '{' || char === '}') {
      push({ type: char === '{' ? 'open' : 'close', text: char, start: base + i, end: base + i + 1 });
      i++;
      continue;
    }
    if (char === ':') {
      push({ type: 'colon', text: char, start: base + i, end: base + i + 1 });
      i++;
      // After a flow comes its label. Without quotes it takes the rest of the line.
      if (out.some(lexeme => lexeme.type === 'flow')) {
        const start = i + /^\s*/.exec(text.slice(i))![0].length;
        if (QUOTES[text[start]]) { i = start; continue; }
        const comment = text.indexOf('%%', start);
        const words = (comment < 0 ? text.slice(start) : text.slice(start, comment)).trimEnd();
        if (words) push({ type: 'label', text: decode(words), closed: true, bare: true, start: base + start, end: base + start + words.length });
        if (comment >= 0) tokens.push({ kind: 'comment', start: base + comment, end: base + text.length });
        break;
      }
      continue;
    }
    const labeled = i < lastArrow ? at(LABELED_FLOW, text, i) : null;
    if (labeled) {
      const labelStart = i + labeled[0].indexOf(labeled[1], 2);
      const label = unquote({ text: labeled[1], start: base + labelStart, end: base + labelStart + labeled[1].length });
      push({ type: 'flow', flow: 'sequence', text: labeled[0], start: base + i, end: base + i + labeled[0].length, label: { ...label, text: decode(label.text) } });
      i += labeled[0].length;
      continue;
    }
    const operator = OPERATORS.flatMap(([pattern, flow]) => {
      const match = at(pattern, text, i);
      return match ? [{ text: match[0], flow }] : [];
    })[0];
    if (operator) {
      const start = i;
      i += operator.text.length;
      const pipe = at(/\s*\|([^|]*)\|/y, text, i);
      let label: Piece | undefined;
      if (pipe) {
        const from = base + i + pipe[0].indexOf('|') + 1;
        const raw = unquote({ text: pipe[1].trim(), start: from, end: from + pipe[1].length });
        label = { ...raw, text: decode(raw.text) };
        i += pipe[0].length;
      }
      push({ type: 'flow', flow: operator.flow, text: operator.text, start: base + start, end: base + i, label });
      continue;
    }
    const junk = at(/[^\s\w"'{}:]+|./suy, text, i)!;
    push({ type: 'junk', text: junk[0], start: base + i, end: base + i + junk[0].length });
    i += junk[0].length;
  }
  return out;
}

// ── Suggestions ───────────────────────────────────────────────────────────────

/** Edits between two words. Swapping two neighboring letters counts as one. */
function distance(a: string, b: string): number {
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(rows[i - 1][j] + 1, row[j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1);
    }
    rows.push(row);
  }
  return rows[a.length][b.length];
}

/** The candidate closest to `word`, when it is close enough to be a typo. */
export function closest(word: string, candidates: Iterable<string>): string | undefined {
  const typed = word.toLowerCase();
  let best: string | undefined;
  let score = Math.max(1, Math.floor(typed.length / 3)) + 1;
  for (const candidate of candidates) {
    const d = distance(typed, candidate.toLowerCase());
    if (d < score) { best = candidate; score = d; }
  }
  return best;
}

const withArticle = (word: string) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
const oneOf = (words: readonly string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;

// ── Parser ────────────────────────────────────────────────────────────────────

/** The depth of a line, counted with one column for a tab and with eight. */
interface Depth { indent: number; wide: number }

interface Context extends Depth {
  /** A call with contents is a `subprocess` here: both hold a flow of their own. */
  type: 'pool' | 'lane' | 'group' | 'subprocess';
  /** The keyword that opened it. */
  word: string;
  id: string;
  /** Closed by `}`. Without it, the block ends where the indentation does. */
  braces: boolean;
  line: number;
  open: Piece;
  span: SourceBlock;
}

/** The spaces in this and in generated ids keep them apart from anything an author can write. */
const IMPLICIT_POOL = 'no pool';
const MAX_NESTING = 20;

/** Reads the whole text. Never throws: every problem is in `issues`. */
export function parseSource(source: string): ParsedSource {
  const db = new BpmnDb();
  const issues: SourceIssue[] = [];
  const tokens: SourceToken[] = [];
  const symbols: SourceSymbol[] = [];
  const spans: SourceBlock[] = [];
  const stack: Context[] = [];
  /** Activities a following, deeper line may attach a boundary event to. */
  let hosts: ({ id: string; line: number } & Depth)[] = [];
  /** The same, before the current line closed any of them. */
  let nearby = hosts;
  const declared = new Map<string, number>();
  const counters = new Map<string, number>();
  const boundaries: { node: BpmnNode; host?: Lexeme; line: number; at: Piece }[] = [];
  /** Groups to look into at the end, when it is clear what they hold. */
  let groupLines: { id: string; at: Piece; line: number }[] = [];
  /** `id@{ view: ... }` lines, to look into at the end, when it is clear what has contents. */
  const viewLines: { id: string; view: BpmnView; at: Piece; line: number }[] = [];
  /** `click id href "..."` lines, to look into at the end, when every id is known. */
  const linkLines: { id: string; link?: BpmnLink; at: Piece; line: number }[] = [];
  let flows = 0;
  let headerSeen = false;
  let headerMissing = false;
  let line = 0;
  /** `indent` of the current line with a tab as eight columns. */
  let wide = 0;
  const unclear = new Set<number>();

  const report = (code: ParseErrorCode, message: string, span: { start: number; end: number }, severity: SourceIssue['severity'] = 'error', on = line) =>
    issues.push({ severity, code, message, line: on, start: span.start, end: span.end });
  const paint = (kind: TokenKind, span?: { start: number; end: number }) => {
    if (span) tokens.push({ kind, start: span.start, end: span.end });
  };
  const inside = (type: Context['type']) => stack.findLast(context => context.type === type);
  const close = (context: Context, end: number) => { context.span.end = Math.max(context.span.end, end); };

  /** Records an id, or reports the clash and returns false. */
  function claim(space: string, piece: Piece, kind: SourceSymbol['kind']): boolean {
    const key = `${space}\0${piece.text}`;
    const first = declared.get(key);
    symbols.push({ name: piece.text, kind, role: 'def', start: piece.start, end: piece.end });
    paint('id', piece);
    if (first !== undefined) {
      report('DUPLICATE_ID', `The id "${piece.text}" is already used on line ${first}. Ids must be unique.`, piece);
      return false;
    }
    declared.set(key, line);
    return true;
  }

  function generatedId(keyword: string): string {
    const n = (counters.get(keyword) ?? 0) + 1;
    counters.set(keyword, n);
    return `${keyword} ${n}`;
  }

  function flowStatement(items: Lexeme[], span: Piece) {
    const colon = items.findIndex(item => item.type === 'colon');
    const chain = colon < 0 ? items : items.slice(0, colon);
    const suffix = colon < 0 ? undefined : items[colon + 1];
    if (colon >= 0 && !suffix) {
      report('INVALID_FLOW', 'Write the label after the colon, for example: g1 --> t1: "yes".', items[colon]);
    }
    if (suffix?.type === 'label') paint('label', suffix);
    if (chain.length < 2 || chain[0].type === 'flow') {
      report('INVALID_FLOW', flowAdvice(chain, chain[0]), chain[0] ?? items[0]);
      return;
    }
    if (suffix?.type === 'label') {
      const rest = items.slice(colon + 2);
      if (!suffix.closed) report('UNTERMINATED_LABEL', 'This label has no closing quote.', suffix);
      else if ((suffix.bare && ARROW.test(suffix.text)) || rest.some(item => item.type === 'flow')) {
        report('INVALID_FLOW', `A label ends its flow. Write the next flow on a new line.${suffix.bare ? ' If the arrow is part of the label, put the label in double quotes.' : ''}`,
          rest[0] ?? suffix);
      } else if (rest.length) {
        const extra = { start: rest[0].start, end: rest[rest.length - 1].end };
        report('UNEXPECTED_TEXT', `Unexpected text after this label: ${source.slice(extra.start, extra.end)}`, extra);
      }
    }
    const hops: { from: Lexeme; op: Lexeme & { type: 'flow' }; to: Lexeme }[] = [];
    for (let i = 1; i < chain.length; i += 2) {
      const [from, op, to] = [chain[i - 1], chain[i], chain[i + 1]];
      if (from?.type !== 'word' || op.type !== 'flow' || to?.type !== 'word') {
        const wrong = op.type !== 'flow' ? op : from?.type !== 'word' ? from : to ?? op;
        report('INVALID_FLOW', flowAdvice(chain, wrong), wrong ?? span);
        return;
      }
      hops.push({ from, op, to });
    }
    hops.forEach(({ from, op, to }, index) => {
      for (const end of index ? [to] : [from, to]) {
        paint('id', end);
        symbols.push({ name: end.text, kind: 'node', role: 'ref', start: end.start, end: end.end });
      }
      paint('operator', op);
      const last = index === hops.length - 1;
      if (last && op.label?.text && suffix?.type === 'label' && suffix.text) report('INVALID_FLOW', 'This flow has two labels. Keep one.', suffix);
      const label = op.label?.text || (last && suffix?.type === 'label' ? suffix.text : undefined);
      const kind: BpmnFlow['kind'] = op.flow === 'directed' ? 'association'
        : op.flow === 'sequence' && label ? 'conditional' : op.flow;
      if (kind === 'message' && stack.some(context => context.braces)) {
        report('MESSAGE_FLOW_INSIDE_BLOCK',
          'Message flows (~~>) must be declared at the top level, not inside a pool or lane block.', op);
        return;
      }
      const flow: BpmnFlow = { id: `f${++flows}`, source: from.text, target: to.text, kind, sourceLine: line };
      if (label) flow.label = label;
      if (op.flow === 'directed') flow.directed = true;
      db.addFlow(flow);
      spans.push({ id: flow.id, type: flow.kind, start: span.start, end: span.end });
    });
  }

  function flowAdvice(chain: Lexeme[], wrong: Lexeme | undefined): string {
    const before = wrong && chain[chain.indexOf(wrong) - 1];
    if (before?.type === 'word' && /^[[({]/.test(wrong!.text)) return `Declare ${before.text} on its own line, for example: task ${before.text} "Label". Then connect the ids.`;
    if (wrong?.type === 'label') return 'Flows connect ids, not labels. Declare the element first, then use its id here.';
    if (wrong?.type === 'junk') return `"${wrong.text}" is not a flow operator. Use --> for sequence, ==> for default, ~~> for message or --- for association.`;
    if (wrong?.type === 'flow') return `This flow has no ${chain[0] === wrong ? 'source' : 'target'}. Write: source --> target.`;
    if (wrong?.type === 'word') return 'Write one flow per arrow: source --> target.';
    return 'Write a flow as: source --> target, with an optional label: source --> target: "label".';
  }

  /** The words of a title or description line from `start`, without a comment at its end. */
  const nameOf = (body: string, start: number, span: Piece): string => {
    const value = body.slice(start);
    const comment = value.search(/(?<!\S)%%/);
    const words = (comment < 0 ? value : value.slice(0, comment)).trimEnd();
    if (words) paint('text', { start: span.start + start, end: span.start + start + words.length });
    if (comment >= 0) paint('comment', { start: span.start + start + comment, end: span.end });
    return words;
  };
  /** A second title or description replaces the first, which the author should know. */
  function once(name: string, at: Piece) {
    const first = declared.get(`line\0${name}`);
    if (first !== undefined) report('REPEATED_LINE', `This replaces the ${name} on line ${first}.`, at, 'warning');
    declared.set(`line\0${name}`, line);
  }

  /** Says so when tabs and spaces are mixed in a way that leaves open what a line belongs to. */
  function checkDepth(indent: number, outer: (Depth & { line: number }) | undefined, what: string, at: Piece) {
    if (!outer || (outer.indent < indent) === (outer.wide < wide) || unclear.has(outer.line)) return;
    unclear.add(outer.line);
    report('MIXED_INDENT', `Tabs and spaces are mixed, so it is not clear whether this belongs to the ${what} on line ${outer.line}. Indent both lines the same way.`, at);
  }

  function openBlock(type: Context['type'], id: string, indent: number, braces: boolean, span: SourceBlock, open: Piece, word: string = type) {
    // Nobody can read a drawing this deep, and the layout works from the inside out.
    if (stack.length === MAX_NESTING) report('NESTED_TOO_DEEP', `Blocks are nested more than ${MAX_NESTING} deep. Give the inner process a diagram of its own.`, open);
    stack.push({ type, word, id, indent, wide, braces, line, open, span });
  }

  function declaration(items: Lexeme[], indent: number, span: Piece) {
    let rest = items;
    let keyword = rest[0];
    let subtype: Lexeme | undefined;
    // `user task t1`: the type may come first, as proposed in #8160.
    if (rest[1]?.type === 'word' && rest[1].text === 'task' && taskType(keyword.text)) {
      subtype = keyword;
      keyword = rest[1];
      rest = rest.slice(2);
    } else {
      rest = rest.slice(1);
      if (rest[0]?.type === 'colon') {
        if (rest[1]?.type !== 'word') {
          report('UNKNOWN_SUBTYPE', `Write a type after the colon, for example: ${keyword.text === 'task' ? 'task:user' : 'start:timer'}.`, rest[0]);
          return;
        }
        subtype = rest[1];
        rest = rest.slice(2);
      }
    }
    const declares = lookup(keyword.text)!;
    paint('keyword', keyword);
    if (subtype) paint('type', subtype);

    // `start message s1 "..."`: the trigger may be a word of its own.
    if ('kind' in declares && declares.kind === 'event' && !subtype && rest[0]?.type === 'word') {
      const word = rest[0].text;
      if (Object.hasOwn(EVENT_TRIGGERS, word) || word === 'none') {
        if (rest[1]?.type === 'word' && rest[1].text !== 'on') {
          paint('type', rest[0]);
          subtype = rest[0];
          rest = rest.slice(1);
        } else if (rest[1]?.type === 'label') {
          report('TRIGGER_READ_AS_ID', `"${word}" is read as this event's id. To give it a ${word} trigger, write ${keyword.text}:${word} followed by an id.`, rest[0], 'warning');
        }
      }
    }

    let id: Piece | undefined;
    if (rest[0]?.type === 'word' && !(rest[0].text === 'on' && rest[1]?.type === 'word')) {
      id = rest[0];
      rest = rest.slice(1);
    }
    let label: Piece | undefined;
    if (rest[0]?.type === 'label') {
      label = rest[0];
      paint('label', rest[0]);
      if (!rest[0].closed) report('UNTERMINATED_LABEL', 'This label has no closing quote.', rest[0]);
      rest = rest.slice(1);
    }
    let host: Lexeme | undefined;
    const boundary = 'kind' in declares && declares.kind === 'event' && declares.at === 'boundary';
    if (boundary && rest[0]?.type === 'word' && rest[0].text === 'on' && rest[1]?.type === 'word') {
      paint('keyword', rest[0]);
      host = rest[1];
      rest = rest.slice(2);
      // `boundary:timer b1 on t1 "2 days"` reads as well as the label-first order.
      if (!label && rest[0]?.type === 'label') {
        label = rest[0];
        paint('label', rest[0]);
        rest = rest.slice(1);
      }
    }
    const nonInterrupting = boundary && rest[0]?.type === 'word' && rest[0].text === 'non-interrupting';
    if (nonInterrupting) { paint('keyword', rest[0]); rest = rest.slice(1); }
    let markers: Lexeme[] = [];
    if ('kind' in declares && isActivity(declares)) {
      const words = rest.findIndex(item => item.type !== 'word');
      const run = words < 0 ? rest : rest.slice(0, words);
      if (run.every(item => (ACTIVITY_MARKERS as readonly string[]).includes(item.text))) {
        markers = run;
        markers.forEach(item => paint('keyword', item));
        rest = rest.slice(run.length);
        if (markers.length && !label && rest[0]?.type === 'label') {
          label = rest[0];
          paint('label', rest[0]);
          rest = rest.slice(1);
        }
      }
    }
    const brace = rest[0]?.type === 'open' ? rest[0] : undefined;
    if (brace) { paint('brace', brace); rest = rest.slice(1); }
    // `pool p "P" { }` on one line.
    const closed = brace && rest[0]?.type === 'close' ? rest[0] : undefined;
    if (closed) { paint('brace', closed); rest = rest.slice(1); }
    if (rest.length) {
      const extra = { start: rest[0].start, end: rest[rest.length - 1].end };
      const words = source.slice(extra.start, extra.end);
      paint('invalid', extra);
      const spaced = !label && id ? rest.findIndex(item => item.type !== 'word') : -1;
      report('UNEXPECTED_TEXT', boundary && /^non\W?interrupting$/i.test(words) ? 'Write it as one word: non-interrupting.'
        // `task check order "Check"`: an id of several words.
        : spaced > 0 && rest[spaced].type === 'label' ? `An id is one word: ${keyword.text} ${[id!, ...rest.slice(0, spaced)].map(word => word.text).join('_')} ${source.slice(rest[spaced].start, extra.end)}`
          : !label && rest[0].type === 'word' ? `Put the label in double quotes: ${keyword.text}${id ? ` ${id.text}` : ''} "${words}".`
            : `Unexpected text after this statement: ${words}`, extra);
    }

    if ('block' in declares) {
      if (subtype) report('UNKNOWN_SUBTYPE', `A ${keyword.text} has no types.`, subtype);
      container(declares.block, id, label, indent, brace, closed, keyword, span);
      return;
    }
    element(declares, keyword, subtype, id, label, host, nonInterrupting, markers, indent, brace, closed, span);
  }

  function container(type: 'pool' | 'lane' | 'group', id: Piece | undefined, label: Piece | undefined, indent: number, brace: Lexeme | undefined, closed: Lexeme | undefined, keyword: Piece, span: Piece) {
    let pool = inside('pool');
    let implicit = false;
    // A sub-process can be divided into lanes of its own, also when it stands in a lane.
    const holder = type === 'lane' ? stack.findLast(context => context.type !== 'group') : undefined;
    const parent = holder?.type === 'subprocess' ? holder : undefined;
    if (parent) {
      pool = undefined;
    } else if (type === 'pool' && stack.length) {
      report('NESTED_POOL', 'A pool cannot be nested inside another block. Pools must be at the top level.', keyword);
    } else if (type === 'lane') {
      if (inside('lane')) report('NESTED_LANE', 'Nested lanes are not supported. Lanes are one level deep.', keyword);
      else if (!pool) {
        if (brace) report('LANE_OUTSIDE_POOL', 'A lane must be inside a pool block or a sub-process: pool p1 "Name" { lane l1 "Role" { ... } }.', keyword);
        else implicit = true;
      }
    }
    // A block on a task is read as a group too, and that one is reported already.
    const around = type === 'lane' ? stack.at(-1) : undefined;
    if (around?.type === 'group' && (parent || ((pool || implicit) && !inside('lane'))) && db.getGroups().some(group => group.id === around.id)) {
      report('LANE_IN_GROUP', 'A group holds elements, not lanes. This lane is drawn outside the group, and the frame goes around what stands in the lane. To group elements of one lane, put the group inside the lane.', keyword, 'warning');
    }
    const name = id?.text ?? generatedId(type);
    const text = label?.text ?? id?.text ?? '';
    if (type === 'group') {
      const outer = stack.findLast(context => context.type === 'group' || context.type === 'subprocess');
      if (outer?.type === 'group') {
        report('NESTED_GROUP', 'A group cannot hold another group. Close the first one before this one.', keyword);
        groupLines = groupLines.filter(group => group.id !== outer.id);
      } else groupLines.push({ id: name, at: keyword, line });
    }
    if (id) claim(type === 'lane' ? `lane:${parent ? `inside ${parent.id}` : pool?.id ?? IMPLICIT_POOL}` : type === 'pool' ? 'pool' : 'node', id, type);
    const block: SourceBlock = { id: name, type, start: span.start, end: closed?.end ?? span.end };
    spans.push(block);
    if (type === 'pool') db.addPool({ id: name, label: text, laneIds: [], sourceLine: line });
    else if (type === 'group') db.addGroup({ id: name, label: text, parentId: inside('subprocess')?.id, sourceLine: line });
    else if (parent) db.addLane({ id: name, label: text, poolId: inside('pool')?.id ?? '', parentId: parent.id, sourceLine: line });
    else {
      if (implicit && !db.getPools().some(p => p.implicit)) {
        db.addPool({ id: IMPLICIT_POOL, label: '', laneIds: [], implicit: true, sourceLine: line });
      }
      const poolId = pool?.id ?? IMPLICIT_POOL;
      db.addLane({ id: name, label: text, poolId, sourceLine: line });
      db.getPools().find(p => p.id === poolId)?.laneIds.push(name);
    }
    if (!closed) openBlock(type, name, indent, !!brace, block, brace ?? keyword);
  }

  function element(declares: Extract<Declares, { kind: string }>, keyword: Piece, subtype: Lexeme | undefined, id: Piece | undefined, label: Piece | undefined, host: Lexeme | undefined, nonInterrupting: boolean, markers: Lexeme[], indent: number, brace: Lexeme | undefined, closed: Lexeme | undefined, span: Piece) {
    const name = id?.text ?? generatedId(keyword.text);
    if (id && !claim('node', id, 'node')) return;
    if (id && lookup(id.text)) report('KEYWORD_AS_ID', `"${id.text}" is a keyword, and here it is read as this element's id. Give the element an id of its own, for example ${id.text}1.`, id, 'warning');
    if (!id) declared.set(`node\0${name}`, line);
    const pool = inside('pool');
    const lane = inside('lane');
    const laneParent = lane && stack.slice(0, stack.indexOf(lane)).findLast(context => context.type !== 'group');
    const laneParentId = laneParent?.type === 'subprocess' ? laneParent.id : undefined;
    // The first lane around the outermost sub-process stands in a pool, written or not.
    const poolLane = stack.slice(0, stack.findIndex(context => context.type === 'subprocess') >>> 0).some(context => context.type === 'lane');
    const node: BpmnNode = {
      id: name, kind: declares.kind, subtype: undefined, position: undefined,
      // An event or gateway needs no name, so its id is not shown in place of one.
      label: label?.text ?? (declares.kind === 'event' || declares.kind === 'gateway' ? '' : id?.text ?? ''),
      laneId: lane?.id, poolId: pool?.id ?? (poolLane ? IMPLICIT_POOL : undefined), sourceLine: line,
    };
    if (laneParentId !== undefined) node.laneParentId = laneParentId;
    const parent = inside('subprocess');
    const group = inside('group');
    if (parent) node.parentId = parent.id;
    if (group) node.groupId = group.id;
    if (declares.kind === 'event') {
      node.position = declares.at === 'throw' || declares.at === 'boundary' ? 'intermediate' : declares.at;
      if (declares.at === 'throw') node.throwing = true;
      if (subtype && subtype.text !== 'none') node.subtype = trigger(subtype, declares.at);
      if (declares.at === 'boundary') {
        if (nonInterrupting) node.nonInterrupting = true;
        if (nonInterrupting && ALWAYS_SOLID.has(node.subtype ?? '')) {
          report('TRIGGER_NOT_ALLOWED', `BPMN has no non-interrupting ${node.subtype} event. Remove non-interrupting.`, subtype!);
        }
        boundaries.push({ node, host, line, at: keyword });
        node.attachedTo = host?.text ?? hosts.findLast(candidate => candidate.indent < indent)?.id;
        if (!host) nearby.forEach(candidate => checkDepth(indent, candidate, 'activity', keyword));
        if (host) {
          paint('id', host);
          symbols.push({ name: host.text, kind: 'node', role: 'ref', start: host.start, end: host.end });
        }
      }
    } else if (declares.kind === 'task') {
      if (subtype) {
        node.subtype = taskType(subtype.text);
        if (!node.subtype) {
          const guess = closest(subtype.text, TASK_TYPES);
          report('UNKNOWN_SUBTYPE', `There is no "${subtype.text}" task. ${guess ? `Did you mean task:${guess}?` : `Use ${oneOf(TASK_TYPES)}.`}`, subtype);
        }
      }
    } else if (declares.kind === 'call') {
      if (subtype) {
        const type = subtype.text === 'task' ? 'task' : taskType(subtype.text);
        if ((GLOBAL_TASK_TYPES as readonly string[]).includes(type ?? '')) node.subtype = type;
        else report('UNKNOWN_SUBTYPE', `A call runs a process, or one of these tasks: ${oneOf(GLOBAL_TASK_TYPES)}. BPMN has no global "${subtype.text}" task.`, subtype);
      }
    } else {
      node.subtype = declares.subtype;
      if (subtype) {
        if (declares.kind === 'data' && (DATA_ROLES as readonly string[]).includes(subtype.text)) node.subtype = subtype.text;
        else report('UNKNOWN_SUBTYPE', declares.kind === 'data' ? `There is no "${subtype.text}" data object. Use ${oneOf(DATA_ROLES)}.` : `"${keyword.text}" has no "${subtype.text}" type.`, subtype);
      }
    }
    for (const marker of markers) {
      if (marker.text === 'compensation') node.compensation = true;
      else if (!node.repeat) node.repeat = marker.text as BpmnNode['repeat'];
      else report('UNEXPECTED_TEXT', `An activity repeats in one way. Keep ${node.repeat} or ${marker.text}.`, marker);
    }
    db.addNode(node);
    const block: SourceBlock = { id: name, type: node.kind, start: span.start, end: closed?.end ?? span.end };
    spans.push(block);
    if (isActivity(node)) hosts.push({ id: name, line, indent, wide });
    if (node.kind === 'subprocess' || (node.kind === 'call' && !node.subtype)) {
      if (!closed) openBlock('subprocess', name, indent, !!brace, block, brace ?? keyword, keyword.text);
    } else if (brace) {
      report('UNEXPECTED_TEXT', node.kind === 'call' ? `A task has no contents. Remove { after this call, or write call without :${node.subtype}.`
        : `Only pool, lane, group, subprocess and call can open a block. Remove { after this ${keyword.text}.`, brace);
      if (!closed) openBlock('group', name, indent, true, block, brace);
    }
  }

  function trigger(word: Lexeme, position: Position): string | undefined {
    if (!Object.hasOwn(EVENT_TRIGGERS, word.text)) {
      const guess = closest(word.text, Object.keys(EVENT_TRIGGERS));
      report('UNKNOWN_SUBTYPE', `There is no "${word.text}" event. ${guess ? `Did you mean ${guess}?` : `Use ${oneOf(Object.keys(EVENT_TRIGGERS).filter(name => EVENT_TRIGGERS[name as EventTrigger].includes(position)))}.`}`, word);
      return undefined;
    }
    const allowed = EVENT_TRIGGERS[word.text as EventTrigger];
    if (!allowed.includes(position)) {
      report('TRIGGER_NOT_ALLOWED', `BPMN does not draw ${withArticle(word.text)} trigger on ${withArticle(position)} event. It belongs on: ${allowed.join(', ')}.`, word);
      return undefined;
    }
    return word.text;
  }

  /** `id@{ view: collapsed }`, the statement that folds a subgraph in Mermaid's flowcharts. True when the line was one. */
  function viewStatement(body: string, span: Piece): boolean {
    const found = VIEW.exec(body);
    if (!found) return false;
    const [, id, data, rest] = found;
    const at: Piece = { text: id, start: span.start, end: span.start + id.length };
    const end = at.end + data.length;
    const comment = /^\s*%%/.exec(rest);
    if (comment) paint('comment', { start: end + comment[0].length - 2, end: span.end });
    const view = /^@\{\s*(["']?)view\1\s*:\s*(["']?)(collapsed|expanded)\2\s*\}$/.exec(data)?.[3];
    if (!view || (rest.trim() && !comment)) {
      paint('invalid', span);
      report('INVALID_VIEW', `Write one of these on a line of its own: ${id}@{ view: collapsed } or ${id}@{ view: expanded }.`, span);
      return true;
    }
    paint('id', at);
    paint('keyword', { start: at.end, end });
    symbols.push({ name: id, kind: 'node', role: 'ref', start: at.start, end: at.end });
    spans.push({ id: `${id}@${line}`, type: 'view', start: span.start, end });
    viewLines.push({ id, view: view as BpmnView, at, line });
    return true;
  }

  /** `click id href "address" "what is there" _blank`, as in Mermaid's flowcharts. `click --> x` is a flow. */
  function clickStatement(body: string, span: Piece): boolean {
    const lead = /^click(?:\s+|$)/.exec(body);
    if (!lead || OPERATORS.some(([pattern]) => at(pattern, body, lead[0].length)) || at(LABELED_FLOW, body, lead[0].length)) return false;
    const marks: SourceToken[] = [];
    let i = lead[0].length;
    /** Goes on behind `length` characters and the spaces after them, and says where they were. */
    const take = (length: number, kind?: TokenKind): Piece => {
      const piece = { text: body.slice(i, i + length), start: span.start + i, end: span.start + i + length };
      if (kind) marks.push({ kind, start: piece.start, end: piece.end });
      i += length;
      i += /^\s*/.exec(body.slice(i))![0].length;
      return piece;
    };
    const quoted = (): Lexeme & { type: 'label' } | undefined => {
      if (!QUOTES[body[i]]) return undefined;
      const label = quotedLabel(body, i, span.start);
      take(label.end - label.start, 'label');
      return label.closed ? label : undefined;
    };
    const word = at(WORD, body, i);
    const id = word ? take(word[0].length, 'id') : undefined;
    if (id && /^href(?=[\s"'\u201c\u201d]|$)/.test(body.slice(i))) take(4, 'keyword');
    const address = id && quoted();
    const said = address && QUOTES[body[i]];
    const tip = said ? quoted() : undefined;
    const target = address && LINK_TARGETS.find(name => at(new RegExp(`${name}(?=\\s|%%|$)`, 'y'), body, i));
    if (target) take(target.length, 'keyword');
    if (!address || (said && !tip) || (i < body.length && !body.startsWith('%%', i))) {
      paint('invalid', span);
      report('INVALID_LINK', `Write the address and what is there in double quotes, on a line of its own: click ${id?.text ?? 't1'} href "stories.md#${id?.text ?? 't1'}" "Why this step".`, span);
      return true;
    }
    tokens.push({ kind: 'keyword', start: span.start, end: span.start + 5 }, ...marks);
    if (i < body.length) paint('comment', { start: span.start + i, end: span.end });
    symbols.push({ name: id.text, kind: 'node', role: 'ref', start: id.start, end: id.end });
    spans.push({ id: `${id.text}@${line}`, type: 'click', start: span.start, end: marks[marks.length - 1].end });
    const href = safeHref(source.slice(address.start + 1, address.end - 1));
    if (href === undefined) report('LINK_REFUSED', 'This address is left out. A link can be a web address (https, http), a mailto address or a relative one.', address, 'warning');
    linkLines.push({
      id: id.text, at: id, line,
      ...(href === undefined ? {} : { link: { href, ...(tip?.text.trim() ? { tip: tip.text.trim() } : {}), ...(target ? { target: target as LinkTarget } : {}) } }),
    });
    return true;
  }

  function unknown(items: Lexeme[], span: Piece) {
    paint('invalid', { start: span.start, end: items[items.length - 1].end });
    const first = items[0];
    const second = items[1];
    if (first.type === 'word' && /^[[({]/.test(second?.text ?? '')) {
      report('UNKNOWN_STATEMENT', `Declare the element with a keyword and a quoted label, for example: task ${first.text} "Label".`, span);
      return;
    }
    if (first.type === 'word' && second?.type === 'junk' && items[2]) {
      report('INVALID_FLOW', `"${second.text}" is not a flow operator. Use --> for sequence, ==> for default, ~~> for message or --- for association.`, second);
      return;
    }
    const lower = first.text.toLowerCase();
    const guess = lookup(lower) ? lower : HINTS[lower] ?? closest(first.text, [...Object.keys(KEYWORDS), 'click']);
    report('UNKNOWN_STATEMENT', first.type === 'word'
      ? `"${first.text}" is not a process-map keyword.${guess ? ` Did you mean ${guess}?` : ''}`
      : `This line is not a process-map statement: ${span.text}`, first.type === 'word' ? first : span);
  }

  // Front matter, directives and `accDescr { ... }` can span lines.
  let skipTo: RegExp | undefined;
  // A host reads front matter itself. Without one, its title is still the title.
  let frontTitle = '';
  let description: { lines: string[]; start: number; line: number } | undefined;
  for (const { 0: whole, 1: raw, index: base } of source.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    // The match after the last line break is empty, as is the one at the very end.
    if (!whole && base === source.length && base > 0 && !/[\r\n]/.test(source[base - 1])) break;
    line++;
    let text = raw;
    /** Leaves out the start of the line, so what follows on it is still read. */
    const skip = (to: number) => { text = ' '.repeat(to) + raw.slice(to); };
    if (skipTo === FRONT_MATTER_END) {
      if (/^title:\s/.test(raw)) {
        const value = raw.slice(6).trim();
        const quoted = /^"([^"]*)"|^'([^']*)'/.exec(value);
        frontTitle = quoted ? quoted[1] ?? quoted[2] : value.split(/\s#/, 1)[0].trimEnd();
      }
      if (FRONT_MATTER_END.test(raw.trim())) skipTo = undefined;
      continue;
    }
    if (skipTo) {
      const end = raw.indexOf('}%%');
      if (end < 0) continue;
      skipTo = undefined;
      skip(end + 3);
    }
    if (description) {
      const end = raw.indexOf('}');
      const from = raw.length - raw.trimStart().length;
      const to = end < 0 ? raw.trimEnd().length : end + 1;
      if (to > from) paint('text', { start: base + from, end: base + to });
      if (end < 0) { description.lines.push(raw.trim()); continue; }
      description.lines.push(raw.slice(0, end).trim());
      db.setAccDescription(decode(description.lines.filter(Boolean).join('\n')));
      description = undefined;
      skip(end + 1);
    }
    // A host removes a directive wherever it stands, and reads the rest of the line.
    for (let open = /^\s*%%\{/.exec(text); open; open = /^\s*%%\{/.exec(text)) {
      const start = open[0].length - 3;
      const end = raw.indexOf('}%%', start);
      paint('comment', { start: base + start, end: base + (end < 0 ? raw.trimEnd().length : end + 3) });
      if (end < 0) {
        const [close, next] = [source.indexOf('}%%', base + raw.length), source.indexOf('%%{', base + raw.length)];
        if (close >= 0 && (next < 0 || close < next)) skipTo = DIRECTIVE_END;
        else report('UNCLOSED_DIRECTIVE', 'This %%{ is never closed with }%%. This line is skipped, and the lines after it are read as usual.', { start: base + start, end: base + raw.trimEnd().length }, 'warning');
      }
      skip(end < 0 ? raw.length : end + 3);
    }
    const body = text.trim();
    const indent = text.length - text.trimStart().length;
    wide = 0;
    for (const char of text.slice(0, indent)) wide += char === '\t' ? 8 - (wide % 8) : 1;
    const span: Piece = { text: body, start: base + indent, end: base + indent + body.length };
    if (!body) continue;
    if (!headerSeen && body === '---') { skipTo = FRONT_MATTER_END; continue; }
    if (body.startsWith('%%')) { paint('comment', span); continue; }

    if (!headerSeen) {
      headerSeen = true;
      const header = HEADER.exec(body);
      if (header) {
        paint('keyword', { start: span.start, end: span.start + header[1].length });
        if (header[1] === OLD_KEYWORD) {
          report('OLD_KEYWORD', 'Start the diagram with process-map, which draws the same. The word bpmn-beta is proposed for Mermaid\'s own BPMN diagram.', { start: span.start, end: span.start + OLD_KEYWORD.length }, 'warning');
        }
        if (header[2] && header[2] !== 'LR') {
          report('DIRECTION_IGNORED', `Only left to right is drawn. ${header[2]} is ignored.`, span, 'warning');
        }
        continue;
      }
      headerMissing = true;
      report('MISSING_HEADER', 'The first line must be process-map.', span);
      if (/^bpmn\b/i.test(body)) continue;
    } else if (HEADER.test(body)) { report('REPEATED_LINE', 'The diagram has already started, so this line is ignored. Put a second diagram in a file of its own.', span, 'warning'); continue; }

    const directive = /^(accTitle|accDescr)\s*:\s*/.exec(body);
    if (directive) {
      const [prefix, name] = directive;
      paint('keyword', { start: span.start, end: span.start + name.length });
      once(name, span);
      const words = decode(nameOf(body, prefix.length, span));
      if (name === 'accTitle') db.setAccTitle(words);
      else db.setAccDescription(words);
      continue;
    }
    const block = /^accDescr\s*\{\s*(.*)$/s.exec(body);
    if (block) {
      paint('keyword', { start: span.start, end: span.start + 8 });
      once('accDescr', span);
      const end = block[1].indexOf('}');
      if (end < 0) { description = { lines: [block[1]], start: span.start, line }; continue; }
      db.setAccDescription(decode(block[1].slice(0, end).trim()));
      const rest = block[1].slice(end + 1).trim();
      if (rest && !rest.startsWith('%%')) report('UNEXPECTED_TEXT', `Unexpected text after this statement: ${rest}`, { start: span.end - rest.length, end: span.end });
      continue;
    }

    // The rest of a title line is the title, whatever it contains. `title --> x` is a flow.
    const title = /^title(?:\s*:\s*|\s+|$)/.exec(body);
    if (title && !OPERATORS.some(([pattern]) => at(pattern, body, title[0].length)) && !at(LABELED_FLOW, body, title[0].length)) {
      paint('keyword', { start: span.start, end: span.start + 5 });
      once('title', span);
      db.setDiagramTitle(decode(unquote({ ...span, text: nameOf(body, title[0].length, span) }).text));
      continue;
    }

    if (viewStatement(body, span) || clickStatement(body, span)) continue;

    const items = lexLine(text, base, tokens);
    if (!items.length) continue;
    const first = items[0];

    // A block without braces ends at the first line that is not indented under it,
    // unless this line is its opening brace.
    if (first.type === 'open' && items.length === 1) {
      const top = stack[stack.length - 1];
      paint('brace', first);
      if (top && !top.braces) { top.braces = true; top.open = first; }
      else report('UNEXPECTED_TEXT', 'This { does not follow a pool, lane, group, subprocess or call.', first);
      continue;
    }
    for (const context of stack) if (!context.braces) checkDepth(indent, context, context.word, first);
    while (stack.length && !stack[stack.length - 1].braces && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }
    nearby = hosts;
    hosts = hosts.filter(host => host.indent < indent);
    for (const context of stack) if (!context.braces) close(context, span.end);

    if (first.type === 'close') {
      while (stack.length && !stack[stack.length - 1].braces) stack.pop();
      paint('brace', first);
      const context = stack.pop();
      if (context) close(context, first.end);
      else report('UNEXPECTED_CLOSE_BRACE', 'unexpected } because no block is open.', first);
      if (items.length > 1) report('UNEXPECTED_TEXT', 'Put } on a line of its own.', { start: items[1].start, end: items[items.length - 1].end });
      continue;
    }
    if (items.some(item => item.type === 'flow')) {
      if (first.type === 'word' && lookup(first.text) && items[1]?.type !== 'flow') {
        paint('invalid', { start: span.start, end: items[items.length - 1].end });
        report('INVALID_FLOW', 'Declare elements on their own lines, then connect their ids.', span);
      } else flowStatement(items, span);
      continue;
    }
    if (first.type === 'word' && (lookup(first.text) || (taskType(first.text) && items[1]?.text === 'task'))) {
      declaration(items, indent, span);
      continue;
    }
    if (!headerMissing || line > 1) unknown(items, span);
  }

  if (frontTitle) db.setDiagramTitle(frontTitle);
  for (const context of stack) {
    if (context.braces) {
      report('UNCLOSED_BLOCK', `This ${context.word} is never closed. Add } on its own line after its last element.`, context.open, 'error', context.line);
    }
  }
  if (description) report('UNCLOSED_BLOCK', 'accDescr { is never closed. Add } after the description.', { start: description.start, end: description.start + 8 }, 'error', description.line);
  if (!headerSeen && source.trim()) report('MISSING_HEADER', 'The first line must be process-map.', { start: 0, end: 0 }, 'error', 1);

  const activities = new Map(db.getNodes().map(node => [node.id, node]));
  for (const { node, host, line: on, at: where } of boundaries) {
    const target = node.attachedTo === undefined ? undefined : activities.get(node.attachedTo);
    if (target && isActivity(target)) {
      // It stands where its host stands, also when it is written in the host's own block.
      Object.assign(node, { laneId: target.laneId, poolId: target.poolId, parentId: target.parentId });
      if (node.laneParentId !== target.laneParentId) node.laneParentId = target.laneParentId;
      if (node.groupId !== target.groupId) node.groupId = target.groupId;
      continue;
    }
    report('BOUNDARY_WITHOUT_HOST', host
      ? `"${host.text}" is not a task, subprocess or call. A boundary event attaches to an activity.`
      : `A boundary event needs an activity to sit on: boundary:timer ${node.id} on t1 "2 days".`, host ?? where, 'error', on);
    node.attachedTo = undefined;
  }
  for (const { id, at, line: on } of groupLines) {
    if (!db.getNodes().some(node => node.groupId === id)) report('EMPTY_GROUP', 'This group has no elements, so nothing is drawn for it.', at, 'warning', on);
  }
  for (const { parentId } of [...db.getNodes(), ...db.getLanes()]) {
    const parent = parentId === undefined ? undefined : activities.get(parentId);
    if (parent) parent.expanded = true;
  }
  for (const { id, view, at, line: on } of viewLines) {
    const node = activities.get(id);
    if (node?.expanded) db.setView(id, view);
    else if (node && isActivity(node)) report('NOTHING_TO_FOLD', `"${id}" has no contents, so there is nothing to ${view === 'collapsed' ? 'fold' : 'open'}. Only a subprocess or call with a { } block has.`, at, 'warning', on);
    else {
      const guess = closest(id, db.getNodes().filter(entry => entry.expanded).map(entry => entry.id));
      report('INVALID_VIEW', `"${id}" is not the id of a subprocess or call.${guess ? ` Did you mean ${guess}?` : ''}`, at, 'error', on);
    }
  }

  const linked = new Map<string, number>();
  for (const { id, link, at, line: on } of linkLines) {
    const node = activities.get(id);
    if (!node || !isStep(node)) {
      const guess = closest(id, db.getNodes().filter(isStep).map(entry => entry.id));
      report('INVALID_LINK', `"${id}" is not the id of an event, an activity or a gateway, so it cannot have a link.${!node && guess ? ` Did you mean ${guess}?` : ''}`, at, 'error', on);
      continue;
    }
    const first = linked.get(id);
    if (first !== undefined) report('REPEATED_LINE', `This replaces the link of ${id} on line ${first}.`, at, 'warning', on);
    linked.set(id, on);
    // A refused address must not leave an earlier one in place.
    if (link) node.link = link; else delete node.link;
  }

  issues.sort((a, b) => a.start - b.start);
  tokens.sort((a, b) => a.start - b.start);
  return { db, issues, tokens, symbols, spans };
}

function taskType(word: string): string | undefined {
  const name = TASK_ALIASES[word.toLowerCase()] ?? word;
  return (TASK_TYPES as readonly string[]).includes(name) ? name : undefined;
}

/**
 * Reads the text and returns the model, or throws a `ParseError` for the first
 * error. Use `parseSource` to get every issue without an exception.
 */
export function parse(source: string): BpmnDb {
  const { db, issues } = parseSource(source);
  const error = issues.find(issue => issue.severity === 'error');
  if (error) {
    const column = error.start - Math.max(source.lastIndexOf('\n', error.start - 1), source.lastIndexOf('\r', error.start - 1));
    throw new ParseError(`Line ${error.line}: ${error.message}`, error.line, error.code, column);
  }
  return db;
}
