/**
 * bpmn-language.ts
 *
 * The process-map language facet for Mermaid 13's language service: diagnostics,
 * highlighting, outline, rename, completion and hover. It reads nothing but the
 * one parser's results, and imports no layout or renderer code.
 */

import type { DiagramPlugin } from 'mermaid';
import { analyze } from './bpmn-analyze.js';
import { DETECTOR_KEY, HEADER_LINE } from './bpmn-detector.js';
import { LINK_TARGETS } from './bpmn-links.js';
import { activityName, isActivity, isStep } from './bpmn-db.js';
import { ACTIVITY_MARKERS, DATA_ROLES, EVENT_TRIGGERS, GLOBAL_TASK_TYPES, KEYWORDS, TASK_TYPES, WORD_PATTERN } from './bpmn-parser.js';
import type { BpmnGroup, BpmnLane, BpmnNode, BpmnPool, EventTrigger, TokenKind } from './bpmn-parser.js';

// ── Contract ──────────────────────────────────────────────────────────────────
// `mermaid` exports the parse result's shape through DiagramPlugin, but not the
// facet's. The rest mirrors @mermaid-js/core/parser-kit `language.ts`.

type Result = Exclude<ReturnType<DiagramPlugin<BpmnLanguageModel, unknown>['parse']>, { lean: true }>;
type Range = { start: number; end: number };
type Doc = { readonly text: string; readonly result: Result };
type Probe = NonNullable<Result['probe']>;
export interface CompletionItem {
  label: string;
  kind: 'keyword' | 'node' | 'subgraph' | 'constant';
  insertText: string;
  range: Range;
  detail?: string;
  documentation?: string;
}
export interface BpmnLanguageModel {
  nodes: BpmnNode[];
  pools: BpmnPool[];
  lanes: BpmnLane[];
  groups: BpmnGroup[];
}

// ── Tokens ────────────────────────────────────────────────────────────────────

/** Kinds below 16 are Mermaid's own: 0 ends the stream, 2 is a comment, 3 a directive. */
const KIND: Readonly<Record<TokenKind, number>> = {
  comment: 2, keyword: 16, type: 17, id: 18, label: 19, operator: 20, brace: 21, text: 22, invalid: 23,
};
const DIRECTIVE = 3;
const categories = {
  0: 'Other', 2: 'Comment', [DIRECTIVE]: 'Meta', 16: 'Keyword', 17: 'Constant', 18: 'Variable',
  19: 'String', 20: 'Operator', 21: 'Punctuation', 22: 'String', 23: 'Other',
} as const;

function tokenStream(source: string, list: { kind: number; start: number; end: number }[]): NonNullable<Result['tokens']> {
  let done = 0;
  const kept = list.sort((a, b) => a.start - b.start).filter(token => token.start >= done && (done = token.end) > token.start);
  kept.push({ kind: 0, start: source.length, end: source.length });
  return {
    kind: Uint16Array.from(kept, token => token.kind),
    start: Uint32Array.from(kept, token => token.start),
    end: Uint32Array.from(kept, token => token.end),
    source, length: kept.length,
  };
}

// ── Parse ─────────────────────────────────────────────────────────────────────

const ID = new RegExp(`^${WORD_PATTERN}$`, 'u');
/** The word, or the start of one, that ends at the cursor. */
const TYPED = new RegExp(`(?:${WORD_PATTERN}-?)?$`, 'u');

/** Front matter, after any blank lines and comments. The first group is what comes before it. */
const FRONT_MATTER = /^(\uFEFF?(?:\s|%%(?!\{)[^\n]*\n)*?)---[ \t\r]*\n[\s\S]*?\n[ \t]*---[ \t\r]*(?=\n|$)/;
const PREAMBLE = /(?:\s+|%%\{[\s\S]*?\}%%|%%(?!\{)[^\n]*)*/y;

/**
 * Where the diagram starts, as Mermaid's preprocessing finds it. The facet is
 * given the raw text, so it locates the preamble the plugin is told about.
 */
function preambleOf(text: string) {
  const front = FRONT_MATTER.exec(text);
  const matter = front ? { start: front[1].length, end: front[0].length } : undefined;
  PREAMBLE.lastIndex = matter?.end ?? 0;
  const bodyStart = (matter?.end ?? 0) + (PREAMBLE.exec(text)?.[0].length ?? 0);
  const directives = [...text.slice(0, bodyStart).matchAll(/%%\{[\s\S]*?\}%%/g)]
    .map(match => ({ start: match.index, end: match.index + match[0].length }));
  return { matter, bodyStart, directives };
}

/** Sets the lanes of a sub-process apart from those of a pool with the same id. No id has a space. */
const INSIDE = 'inside ';

type Span = NonNullable<Result['statements']>[number];

/** Folding and the outline need blocks to hold their statements, and no range twice. */
function nest(spans: readonly { type: string; range: Range }[]): Span[] {
  const roots: Span[] = [];
  const open: Span[] = [];
  for (const { type, range } of [...spans].sort((a, b) => a.range.start - b.range.start || b.range.end - a.range.end)) {
    while (open.length && open[open.length - 1].range.end < range.end) open.pop();
    const parent = open[open.length - 1];
    if (parent && parent.range.start === range.start && parent.range.end === range.end) continue;
    const span: Span = { kind: type, range };
    if (parent) (parent.children ??= []).push(span);
    else roots.push(span);
    open.push(span);
  }
  return roots;
}

function parse(text: string, options: { keepTokens: true; probe?: number }): Result {
  const { matter, bodyStart, directives } = preambleOf(text);
  const blanked = matter
    ? text.slice(0, matter.start) + text.slice(matter.start, matter.end).replace(/[^\r\n]/g, ' ') + text.slice(matter.end)
    : text;
  const clean = directives.reduce((out, { start, end }) =>
    out.slice(0, start) + out.slice(start, end).replace(/[^\r\n]/g, ' ') + out.slice(end), blanked);
  const { db, diagnostics, tokens, symbols, ast, children } = analyze(clean, bodyStart);

  // Lane ids are unique in their pool or sub-process, so the lanes of each are a kind, and so a name space, of their own.
  const holders = children.filter(child => ['pool', 'subprocess', 'call'].includes(child.type));
  for (const symbol of symbols) {
    if (symbol.kind !== 'lane') continue;
    const holder = holders.findLast(child => child.range.start <= symbol.range.start && child.range.end >= symbol.range.end);
    if (holder) symbol.kind = `lane:${holder.type === 'pool' ? '' : INSIDE}${holder.id.slice(holder.type.length + 1)}`;
  }

  const result: Result = {
    model: { nodes: db.getNodes(), pools: db.getPools(), lanes: db.getLanes(), groups: db.getGroups() },
    // The contract asks for source order; the validator's findings come after the parser's.
    diagnostics: diagnostics.sort((a, b) => a.range.start - b.range.start),
    symbols, ast, statements: nest(children),
    tokens: tokenStream(text, [
      ...tokens.map(({ kind, start, end }) => ({ kind: KIND[kind], start, end })),
      ...directives.map(range => ({ kind: DIRECTIVE, ...range })),
    ]),
  };
  if (options.probe !== undefined) {
    const offset = Math.max(0, Math.min(Math.trunc(options.probe) || 0, text.length));
    const inside = (range: Range) => range.start < offset && offset < range.end;
    const mode = matter && inside(matter) ? 'frontMatter' : directives.some(inside) ? 'directive'
      : tokens.some(token => token.kind === 'comment' && token.start < offset && offset <= token.end) ? 'comment' : '';
    const typed = TYPED.exec(text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset))![0];
    result.probe = { offset, expected: [], mode, prefix: { start: offset - typed.length, end: offset } };
  }
  return result;
}

// ── Words ─────────────────────────────────────────────────────────────────────
// The wording is the DSL specification's (app/docs/dsl-spec.md).

const DOCS: Readonly<Record<string, string>> = {
  'process-map': 'A documented BPMN 2.0 descriptive subset, one statement per line. Always drawn left to right.',
  'bpmn-beta': 'The first word until 0.3.0. `process-map` means the same, and Mermaid\'s own BPMN diagram will not take it.',
  title: 'Drawn above the diagram. A `title` in front matter wins.',
  accTitle: 'The accessible name (`<title>` in the SVG).',
  accDescr: 'The accessible description (`<desc>` in the SVG).',
  pool: 'A participant. Pools stand at the top level. Without a block, its process is not shown.',
  lane: 'A lane stands directly inside a pool or a sub-process, one level deep.',
  group: 'Dash-dot frame around the elements in the block. It has no effect on the flow.',
  start: 'Start event: where the process begins.',
  intermediate: 'Intermediate event: waits for something to happen.',
  throw: 'Throwing event: makes something happen.',
  boundary: 'Boundary event: reacts to something while the activity runs.',
  end: 'End event: where a path stops.',
  on: 'Names the activity a boundary event sits on.',
  'non-interrupting': 'The boundary event does not stop its activity. Drawn with dashed rings.',
  task: 'An activity. A type after the colon sets its marker: `task:user`.',
  subprocess: 'A sub-process. With a `{ }` block it holds its own flow, and lanes if it needs them; without one, the contents are in another diagram.',
  view: 'Draws a sub-process or call folded (`collapsed`) or open (`expanded`). Its contents stay in the text and are still checked.',
  click: 'Links an event, an activity or a gateway to a page: `click t1 href "stories.md#t1" "Why this step"`. The words at the end are a tooltip.',
  href: 'The address: http, https, mailto or relative.',
  _self: 'Opens in the same window.', _blank: 'Opens in a new tab.', _parent: 'Opens in the frame around this one.', _top: 'Opens in the whole window.',
  call: 'Call activity: runs a process that is defined elsewhere. `call:user` runs a task that is.',
  loop: 'The activity repeats until it is done.',
  parallel: 'The activity runs once for each item, all at the same time.',
  sequential: 'The activity runs once for each item, one after the other.',
  compensation: 'The activity undoes another one. A `boundary:compensation` event leads to it by an association.',
  xor: 'Exclusive gateway: one path.',
  and: 'Parallel gateway: all paths.',
  or: 'Inclusive gateway: one or more paths.',
  'event-gateway': 'Event-based gateway: the first event decides.',
  complex: 'Complex gateway.',
  data: 'Data object.',
  'data-input': 'Data input.', 'data-output': 'Data output.', 'data-collection': 'Data collection.',
  store: 'Data store.', 'data-store': 'Data store.',
  note: 'Annotation: an open bracket with text.',
};
const TYPE_DOCS: Readonly<Record<string, string>> = {
  user: 'User task (person marker).', service: 'Service task (gear marker).', script: 'Script task (script marker).',
  send: 'Send task (filled envelope).', receive: 'Receive task (open envelope).', manual: 'Manual task (hand marker).',
  rule: 'Business rule task (table marker).', task: 'Global task with no type.',
  input: 'Data input (open arrow).', output: 'Data output (filled arrow).', collection: 'Data collection (three bars).',
};
const OPERATOR_DOCS: readonly (readonly [RegExp, string])[] = [
  [/^(~~|-\.)/, 'Message flow: dashed line between participants. Declared at the top level, outside braces.'],
  [/^==/, 'Default sequence flow: the path with a slash at its start.'],
  [/^(---|\.\.\.)/, 'Association: dotted line.'],
  [/^\.\./, 'Association with a direction, for data.'],
  [/\||^--\s/, 'Conditional sequence flow: a sequence flow with a label.'],
  [/^--/, 'Sequence flow. With a label after `:` it is conditional.'],
];

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const positions = (trigger: string) => EVENT_TRIGGERS[trigger as EventTrigger];
const typeDoc = (word: string) => (Object.hasOwn(EVENT_TRIGGERS, word)
  ? `${capital(word)} trigger. Allowed on: ${positions(word).join(', ')}.`
  : TYPE_DOCS[/^business[-_]?rule$/i.test(word) ? 'rule' : word]);

const GATEWAYS: Readonly<Record<string, string>> = { xor: 'exclusive', and: 'parallel', or: 'inclusive', event: 'event-based', complex: 'complex' };

/** "User task", "Timer boundary event". */
function elementName(node: BpmnNode): string {
  const { kind, subtype, position, attachedTo, throwing } = node;
  const words = kind === 'event' ? [subtype, attachedTo ? 'boundary' : throwing ? 'throwing' : position, 'event']
    : isActivity(node) ? [activityName(node)]
    : kind === 'gateway' ? [GATEWAYS[subtype ?? ''], 'gateway']
    : kind === 'data' ? ['data', subtype ?? 'object']
    : [kind === 'store' ? 'data store' : 'annotation'];
  return capital(words.filter(Boolean).join(' '));
}

const flat = (label: string | undefined) => (label ?? '').replace(/\\n|<br\s*\/?>|\s+/gi, ' ').trim();

/** What an id names: its description and label. Pools, lanes and groups first by their own kind. */
function describe(model: BpmnLanguageModel, name: string, kind: string): [string, string] | undefined {
  const pool = kind === 'pool' ? model.pools.find(entry => entry.id === name && !entry.implicit) : undefined;
  if (pool) return ['Pool', flat(pool.label)];
  if (kind === 'lane' || kind.startsWith('lane:')) {
    const owner = kind.slice('lane:'.length);
    const lane = model.lanes.find(entry => entry.id === name && (!owner || (owner.startsWith(INSIDE) ? entry.parentId === owner.slice(INSIDE.length) : entry.parentId === undefined && entry.poolId === owner)));
    return lane && ['Lane', flat(lane.label)];
  }
  const node = model.nodes.find(entry => entry.id === name);
  if (node) return [elementName(node), flat(node.label)];
  const group = model.groups.find(entry => entry.id === name);
  return group && ['Group', flat(group.label)];
}

// ── Completion ────────────────────────────────────────────────────────────────

const QUOTED = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[\u201c\u201d](?:\\.|[^"\u201d\\])*["\u201d]/g;
const ARROW = String.raw`(?:-->|==>|~~+>|-\.+->|\.\.+>|---+|\.\.\.+)`;
/** `id@`, `id@{` or `id@{ view:`, up to the cursor. */
const VIEWED = new RegExp(`^(${WORD_PATTERN})@(\\{(?:\\s*(view\\s*:))?)?$`, 'u');
const AFTER_FLOW = new RegExp(String.raw`${ARROW}(?:\s*\|[^|]*\|)?$`);

function completions(probe: Probe, { text, result }: Doc): CompletionItem[] {
  const { offset, prefix } = probe;
  const before = text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset);
  const code = before.replace(QUOTED, '""');
  // In a comment, a directive, front matter, a label or a multi-line description.
  if (probe.mode || /%%|["'\u201c\u201d]/.test(code.replace(/""/g, '')) || /^\s*accDescr\s*\{[^}]*$/m.test(text.slice(0, offset))) return [];
  if (/^\s*(title(?!\s*[-=~.])|acc(Title|Descr))\b\s*[^\s]/.test(before.slice(0, before.length - (prefix.end - prefix.start)))) return [];
  const head = code.slice(0, code.length - (prefix.end - prefix.start)).trim();
  const typed = text.slice(prefix.start, prefix.end).toLowerCase();
  const item = (label: string, kind: CompletionItem['kind'], detail?: string, documentation?: string): CompletionItem =>
    ({ label, kind, insertText: label, range: { ...prefix }, detail, documentation });
  const matching = (items: CompletionItem[]) => items.filter(entry => entry.label.toLowerCase().startsWith(typed));

  const { nodes, pools } = result.model as BpmnLanguageModel;
  const declared = new Set(result.symbols.filter(symbol => symbol.role === 'def').map(symbol => symbol.name));
  const ids = (accept: (node: BpmnNode) => boolean = () => true) => nodes
    .filter((node, index) => declared.has(node.id) && accept(node) && nodes.findIndex(other => other.id === node.id) === index)
    .map(node => item(node.id, 'node', flat(node.label) || elementName(node), elementName(node)));
  // Only a message flow can end at a whole pool.
  const poolIds = () => pools.filter(pool => !pool.implicit && declared.has(pool.id))
    .map(pool => item(pool.id, 'subgraph', flat(pool.label) || 'Pool', 'Pool'));

  // Nothing but the header can come first.
  const { bodyStart } = preambleOf(text);
  const first = /\S/.exec(text.slice(bodyStart));
  const header = HEADER_LINE.test(text.slice(0, offset - before.length));
  if (!header && (!first || first.index + bodyStart >= offset - before.trimStart().length)) {
    return head ? [] : matching([item(DETECTOR_KEY, 'keyword', undefined, DOCS[DETECTOR_KEY])]);
  }

  const viewed = VIEWED.exec(head);
  if (viewed) {
    if (!nodes.some(node => node.id === viewed[1] && node.expanded)) return [];
    // An editor may have put the closing brace there already.
    const close = /^\s*\}/.test(text.slice(offset)) ? '' : ' }';
    const lead = viewed[2] === undefined ? '{ view: ' : viewed[3] === undefined ? 'view: ' : '';
    return matching(['collapsed', 'expanded'].map(word => ({ ...item(lead ? `view: ${word}` : word, 'constant', undefined, DOCS.view), insertText: `${lead}${word}${close}` })));
  }
  const slot = /^(start|intermediate|throw|boundary|end|task|call|data)\s*:$/.exec(head)?.[1];
  if (slot) {
    const words: readonly string[] = slot === 'task' ? TASK_TYPES : slot === 'call' ? GLOBAL_TASK_TYPES : slot === 'data' ? DATA_ROLES
      : Object.keys(EVENT_TRIGGERS).filter(trigger => (positions(trigger) as readonly string[]).includes(slot));
    return matching(words.map(word => item(word, 'constant', undefined, typeDoc(word))));
  }
  if (head === '') {
    const words = [...Object.keys(KEYWORDS).filter(word => !word.startsWith('data-')), 'click', 'title', 'accTitle', 'accDescr'];
    return matching([...words.map(word => item(word, 'keyword', undefined, DOCS[word])), ...ids(), ...poolIds()]);
  }
  if (head === 'click') return matching(ids(isStep));
  if (/^click\s+\S+$/.test(head) && nodes.some(node => node.id === head.slice(5).trim() && isStep(node))) return matching([item('href', 'keyword', undefined, DOCS.href)]);
  if (/^click\s+\S+\s+(href\s*)?""\s*""$/.test(head)) return matching(LINK_TARGETS.map(word => item(word, 'constant', undefined, DOCS[word])));
  const arrow = AFTER_FLOW.exec(head);
  if (arrow) return matching([...ids(), ...(/^(~~|-\.)/.test(arrow[0]) ? poolIds() : [])]);
  if (/^boundary\b/.test(head)) {
    if (/\son$/.test(head)) return matching(ids(isActivity));
    const next = /\son\s+\S+(\s+"")?$/.test(head) ? 'non-interrupting'
      : /^boundary(\s*:\s*[\w-]+)?\s+[^\s:"]+(\s+"")?$/.test(head) ? 'on' : undefined;
    if (next) return matching([item(next, 'keyword', undefined, DOCS[next])]);
  }
  // Markers follow the label of an activity.
  const markers = /^(?:\w+\s+task|(?:task|subprocess|call)(?:\s*:\s*[\w-]+)?)\s+(?:[^\s:"]+\s+)?""((?:\s+\w+)*)$/.exec(head)?.[1].trim();
  if (markers !== undefined) {
    const used = markers ? markers.split(/\s+/) : [];
    const repeats = used.some(word => word !== 'compensation');
    return matching(ACTIVITY_MARKERS.filter(word => !used.includes(word) && (word === 'compensation' || !repeats))
      .map(word => item(word, 'keyword', undefined, DOCS[word])));
  }
  return [];
}

// ── Facet ─────────────────────────────────────────────────────────────────────

export const bpmnLanguage = {
  id: DETECTOR_KEY,
  parse,
  categories,
  // Nodes and groups share one name space, pools have their own, lanes one per pool.
  namespaces: [['node', 'group'], ['pool'], ['lane']],
  declaredOnly: true,
  isValidId: (name: string): string | undefined =>
    // The parser's WORD. Keywords read as ids wherever an id stands; the one exception,
    // `on` before a host, changes the symbols, which the service's read-back refuses.
    ID.test(name) ? undefined
      : `'${name}' is not an id here: use letters, digits and _, with - between them.`,
  completions,
  hover(at: { offset: number; token?: { kind: number; range: Range }; symbol?: Result['symbols'][number] }, { text, result }: Doc) {
    if (at.symbol) {
      const { name, kind, range } = at.symbol;
      const found = describe(result.model as BpmnLanguageModel, name, kind);
      const def = result.symbols.find(symbol => symbol.role === 'def' && symbol.name === name
        && (symbol.kind === kind || (kind === 'node' && symbol.kind === 'group')));
      if (!found || !def) return { range, contents: `\`${name}\` is not declared.` };
      const label = found[1].replace(/[\\`*_[\]<>]/g, '\\$&');
      const line = text.slice(0, def.range.start).split(/\r\n?|\n/).length;
      return { range, contents: `**${found[0]}**${label ? `: ${label}` : ''}\n\nDeclared on line ${line} of the diagram.` };
    }
    if (!at.token) return undefined;
    const { kind, range } = at.token;
    const word = text.slice(range.start, range.end);
    const contents = kind === KIND.keyword ? DOCS[word.startsWith('@{') ? 'view' : word]
      : kind === KIND.type ? typeDoc(word)
      : kind === KIND.operator ? OPERATOR_DOCS.find(([pattern]) => pattern.test(word))?.[1]
      : undefined;
    return contents ? { range, contents } : undefined;
  },
};

export { bpmnLanguage as language };
export default bpmnLanguage;
