import type { Step, StepPart } from './types.ts';

/** The names that Mermaid itself reads in a label. Any other one is drawn as it is written. */
const NAMED: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '', copy: '©', reg: '®', trade: '™', deg: '°', plusmn: '±', times: '×', divide: '÷', middot: '·', bull: '•',
  sect: '§', para: '¶', pound: '£', yen: '¥', cent: '¢', euro: '€', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  larr: '←', rarr: '→', uarr: '↑', darr: '↓', harr: '↔', rArr: '⇒', lArr: '⇐', hArr: '⇔', ne: '≠', le: '≤', ge: '≥', infin: '∞', check: '✓', hearts: '♥',
  colon: ':', semi: ';', vert: '|', verbar: '|', lpar: '(', rpar: ')', lsqb: '[', rsqb: ']', lcub: '{', rcub: '}', num: '#', excl: '!', quest: '?', commat: '@', equals: '=', plus: '+',
  comma: ',', period: '.', sol: '/', bsol: '\\', grave: '`', lowbar: '_', percnt: '%', dollar: '$', ast: '*',
};
/** Mermaid's parser turns `#name;` into `&name;`. Some models still hold the first. */
const decode = (text: string) => text.replace(/[&#](?:#?(\d{1,7})|#?x([\da-f]{1,6})|([a-z]{2,8}));/gi, (whole, dec, hex, name) => {
  if (name) return Object.hasOwn(NAMED, name) ? NAMED[name] : whole;
  const code = dec ? Number(dec) : Number.parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
});
// Characters that a reader can't see but that can turn the text around it backwards or hide it.
const HIDDEN = /[\p{Cc}\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu;
/** The tags that Mermaid reads in a label. It draws any other one as text, and so `List<Order>` keeps its words. */
const TAG = /<(?:\/?(?:b|strong|i|em|sub|sup|u|ins|s|strike|del|a)(?:\s[^<>]*)?|br(?:\s[^<>]*)?)\/?>/gi;
const IMAGE = /<img(?=[\s/>])[^<>]*>/gi;
const ICON = /\bfa[a-z]*:fa-([\w-]+)/g;

/** What is left of markdown when it is read out. An escaped sign is kept from being read as one. */
const unmarked = (text: string) => text
  .replace(/\\([!-/:-@[-`{-~])/g, (_, sign: string) => String.fromCharCode(0xe000 + sign.charCodeAt(0)))
  .replace(/!?\[([^[\]]*)\]\([^()]*\)/g, '$1').replace(/`([^`]+)`/g, '$1')
  .replace(/(\*\*|__)(?=\S)((?:(?!\1).){1,400}?)(?<=\S)\1/g, '$2').replace(/(^|[^\w*])([*_])(?=\S)([^*_]+?)(?<=\S)\2(?![\w*])/g, '$1$3')
  .replace(/[\ue000-\ue07f]/g, sign => String.fromCharCode(sign.charCodeAt(0) - 0xe000));

/** A label as a person would read it out: no markup, no icon names, no line breaks. */
export function plain(label: string | undefined, markdown = false): string {
  const quoted = /^"`([^`]*)`"$/.exec((label ?? '').trim())?.[1];
  // Between $$ and $$ stands TeX, where \n can begin a word such as \neq.
  let text = (quoted ?? label ?? '').split(/\$\$([\s\S]*?)\$\$/).map((part, i) => (i % 2 ? part
    : part.replace(/\\n|\s+/gi, ' ').replace(TAG, tag => (/^<br/i.test(tag) ? ' ' : '')).replace(IMAGE, tag => /\salt=(["'])(.*?)\1/i.exec(tag)?.[2] ?? ' '))).join('');
  // An icon is decoration beside words. Alone, its name is all there is to say.
  text = text.replace(ICON, '').trim() ? text.replace(ICON, ' ') : text.replace(ICON, (_, name: string) => name.replaceAll('-', ' '));
  return decode(markdown || quoted !== undefined ? unmarked(text) : text).replace(/\s+/g, ' ').replace(HIDDEN, '').trim();
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** A sentence of its own. A label can end in a question mark. */
export const closed = (text: string) => (/[.?!:\u2026。．？！：؟।]$/.test(text) ? text : `${text}.`);
export const named = (lead: string, label: string) => closed(label ? `${lead}: ${label}` : lead);
/** What is said before a colon, for a label that may already end in one. */
export const before = (label: string) => capital(label).replace(/[:.]$/, '');

type Said = StepPart | StepPart[];
export const say = (words: TemplateStringsArray, ...said: Said[]): StepPart[] => words
  .flatMap((word, i) => [word, ...(i < said.length ? [said[i]].flat() : [])]).filter(part => part !== '');
/** "step 3, step 5 and step 7" */
export const listed = (items: StepPart[][], last: 'and' | 'or' = 'and'): StepPart[] =>
  items.flatMap((item, i) => [...(i === 0 ? [] : [i === items.length - 1 ? ` ${last} ` : ', ']), ...item]);
export const sentence = (parts: StepPart[]): StepPart[] => {
  const [first, ...rest] = parts;
  return [typeof first === 'string' ? capital(first) : { ...first, text: capital(first.text) }, ...rest, '.'];
};

/** Sentences with a space between them, and as few parts as that takes. */
export function joined(sentences: StepPart[][]): StepPart[] {
  const parts: StepPart[] = [];
  sentences.filter(said => said.length).forEach((said, i) => {
    for (const part of i ? [' ', ...said] : said) {
      const last = parts.at(-1);
      if (typeof part === 'string' && typeof last === 'string') parts[parts.length - 1] = last + part;
      else parts.push(part);
    }
  });
  return parts;
}

/** The steps of a nested diagram, numbered below the step that holds it. */
export function below(steps: Step[], number: string, id: string): Step[] {
  return steps.map(step => ({
    ...step, id: `${id}/${step.id}`, number: `${number}.${step.number}`,
    parts: step.parts.map(part => (typeof part === 'string' ? part : { text: part.text.replace(/\d+(\.\d+)*$/, at => `${number}.${at}`), id: `${id}/${part.id}` })),
    steps: below(step.steps, number, id),
  }));
}

/** The title, and in `about` which type it is where the author's own title doesn't say. */
export function heading(model: { accTitle?: string; title?: string }, type: string, about: string[] = []): { title: string; about?: string[] } {
  const own = plain(model.accTitle) || plain(model.title);
  const lines = [...(own && !own.toLowerCase().includes(type.toLowerCase()) ? [`${type}.`] : []), ...about];
  return { title: own || type, ...(lines.length ? { about: lines } : {}) };
}
