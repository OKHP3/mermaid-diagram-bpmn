/**
 * bpmn-beta-reader.mjs
 * Small dependency-free reader for the canonical process-map spelling (braces,
 * `keyword:type id "label"`, `~~>`). Every line is read or reported.
 *
 * Skills stay portable, so identical copies of this file live in each skill
 * that reads diagrams. A repository test keeps the copies identical and keeps
 * them in agreement with the application parser. Edit one, then copy it.
 *
 * The other proposed spelling (indented blocks, `user task t1`, `-.->`) is not
 * read here. It is reported, with the canonical form where that is simple.
 */

const TRIGGERS = {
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
const TASK_TYPES = ['user', 'service', 'script', 'send', 'receive', 'manual', 'rule'];
const TASK_ALIASES = { businessrule: 'rule', 'business-rule': 'rule', business_rule: 'rule' };
/** What a call can run instead of a process. */
const GLOBAL_TASK_TYPES = ['task', 'user', 'manual', 'script', 'rule'];
/** Words after the label of an activity. */
const MARKERS = ['loop', 'parallel', 'sequential', 'compensation'];
const DATA_ROLES = ['input', 'output', 'collection'];
const EVENTS = ['start', 'intermediate', 'throw', 'boundary', 'end'];
const BLOCKS = ['pool', 'lane', 'group'];
const GATEWAYS = { xor: 'xor', and: 'and', or: 'or', 'event-gateway': 'event', complex: 'complex' };
const OTHER = ['task', 'subprocess', 'call', 'note', 'data', 'store'];
const KEYWORDS = new Set([...EVENTS, ...BLOCKS, ...Object.keys(GATEWAYS), ...OTHER]);
const ACTIVITIES = ['task', 'subprocess', 'call'];
const SEQUENCE = ['sequence', 'conditional', 'default'];
const ARTIFACTS = ['data', 'store', 'note'];

/** A word: letters of any script with their combining marks and joiners, digits, `_` and inner hyphens. */
const PART = '[\\p{L}\\p{N}_][\\p{L}\\p{M}\\p{N}_\\u200c\\u200d]*';
const WORD = new RegExp(`${PART}(?:-${PART})*`, 'uy');
const HEADER = /^(process-map|bpmn-beta)(?:\s+(LR|RL|TB|TD|BT))?\s*(?:%%.*)?$/;
/** `id@{ view: collapsed }` draws a sub-process folded. An id, its `@{ }`, and the rest of the line. */
const VIEW = new RegExp(`^(${PART}(?:-${PART})*)(@\\{[^}]*\\}?)(.*)$`, 'su');
/** An arrow in a label that has no quotes is the next flow, not text. */
const ARROW = /--+>|==+>|~~+>|\.\.+>|-\.+->|---/;
/** Boundary events that BPMN has no non-interrupting form of. */
const ALWAYS_SOLID = ['error', 'cancel', 'compensation'];
const OPERATORS = [
  [/-\.+->/y, 'other', '~~>'],
  [/~~+>/y, 'message'],
  [/==+>/y, 'default'],
  [/--+>/y, 'sequence'],
  [/\.\.+>/y, 'directed'],
  [/---+(?![->])/y, 'association'],
  [/\.\.\.+/y, 'other', '---'],
];
const LABELED_FLOW = /--\s+(\S.*?)\s+--+>/y;
const QUOTES = { '"': '"', "'": "'", '\u201c': '\u201d', '\u201d': '\u201d', '\u2018': '\u2019', '\u2019': '\u2019' };

/** Throwing events send, catching ones receive, and both need a trigger that says so. */
const carriesMessage = ({ position, throwing, subtype }, way) => (position === 'end' || (position === 'intermediate' && !!throwing)) === (way === 'out')
  && ['message', 'multiple', 'parallel-multiple'].includes(subtype);

const match = (pattern, text, index) => {
  pattern.lastIndex = index;
  return text.match(pattern);
};
const unquote = (text) => text.match(/^(["'\u2018\u201c])(.*)(["'\u2019\u201d])$/s)?.[2] ?? text;
const withArticle = (word) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
const decode = (text) => text
  .replace(/\\(["'])/g, '$1')
  .replace(/\\n|<br\s*\/?>/gi, '\n')
  .replace(/[#&](quot|amp|lt|gt|apos|\d{1,6});/g, (whole, name) => {
    const named = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'" };
    const code = Number(name);
    return named[name] ?? (code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : whole);
  });

/** Where the quoted text that starts at `i` ends, and what it says. */
function quotedAt(text, i) {
  const closing = QUOTES[text[i]];
  let end = i + 1;
  // An apostrophe inside a word does not close a single-quoted label.
  while (end < text.length) {
    const next = text[end];
    if ((next === closing || (closing === '\u201d' && next === '"'))
      && !((closing === "'" || closing === '\u2019') && /^[\p{L}\p{N}]/u.test(text.slice(end + 1)))) break;
    end += next === '\\' ? 2 : 1;
  }
  const closed = end < text.length;
  return { closed, raw: text.slice(i + 1, closed ? end : text.length), end: closed ? end + 1 : text.length };
}

/**
 * The address of a link when it is safe to follow, else undefined: http, https, mailto or relative,
 * with nothing in it that hides another one. The same rule as `safeHref` in the application.
 */
const HIDING = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}<>]/u;
const JOINERS = /[\u200c\u200d]/g;
const NAMED = { colon: ':', tab: '\t', newline: '\n', sol: '/', bsol: '\\', num: '#', percnt: '%', amp: '&', lt: '<', gt: '>' };
function unwrapped(text) {
  let out = text
    .replace(/&#(?:x([\da-f]{1,6})|(\d{1,7}));?|#(\d{1,7});/gi, (whole, hex, html, mermaid) => {
      const code = hex ? parseInt(hex, 16) : Number(html ?? mermaid);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .replace(/[&#]([a-z]{2,8});/gi, (whole, name) => NAMED[name.toLowerCase()] ?? whole);
  try { out = decodeURIComponent(out); } catch { /* A lone percent sign stands for itself. */ }
  return out.replace(new RegExp(HIDING, 'gu'), '').replace(/\\[nrt]/g, '').trim();
}
export function safeHref(written) {
  const href = written.trim();
  let form = href.replace(JOINERS, '');
  if (!form || HIDING.test(form)) return undefined;
  for (let layer = 0; layer < 8; layer++) {
    const scheme = form.match(/^([a-z][a-z\d+.-]*):/i)?.[1].toLowerCase();
    if (/^[\\/]{2}/.test(form) || (scheme && !['http', 'https', 'mailto'].includes(scheme))) return undefined;
    const next = unwrapped(form);
    if (next === form) return href;
    form = next;
  }
  return undefined;
}

function lex(text) {
  const out = [];
  const lastArrow = text.lastIndexOf('-->');
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (/\s/.test(char)) { i++; continue; }
    if (text.startsWith('%%', i)) break;
    if (QUOTES[char]) {
      const { raw, closed, end } = quotedAt(text, i);
      out.push({ type: 'label', text: decode(raw), closed });
      i = end;
      continue;
    }
    const word = match(WORD, text, i);
    if (word) { out.push({ type: 'word', text: word[0] }); i += word[0].length; continue; }
    if (char === '{' || char === '}') { out.push({ type: char, text: char }); i++; continue; }
    if (char === ':') {
      out.push({ type: ':', text: char });
      i++;
      // After a flow comes its label. Without quotes it takes the rest of the line.
      if (out.some((item) => item.type === 'flow')) {
        const start = i + text.slice(i).match(/^\s*/)[0].length;
        if (QUOTES[text[start]]) { i = start; continue; }
        const comment = text.indexOf('%%', start);
        const words = (comment < 0 ? text.slice(start) : text.slice(start, comment)).trimEnd();
        if (words) out.push({ type: 'label', text: decode(words), closed: true, bare: true });
        break;
      }
      continue;
    }
    const labeled = i < lastArrow && match(LABELED_FLOW, text, i);
    if (labeled) {
      out.push({ type: 'flow', flow: 'sequence', label: decode(unquote(labeled[1])) });
      i += labeled[0].length;
      continue;
    }
    const operator = OPERATORS.find(([pattern]) => match(pattern, text, i));
    if (operator) {
      const [pattern, flow, instead] = operator;
      const found = match(pattern, text, i)[0];
      i += found.length;
      const pipe = match(/\s*\|([^|]*)\|/y, text, i);
      if (pipe) i += pipe[0].length;
      out.push({ type: 'flow', flow, text: found, instead, label: pipe ? decode(unquote(pipe[1].trim())) : undefined });
      continue;
    }
    const junk = match(/[^\s\w"'{}:]+|./suy, text, i)[0];
    out.push({ type: 'junk', text: junk });
    i += junk.length;
  }
  return out;
}

/** What follows `click` in a line, or undefined when it is not a link. */
function clickStatement(text) {
  let i = 0;
  const skip = (to) => { i = to + text.slice(to).match(/^\s*/)[0].length; };
  const readLabel = () => {
    if (!QUOTES[text[i]]) return undefined;
    const { raw, closed, end } = quotedAt(text, i);
    skip(end);
    return closed ? raw : undefined;
  };
  const id = match(WORD, text, 0)?.[0];
  if (!id) return undefined;
  skip(id.length);
  if (/^href(?=[\s"'\u201c\u201d]|$)/.test(text.slice(i))) skip(i + 4);
  const address = readLabel();
  if (address === undefined) return undefined;
  const said = QUOTES[text[i]] ? readLabel() : '';
  if (said === undefined) return undefined;
  const tip = decode(said).trim();
  const target = match(/_(?:self|blank|parent|top)(?=\s|%%|$)/y, text, i)?.[0];
  if (target) skip(i + target.length);
  if (i < text.length && !text.startsWith('%%', i)) return undefined;
  const href = safeHref(address);
  return { id, ...(href ? { href } : {}), ...(tip ? { tip } : {}), ...(target ? { target } : {}) };
}

/**
 * Read process-map text. Never throws: every problem is in `issues`.
 *
 * @param {string} source
 * @returns {{ valid: boolean, issues: Array<{severity: 'error'|'warning', code: string, message: string, line: number, element?: string}>,
 *   nodes: object[], flows: object[], pools: object[], lanes: object[], groups: object[], views: Array<{id: string, view: 'collapsed'|'expanded', line: number}>,
 *   links: Array<{id: string, href?: string, tip?: string, target?: string, line: number}>,
 *   title: string|null, accTitle: string|null, accDescr: string|null }}
 */
export function readBpmnBeta(source) {
  const issues = [];
  const nodes = [];
  const flows = [];
  const pools = [];
  const lanes = [];
  const groups = [];
  const views = [];
  const links = [];
  const meta = { title: null, accTitle: null, accDescr: null };
  const declared = new Map();
  const counters = {};
  const stack = [];
  let line = 0;
  let headerSeen = false;
  let frontTitle = null;
  let trace = null;
  /** Trace comments with no element below them to name. */
  const strayTraces = [];
  const dropTrace = () => {
    if (trace) strayTraces.push(trace);
    trace = null;
  };
  let inDirective = false;
  let inFrontMatter = false;
  let description = null;
  /** A block written without braces holds nothing, so nothing may be indented under it. */
  let bare = null;
  let previous = null;

  const report = (code, message, extra = {}) => issues.push({ severity: 'error', code, message, line, ...extra });
  const warn = (code, message, extra = {}) => report(code, message, { severity: 'warning', ...extra });
  // The space keeps a made-up id apart from anything an author can write.
  const generatedId = (keyword) => `${keyword} ${(counters[keyword] = (counters[keyword] ?? 0) + 1)}`;
  const inside = (type) => stack.findLast((block) => block.type === type);
  /** The sub-process that a lane at this place divides, when it is not a lane of the pool itself. */
  const divided = (blocks) => {
    const holder = blocks.findLast((block) => block.type !== 'group');
    return holder?.type === 'subprocess' ? holder.id : undefined;
  };
  const claim = (space, id) => {
    const key = `${space}\0${id}`;
    const first = declared.get(key);
    if (first !== undefined) {
      report('DUPLICATE_ID', `The id "${id}" is already used on line ${first}. Ids must be unique.`, { element: id });
      return false;
    }
    declared.set(key, line);
    return true;
  };
  /** A call with contents is a `subprocess` here: both hold a flow of their own. */
  const open = (type, id, word = type) => {
    if (stack.length === 20) report('NESTED_TOO_DEEP', 'Blocks are nested more than 20 deep.');
    stack.push({ type, id, word, line });
  };

  function declaration(items, indent) {
    const keyword = items[0].text;
    let rest = items.slice(1);
    let subtype;
    if (rest[0]?.type === ':') {
      if (rest[1]?.type !== 'word') return report('UNKNOWN_SUBTYPE', `Write a type after the colon, for example: ${keyword === 'task' ? 'task:user' : 'start:timer'}.`);
      subtype = rest[1].text;
      rest = rest.slice(2);
    }
    const boundary = keyword === 'boundary';
    let id;
    if (rest[0]?.type === 'word' && !(rest[0].text === 'on' && rest[1]?.type === 'word')) id = rest.shift().text;
    let label;
    const takeLabel = () => {
      if (rest[0]?.type !== 'label') return;
      if (!rest[0].closed) report('UNTERMINATED_LABEL', 'This label has no closing quote.');
      label = rest.shift().text;
    };
    takeLabel();
    let host;
    if (boundary && rest[0]?.text === 'on' && rest[1]?.type === 'word') {
      host = rest[1].text;
      rest = rest.slice(2);
      if (label === undefined) takeLabel();
    }
    let nonInterrupting = false;
    if (boundary && rest[0]?.text === 'non-interrupting') { nonInterrupting = true; rest.shift(); }
    let markers = [];
    if (ACTIVITIES.includes(keyword)) {
      const end = rest.findIndex((item) => item.type !== 'word');
      const marks = rest.slice(0, end < 0 ? rest.length : end);
      if (marks.every((item) => MARKERS.includes(item.text))) {
        markers = rest.splice(0, marks.length).map((item) => item.text);
        if (markers.length && label === undefined) takeLabel();
      }
    }
    const brace = rest[0]?.type === '{';
    if (brace) rest.shift();
    const closed = brace && rest[0]?.type === '}';
    if (closed) rest.shift();
    if (rest.length) report('UNEXPECTED_TEXT', `Unexpected text after this statement: ${rest.map((item) => item.text).join(' ')}. Labels go in double quotes, and a trigger or task type follows a colon (start:message, task:user).`);
    if (TRIGGERS[id] && label !== undefined && !subtype && EVENTS.includes(keyword)) {
      warn('TRIGGER_READ_AS_ID', `"${id}" is read as this event's id. For a ${id} trigger write ${keyword}:${id} followed by an id.`);
    }

    if (BLOCKS.includes(keyword)) {
      if (subtype) report('UNKNOWN_SUBTYPE', `A ${keyword} has no types.`);
      const pool = inside('pool');
      const parentId = keyword === 'lane' ? divided(stack) : undefined;
      if (keyword === 'pool' && stack.length) report('NESTED_POOL', 'A pool cannot be inside another block.');
      if (keyword === 'lane' && parentId === undefined) {
        if (inside('lane')) report('NESTED_LANE', 'Lanes are one level deep.');
        else if (!pool) report(brace ? 'LANE_OUTSIDE_POOL' : 'OTHER_SPELLING', 'A lane must be inside a pool block or a sub-process: pool p1 "Name" { lane l1 "Role" { ... } }.');
      }
      const around = keyword === 'lane' ? stack.at(-1) : undefined;
      if (around?.type === 'group' && (parentId !== undefined || (pool && !inside('lane'))) && groups.some((group) => group.id === around.id)) {
        warn('LANE_IN_GROUP', 'A group holds elements, not lanes. This lane is drawn outside the group, and the frame goes around what stands in the lane. To group elements of one lane, put the group inside the lane.');
      }
      const outer = keyword === 'group' && stack.findLast((block) => block.type === 'group' || block.type === 'subprocess');
      // A block on a task is read as a group too, and that one is reported already.
      const nested = outer && outer.type === 'group' && groups.find((group) => group.id === outer.id);
      if (nested) {
        report('NESTED_GROUP', 'A group cannot hold another group.');
        nested.nested = true;
      }
      const name = id ?? generatedId(keyword);
      if (id) claim(keyword === 'lane' ? `lane:${parentId === undefined ? pool?.id : `inside ${parentId}`}` : keyword === 'pool' ? 'pool' : 'node', id);
      const entry = { id: name, label: label ?? id ?? '', line };
      if (keyword === 'pool') pools.push(entry);
      else if (keyword === 'lane') lanes.push({ ...entry, poolId: pool?.id, parentId });
      else groups.push({ ...entry, parentId: inside('subprocess')?.id, nested: nested ? true : undefined });
      if (!brace) bare = { indent, keyword };
      else if (!closed) open(keyword, name);
      previous = brace ? null : { type: keyword, id: name };
      return;
    }

    const name = id ?? generatedId(keyword);
    if (id && !claim('node', id)) return;
    if (id && KEYWORDS.has(id)) warn('KEYWORD_AS_ID', `"${id}" is a keyword, and here it is read as this element's id. Give the element an id of its own, for example ${id}1.`);
    const kind = EVENTS.includes(keyword) ? 'event' : GATEWAYS[keyword] ? 'gateway' : keyword;
    const lane = inside('lane');
    const node = {
      id: name, kind, subtype: GATEWAYS[keyword], label: label ?? (kind === 'event' || kind === 'gateway' ? '' : id ?? ''),
      laneId: lane?.id, laneParentId: lane && divided(stack.slice(0, stack.indexOf(lane))), poolId: inside('pool')?.id, parentId: inside('subprocess')?.id, groupId: inside('group')?.id, line, trace,
    };
    trace = null;
    if (kind === 'event') {
      node.position = keyword === 'throw' || boundary ? 'intermediate' : keyword;
      if (keyword === 'throw') node.throwing = true;
      if (subtype && subtype !== 'none') {
        if (!TRIGGERS[subtype]) report('UNKNOWN_SUBTYPE', `There is no "${subtype}" event. Use one of: ${Object.keys(TRIGGERS).join(', ')}.`);
        else if (!TRIGGERS[subtype].includes(keyword)) report('TRIGGER_NOT_ALLOWED', `BPMN does not draw ${withArticle(subtype)} trigger on ${withArticle(keyword)} event. It belongs on: ${TRIGGERS[subtype].join(', ')}.`);
        else node.subtype = subtype;
      }
      if (boundary) {
        node.boundary = true;
        node.attachedTo = host;
        if (nonInterrupting) node.nonInterrupting = true;
        if (nonInterrupting && ALWAYS_SOLID.includes(node.subtype)) report('TRIGGER_NOT_ALLOWED', `BPMN has no non-interrupting ${node.subtype} event. Remove non-interrupting.`);
      }
    } else if (keyword === 'task' && subtype) {
      const type = TASK_ALIASES[subtype.toLowerCase()] ?? subtype;
      if (TASK_TYPES.includes(type)) node.subtype = type;
      else report('UNKNOWN_SUBTYPE', `There is no "${subtype}" task. Use one of: ${TASK_TYPES.join(', ')}.`);
    } else if (keyword === 'call' && subtype) {
      const type = TASK_ALIASES[subtype.toLowerCase()] ?? subtype;
      if (GLOBAL_TASK_TYPES.includes(type)) node.subtype = type;
      else report('UNKNOWN_SUBTYPE', `A call runs a process, or one of these tasks: ${GLOBAL_TASK_TYPES.join(', ')}. BPMN has no global "${subtype}" task.`);
    } else if (subtype) {
      if (keyword === 'data' && DATA_ROLES.includes(subtype)) node.subtype = subtype;
      else report('UNKNOWN_SUBTYPE', keyword === 'data' ? `There is no "${subtype}" data object. Use ${DATA_ROLES.join(', ')}.` : `"${keyword}" has no "${subtype}" type.`);
    }
    for (const marker of markers) {
      if (marker === 'compensation') node.compensation = true;
      else if (!node.repeat) node.repeat = marker;
      else report('UNEXPECTED_TEXT', `An activity repeats in one way. Keep ${node.repeat} or ${marker}.`);
    }
    nodes.push(node);
    previous = null;
    if (keyword === 'subprocess' || (keyword === 'call' && !node.subtype)) {
      if (brace) {
        if (!closed) open('subprocess', name, keyword);
      } else {
        bare = { indent, keyword };
        previous = { type: 'subprocess', id: name, word: keyword };
      }
    } else if (brace) {
      report('UNEXPECTED_TEXT', keyword === 'call' ? `A task has no contents. Remove { after this call, or write call without :${node.subtype}.`
        : `Only pool, lane, group, subprocess and call can open a block. Remove { after this ${keyword}.`);
      if (!closed) open('group', name);
    }
  }

  function flowStatement(items) {
    const colon = items.findIndex((item) => item.type === ':');
    const chain = colon < 0 ? items : items.slice(0, colon);
    const suffix = colon < 0 ? undefined : items[colon + 1];
    if (colon >= 0 && !suffix) report('INVALID_FLOW', 'Write the label after the colon, for example: g1 --> t1: "yes".');
    const bad = chain.length < 3 || chain.length % 2 === 0
      || chain.some((item, i) => item.type !== (i % 2 ? 'flow' : 'word'));
    if (bad) return report('INVALID_FLOW', 'Declare elements on their own lines, then write flows as: source --> target: "label".');
    if (suffix?.type === 'label') {
      const extra = items.slice(colon + 2);
      if (!suffix.closed) report('UNTERMINATED_LABEL', 'This label has no closing quote.');
      else if ((suffix.bare && ARROW.test(suffix.text)) || extra.some((item) => item.type === 'flow')) {
        report('INVALID_FLOW', 'A label ends its flow. Write the next flow on a new line.');
      } else if (extra.length) report('UNEXPECTED_TEXT', `Unexpected text after this label: ${extra.map((item) => item.text).join(' ')}`);
    }
    for (let i = 1; i < chain.length; i += 2) {
      const op = chain[i];
      if (op.flow === 'other') { report('OTHER_SPELLING', `Write ${op.instead} instead of ${op.text}.`); continue; }
      const last = i === chain.length - 2;
      if (last && op.label && suffix?.type === 'label' && suffix.text) report('INVALID_FLOW', 'This flow has two labels. Keep one.');
      const label = op.label || (last && suffix?.type === 'label' ? suffix.text : undefined);
      const kind = op.flow === 'directed' ? 'association' : op.flow === 'sequence' && label ? 'conditional' : op.flow;
      if (kind === 'message' && stack.length) return report('MESSAGE_FLOW_INSIDE_BLOCK', 'Message flows (~~>) go at the top level, outside every block.');
      flows.push({ source: chain[i - 1].text, target: chain[i + 1].text, kind, label: label || undefined, directed: op.flow === 'directed' || undefined, line });
    }
  }

  /** A second title or description replaces the first, which the author should know. */
  const once = (name) => {
    const first = declared.get(`line\0${name}`);
    if (first !== undefined) warn('REPEATED_LINE', `This replaces the ${name} on line ${first}.`);
    declared.set(`line\0${name}`, line);
  };

  const rows = String(source).split(/\r\n?|\n/);
  for (const raw of rows) {
    line++;
    let text = raw;
    /** Leaves out the start of the line, so what follows on it is still read. */
    const skip = (to) => { text = ' '.repeat(to) + raw.slice(to); };
    if (inFrontMatter) {
      if (/^title:\s/.test(raw)) {
        const value = raw.slice(6).trim();
        const quoted = value.match(/^"([^"]*)"|^'([^']*)'/);
        frontTitle = quoted ? quoted[1] ?? quoted[2] : value.split(/\s#/, 1)[0].trimEnd();
      }
      if (raw.trim() === '---') inFrontMatter = false;
      continue;
    }
    if (inDirective) {
      const end = raw.indexOf('}%%');
      if (end < 0) continue;
      inDirective = false;
      skip(end + 3);
    }
    if (description) {
      const end = raw.indexOf('}');
      if (end < 0) { description.push(raw.trim()); continue; }
      description.push(raw.slice(0, end).trim());
      meta.accDescr = decode(description.filter(Boolean).join('\n'));
      description = null;
      skip(end + 1);
    }
    // A directive is removed wherever it stands, and the rest of its line is read.
    for (let found = text.match(/^\s*%%\{/); found; found = text.match(/^\s*%%\{/)) {
      const end = raw.indexOf('}%%', found[0].length - 3);
      if (end < 0) {
        const later = rows.slice(line).join('\n');
        const [close, next] = [later.indexOf('}%%'), later.indexOf('%%{')];
        if (close >= 0 && (next < 0 || close < next)) inDirective = true;
        else warn('UNCLOSED_DIRECTIVE', 'This %%{ is never closed with }%%. This line is skipped, and the lines after it are read as usual.');
      }
      skip(end < 0 ? raw.length : end + 3);
    }
    const body = text.trim();
    const indent = text.length - text.trimStart().length;
    if (!body) continue;
    if (!headerSeen && body === '---') { inFrontMatter = true; continue; }
    if (body.startsWith('%%')) {
      const next = body.match(/^%%\s*pns:(\S+)$/)?.[1];
      if (next) dropTrace();
      trace = next ?? trace;
      continue;
    }
    if (!headerSeen) {
      headerSeen = true;
      const header = body.match(HEADER);
      if (header) {
        if (header[1] === 'bpmn-beta') warn('OLD_KEYWORD', 'Start the diagram with process-map, which draws the same. The word bpmn-beta is proposed for Mermaid\'s own BPMN diagram.');
        if (header[2] && header[2] !== 'LR') warn('DIRECTION_IGNORED', `Only left to right is drawn. ${header[2]} is ignored.`);
        continue;
      }
      report('MISSING_HEADER', 'The first line must be process-map.');
      if (/^bpmn\b/i.test(body)) continue;
    } else if (body.match(HEADER)) { warn('REPEATED_LINE', 'The diagram has already started, so this line is ignored. Put a second diagram in a file of its own.'); continue; }

    const hashTrace = body.match(/^#\s*pns:(\S+)$/);
    if (hashTrace) {
      trace = hashTrace[1];
      report('OTHER_SPELLING', `"#" does not start a comment. Write: %% pns:${trace}`);
      continue;
    }
    const directive = body.match(/^(accTitle|accDescr)\s*:\s*(.*)$/);
    if (directive) { once(directive[1]); meta[directive[1]] = decode(directive[2].replace(/(^|\s)%%.*$/, '').trim()); continue; }
    const block = body.match(/^accDescr\s*\{\s*(.*)$/);
    if (block) {
      once('accDescr');
      const end = block[1].indexOf('}');
      if (end < 0) { description = [block[1]]; continue; }
      meta.accDescr = decode(block[1].slice(0, end).trim());
      const rest = block[1].slice(end + 1).trim();
      if (rest && !rest.startsWith('%%')) report('UNEXPECTED_TEXT', `Unexpected text after this statement: ${rest}`);
      continue;
    }
    const title = body.match(/^title(?:\s*:\s*|\s+|$)/);
    if (title && !OPERATORS.some(([pattern]) => match(pattern, body, title[0].length)) && !match(LABELED_FLOW, body, title[0].length)) {
      once('title');
      meta.title = decode(unquote(body.slice(title[0].length).replace(/(^|\s)%%.*$/, '').trim()));
      continue;
    }

    const folding = body.match(VIEW);
    if (folding) {
      const [, id, data, rest] = folding;
      const view = data.match(/^@\{\s*(["']?)view\1\s*:\s*(["']?)(collapsed|expanded)\2\s*\}$/)?.[3];
      if (!view || !/^\s*(%%.*)?$/.test(rest)) report('INVALID_VIEW', `Write one of these on a line of its own: ${id}@{ view: collapsed } or ${id}@{ view: expanded }.`);
      else views.push({ id, view, line });
      continue;
    }

    // `click id href "address" "what is there" _blank`. `click --> x` is a flow.
    const click = body.match(/^click(?:\s+|$)/);
    if (click && !OPERATORS.some(([pattern]) => match(pattern, body, click[0].length)) && !match(LABELED_FLOW, body, click[0].length)) {
      const link = clickStatement(body.slice(click[0].length));
      if (!link) report('INVALID_LINK', 'Write the address and what is there in double quotes, on a line of its own: click t1 href "stories.md#t1" "Why this step".');
      else {
        if (!link.href) warn('LINK_REFUSED', 'This address is left out. A link can be a web address (https, http), a mailto address or a relative one.', { line, element: link.id });
        links.push({ ...link, line });
      }
      continue;
    }

    const items = lex(text);
    if (!items.length) continue;
    const first = items[0];
    if (bare && indent <= bare.indent) bare = null;

    if (first.type === '{' && items.length === 1) {
      if (previous) {
        open(previous.type, previous.id, previous.word);
        previous = null;
        bare = null;
      } else report('UNEXPECTED_TEXT', 'This { does not follow a pool, lane, group, subprocess or call.');
    } else if (first.type === '}') {
      dropTrace();
      if (stack.length) stack.pop();
      else report('UNEXPECTED_CLOSE_BRACE', 'Unexpected } because no block is open.');
      if (items.length > 1) report('UNEXPECTED_TEXT', 'Put } on a line of its own.');
      bare = null;
      previous = null;
    } else if (items.some((item) => item.type === 'flow')) {
      if (first.type === 'word' && KEYWORDS.has(first.text) && items[1]?.type !== 'flow') {
        report('INVALID_FLOW', 'Declare elements on their own lines, then connect their ids.');
      } else {
        dropTrace(); // it names an element, and this line declares none
        flowStatement(items);
      }
    } else if (first.type === 'word' && KEYWORDS.has(first.text)) {
      if (bare && indent > bare.indent && first.text !== 'boundary') {
        report('OTHER_SPELLING', `This line is indented under a ${bare.keyword} that has no braces. Write the ${bare.keyword} as a block: { on its line and } after its contents.`);
      }
      if (['pool', 'lane', 'group'].includes(first.text)) dropTrace();
      declaration(items, indent);
    } else {
      report('UNKNOWN_STATEMENT', `This line is not a process-map statement and was not read: ${body}`);
    }
  }

  dropTrace();
  line = 1;
  for (const block of stack) report('UNCLOSED_BLOCK', `This ${block.word} is never closed. Add } on its own line.`, { line: block.line });
  if (description) report('UNCLOSED_BLOCK', 'accDescr { is never closed.');
  if (!headerSeen) report('MISSING_HEADER', 'The first line must be process-map.');
  if (frontTitle) meta.title = frontTitle;

  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (const node of nodes) {
    if (!node.boundary) continue;
    const host = byId.get(node.attachedTo);
    if (host && ACTIVITIES.includes(host.kind)) {
      // It stands where its host stands, also when it is written in the host's own block.
      Object.assign(node, { laneId: host.laneId, laneParentId: host.laneParentId, poolId: host.poolId, parentId: host.parentId, groupId: host.groupId });
    } else {
      report('BOUNDARY_WITHOUT_HOST', `Boundary event "${node.id}" needs a task, subprocess or call to sit on: boundary:timer ${node.id} on t1.`, { line: node.line, element: node.id });
      node.attachedTo = undefined;
    }
  }
  for (const group of groups) {
    if (!group.nested && !nodes.some((node) => node.groupId === group.id)) warn('EMPTY_GROUP', 'This group has no elements, so nothing is drawn for it.', { line: group.line });
  }
  // Expanded means that something is drawn inside, as the application has it.
  for (const { parentId } of [...nodes, ...lanes]) {
    const parent = byId.get(parentId);
    if (parent) parent.expanded = true;
  }
  for (const { id, view, line: on } of views) {
    const node = byId.get(id);
    if (node?.expanded) continue;
    if (node && ACTIVITIES.includes(node.kind)) warn('NOTHING_TO_FOLD', `"${id}" has no contents, so there is nothing to ${view === 'collapsed' ? 'fold' : 'open'}. Only a subprocess or call with a { } block has.`, { line: on, element: id });
    else report('INVALID_VIEW', `"${id}" is not the id of a subprocess or call.`, { line: on, element: id });
  }
  const linked = new Map();
  for (const { id, line: on } of links) {
    const node = byId.get(id);
    if (!node || ARTIFACTS.includes(node.kind)) report('INVALID_LINK', `"${id}" is not the id of an event, an activity or a gateway, so it cannot have a link.`, { line: on, element: id });
    else if (linked.has(id)) warn('REPEATED_LINE', `This replaces the link of ${id} on line ${linked.get(id)}.`, { line: on, element: id });
    linked.set(id, on);
  }
  checkConnections();
  issues.sort((a, b) => a.line - b.line);
  return { valid: !issues.some((i) => i.severity === 'error'), issues, nodes, flows, pools, lanes, groups, views, links, strayTraces, ...meta };

  /** The rules the application warns about, under the same codes. */
  function titleOf(id) {
    return byId.get(id)?.label || id;
  }

  function checkConnections() {
    const poolIds = new Set(pools.map((pool) => pool.id));
    const sequence = flows.filter((f) => SEQUENCE.includes(f.kind));
    for (const flow of flows) {
      const at = { line: flow.line };
      for (const id of [flow.source, flow.target]) {
        if (!byId.has(id) && !(flow.kind === 'message' && poolIds.has(id))) {
          report('UNDEFINED_NODE_REF', `Flow uses "${id}", which nothing declares.`, { ...at, element: id });
        }
      }
      const src = byId.get(flow.source);
      const tgt = byId.get(flow.target);
      const artifact = [src, tgt].find((n) => n && ARTIFACTS.includes(n.kind));
      if (artifact && flow.kind !== 'association') {
        warn('FLOW_ON_ARTIFACT', artifact.kind === 'note'
          ? `Note "${titleOf(artifact.id)}" is not a step of the process. Connect it with ---.`
          : `Data "${titleOf(artifact.id)}" is not a step of the process. Connect it with ..> in the direction it moves.`, at);
        continue;
      }
      if (flow.kind === 'message') {
        const from = src ? src.poolId : flow.source;
        // Elements outside every pool belong to one process, whose pool is not drawn.
        if (from === (tgt ? tgt.poolId : flow.target)) warn('MESSAGE_FLOW_SAME_POOL', `The message from "${titleOf(flow.source)}" to "${titleOf(flow.target)}" stays inside one ${from === undefined ? 'process' : 'pool'}. Use -->.`, at);
        const gateway = [src, tgt].find((n) => n?.kind === 'gateway');
        if (gateway) warn('MESSAGE_FLOW_ON_GATEWAY', `A message flow cannot connect to gateway "${titleOf(gateway.id)}". Use a task or an event.`, at);
        if (src?.kind === 'event' && !carriesMessage(src, 'out')) warn('MESSAGE_FLOW_ON_EVENT', `Event "${titleOf(src.id)}" cannot send a message. Only throw:message and end:message can.`, at);
        if (tgt?.kind === 'event' && !carriesMessage(tgt, 'in')) warn('MESSAGE_FLOW_ON_EVENT', `Event "${titleOf(tgt.id)}" cannot receive a message. Only start:message, intermediate:message and boundary:message can.`, at);
        continue;
      }
      if (!SEQUENCE.includes(flow.kind) || !src || !tgt) continue;
      if (src.poolId !== tgt.poolId) warn('CROSS_POOL_SEQUENCE_FLOW', `The sequence flow from "${titleOf(src.id)}" to "${titleOf(tgt.id)}" crosses pools. Use ~~>.`, at);
      if (src.parentId !== tgt.parentId) {
        const border = byId.get(src.parentId ?? tgt.parentId)?.kind === 'call' ? 'call' : 'sub-process';
        warn('FLOW_CROSSES_SUBPROCESS', `The flow from "${titleOf(src.id)}" to "${titleOf(tgt.id)}" crosses a ${border} border. Connect the ${border} itself.`, at);
      }
      const handler = [src, tgt].find((n) => n.compensation);
      if (handler) warn('COMPENSATION_IN_FLOW', `"${titleOf(handler.id)}" undoes another activity, so it stands outside the flow. Lead to it from a boundary:compensation event with ..>.`, at);
      if (tgt.kind === 'event' && (tgt.position === 'start' || tgt.attachedTo !== undefined)) warn('START_EVENT_INFLOW', `Nothing can flow into the ${tgt.position === 'start' ? 'start' : 'boundary'} event "${titleOf(tgt.id)}".`, at);
      if (src.kind === 'event' && src.position === 'end') warn('END_EVENT_OUTFLOW', `End event "${titleOf(src.id)}" has an outgoing sequence flow.`, at);
    }

    for (const flow of sequence.filter((f) => f.kind === 'default')) {
      const source = byId.get(flow.source);
      if (!source) continue;
      if (source.kind === 'event' || (source.kind === 'gateway' && ['and', 'event'].includes(source.subtype))) {
        warn('DEFAULT_FLOW_NOT_ALLOWED', `"${titleOf(source.id)}" cannot have a default flow (==>), because it does not choose a path by condition. Use -->.`, { line: flow.line });
        continue;
      }
      const first = sequence.find((other) => other.kind === 'default' && other.source === flow.source);
      if (first !== flow) {
        warn('DEFAULT_FLOW_TWICE', `"${titleOf(source.id)}" already has a default flow (==>), on line ${first.line}. Keep one of them, and write the others as --> with a label.`, { line: flow.line });
      } else if (!sequence.some((other) => other !== flow && other.source === flow.source)) {
        warn('DEFAULT_FLOW_ALONE', `The default flow (==>) is the only way out of "${titleOf(source.id)}", so there is nothing to choose. Use --> or add the other paths.`, { line: flow.line });
      }
    }

    const connected = new Set(flows.flatMap((f) => [f.source, f.target]));
    for (const node of nodes) {
      const at = { line: node.line, element: node.id };
      const out = flows.filter((f) => f.source === node.id && f.kind !== 'message');
      if (node.kind !== 'note' && node.attachedTo === undefined && !connected.has(node.id)) {
        warn('ORPHAN_NODE', `"${node.label || node.id}" (${node.kind}) is not connected to anything.`, at);
      }
      if (node.attachedTo !== undefined) {
        const wrong = !node.subtype ? 'has no trigger, so nothing sets it off. Write boundary:timer or another trigger.'
          : node.subtype === 'cancel' && byId.get(node.attachedTo)?.kind !== 'subprocess' ? 'can only sit on a sub-process.'
            : node.subtype === 'compensation' && out.some((f) => SEQUENCE.includes(f.kind)) ? 'leads to its handler with ---, not with a sequence flow.' : null;
        if (wrong) {
          warn('BOUNDARY_EVENT_MISUSED', `Boundary event "${node.label || node.id}" ${wrong}`, at);
          continue;
        }
      }
      // Compensation leads to its handler by an association, or stands alone.
      if (node.attachedTo !== undefined && node.subtype !== 'compensation' && !out.length) {
        warn('BOUNDARY_EVENT_NO_OUTFLOW', `Nothing follows boundary event "${node.label || node.id}". Add the flow for what happens then.`, at);
      }
      if (node.kind !== 'gateway') continue;
      if (sequence.filter((f) => f.target === node.id).length > 1 && sequence.filter((f) => f.source === node.id).length > 1) {
        warn('UNBALANCED_GATEWAY', `Gateway "${node.label || node.id}" joins and splits at once. Use one gateway to join and another to split.`, at);
      }
      if (node.subtype !== 'event') continue;
      for (const flow of out.filter((f) => SEQUENCE.includes(f.kind))) {
        const target = byId.get(flow.target);
        if (!target || (target.kind === 'event' && target.position === 'intermediate' && !target.throwing) || (target.kind === 'task' && target.subtype === 'receive')) continue;
        warn('EVENT_GATEWAY_TARGET', `Event-based gateway "${node.label || node.id}" waits for an event, and "${target.label || target.id}" is not one. Put an intermediate event or a task:receive between them.`, { line: flow.line });
      }
    }
    checkJoins(sequence);
  }

  /** A choice takes one of its paths, so a gateway that waits for two of them never goes on. */
  function checkJoins(sequence) {
    const into = (id) => sequence.filter((f) => f.target === id);
    const joins = nodes.filter((n) => n.kind === 'gateway' && n.subtype === 'and' && into(n.id).length > 1);
    if (!joins.length) return;
    const starts = nodes.filter((n) => n.attachedTo === undefined && !into(n.id).length).map((n) => n.id);
    /** Every element the work can reach, with or without one flow. */
    const reach = (without) => {
      const seen = new Set(starts);
      for (const id of seen) {
        for (const f of sequence) if (f.source === id && f !== without) seen.add(f.target);
        for (const n of nodes) if (n.attachedTo === id) seen.add(n.id);
      }
      return seen;
    };
    const all = reach();
    const choices = nodes
      .filter((n) => n.kind === 'gateway' && ['xor', 'event'].includes(n.subtype))
      .map((node) => ({ node, ways: sequence.filter((f) => f.source === node.id).map((way) => ({ way, left: reach(way) })) }))
      .filter(({ ways }) => ways.length > 1);
    /** Every element the work can come to from one element, before a join brings parallel work together. */
    const onward = (from) => {
      const seen = new Set([from]);
      for (const id of seen) {
        if (joins.some((j) => j.id === id)) continue;
        for (const f of sequence) if (f.source === id) seen.add(f.target);
        for (const n of nodes) if (n.attachedTo === id) seen.add(n.id);
      }
      return seen;
    };
    const splits = nodes
      .filter((n) => all.has(n.id) && (n.kind !== 'gateway' || !['xor', 'event'].includes(n.subtype)))
      .map(({ id }) => ({ id, ways: [...sequence.filter((f) => f.source === id).map((f) => f.target), ...nodes.filter((n) => n.attachedTo === id && n.nonInterrupting).map((n) => n.id)] }))
      .filter(({ ways }) => ways.length > 1);
    /** Parallel work can come to this choice more than once, and take each of its paths. */
    const repeats = (choice) => splits.some(({ id, ways }) => {
      const back = ways.filter((way) => onward(way).has(choice)).length;
      return back > 1 || (back === 1 && onward(choice).has(id));
    });
    for (const join of joins) {
      const paths = into(join.id).filter((f) => all.has(f.source));
      const choice = choices.find(({ node, ways }) => ways.filter(({ way, left }) => paths.some((path) => path === way || !left.has(path.source))).length > 1 && !repeats(node.id));
      if (choice) warn('JOIN_NEVER_COMPLETES', `Gateway "${titleOf(join.id)}" waits for every path into it, but "${titleOf(choice.node.id)}" takes only one of them, so it waits forever. Join the paths with xor.`, { line: join.line, element: join.id });
    }
  }
}
