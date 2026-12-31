/** Sequence diagrams: who says what to whom, in order. */
import type { Step, StepsOptions, WrittenSteps } from './types.ts';
import { capital, closed, heading, listed, named, plain } from './words.ts';

type Statement =
  | { kind: 'message'; ast?: string; from: string; to: string; text: string; arrow: string }
  | { kind: 'note'; placement: string; participants: readonly string[]; text: string }
  | { kind: 'fragment'; fragment: string; sections: readonly { label: string; statements: readonly Statement[] }[] }
  | { kind: 'rect'; statements: readonly Statement[] }
  | { kind: 'autonumber'; start?: number; step?: number; visible: boolean }
  | { kind: 'activation' };
interface SequenceModel {
  participants: readonly { id: string; label: string; kind: string; createdBy?: string; destroyedBy?: string }[];
  boxes?: readonly { label: string; participants: readonly string[] }[];
  statements: readonly Statement[];
  title?: string;
  accTitle?: string;
  accDescr?: string;
}

/** The kinds whose name says something to a reader who doesn't draw these. */
const KINDS: Readonly<Record<string, string>> = { actor: 'a person', database: 'a database', queue: 'a queue' };
const list = (names: string[]) => listed(names.map(name => [name])).join('');

export function writeSequence(model: SequenceModel, options: StepsOptions = {}): WrittenSteps {
  const names = new Map(model.participants.map(person => [person.id, plain(person.label) || person.id]));
  const name = (id: string) => names.get(id) ?? id;
  const joins = new Map(model.participants.filter(person => person.createdBy).map(person => [person.createdBy, person.id]));
  const leaves = new Map(model.participants.filter(person => person.destroyedBy).map(person => [person.destroyedBy, person.id]));
  /** "from\0to" of the solid messages so far, so a dotted one the other way reads as the reply. */
  let asked = new Set<string>();
  /** Every message counts, also while its number isn't drawn. */
  const counter = { at: 1, by: 1, shown: false };

  const message = (statement: Statement & { kind: 'message' }): string => {
    const { arrow, ast } = statement;
    const dotted = arrow.includes('dotted');
    const reverse = arrow.includes('reverse');
    const [from, to] = reverse ? [statement.to, statement.from] : [statement.from, statement.to];
    const text = plain(statement.text);
    const both = arrow.startsWith('bidirectional');
    const open = arrow.endsWith('_open');
    const replies = dotted && !both && !open && from !== to && asked.has(`${to}\0${from}`);
    if (!dotted && !open) asked.add(`${from}\0${to}`);
    const who = from === to ? `${name(from)}, on its own`
      : both ? `${name(from)} and ${name(to)}, to each other`
      : open ? `A line${dotted ? ' of dots' : ''} from ${name(from)} to ${name(to)}`
      : replies ? `${name(from)} replies to ${name(to)}` : `${name(from)} to ${name(to)}`;
    const marks = [dotted && !replies && !open ? 'dotted line' : '', arrow.includes('cross') ? 'the line ends in a cross' : '', arrow.includes('point') ? 'doesn’t wait for an answer' : ''].filter(Boolean);
    const lead = `${counter.shown ? `Message ${counter.at}. ` : ''}${capital(who)}${marks.length ? ` (${marks.join(', ')})` : ''}`;
    // Mermaid rounds to two decimals too.
    counter.at = Math.round((counter.at + counter.by) * 100) / 100;
    const [joining, leaving] = [joins.get(ast), leaves.get(ast)];
    return [closed(text ? `${lead}: ${text}` : lead), ...(joining ? [`${name(joining)} joins here.`] : []), ...(leaving ? [`${name(leaving)} leaves here.`] : [])].join(' ');
  };

  let id = 0;
  /** Messages and notes, however deep. Cases and repeats only hold them. */
  const told = (statements: readonly Statement[]): number => statements.reduce((sum, one) => sum + (one.kind === 'message' || one.kind === 'note' ? 1 : one.kind === 'rect' ? told(one.statements) : one.kind === 'fragment' ? one.sections.reduce((all, section) => all + told(section.statements), 0) : 0), 0);
  const line = (parts: string, prefix: string, at: number, inside: (number: string) => Step[] = () => [], deep = 0, n = 0): Step => {
    const number = `${prefix}${at}`;
    const own = `s${++id}`;
    const steps = inside(`${number}.`);
    return deep >= (options.depth ?? Infinity) && n ? { id: own, number, parts: [`${parts} ${n} ${n === 1 ? 'step' : 'steps'} inside, not shown.`], steps: [] } : { id: own, number, parts: [parts], steps };
  };
  const write = (statements: readonly Statement[], prefix: string, deep: number, from = 1): Step[] => {
    const steps: Step[] = [];
    const next = () => from + steps.length;
    for (const statement of statements) {
      if (statement.kind === 'message') steps.push(line(message(statement), prefix, next()));
      else if (statement.kind === 'note') {
        const who = list([...new Set(statement.participants)].map(name));
        steps.push(line(named(`Note ${statement.placement === 'over' ? (statement.participants.length > 1 ? 'for' : 'on') : 'beside'} ${who}`, plain(statement.text)), prefix, next()));
      } else if (statement.kind === 'rect') steps.push(...write(statement.statements, prefix, deep, next()));
      else if (statement.kind === 'autonumber') {
        // Mermaid keeps the number it has where the author gives 0.
        counter.at = statement.start || counter.at;
        counter.by = statement.step || (statement.start === undefined ? counter.by : 1);
        counter.shown = statement.visible;
      }
      else if (statement.kind === 'fragment') steps.push(fragment(statement, prefix, next(), deep));
    }
    return steps;
  };
  const fragment = ({ fragment: kind, sections }: Statement & { kind: 'fragment' }, prefix: string, at: number, deep: number): Step => {
    const [main, ...others] = sections;
    const label = plain(main?.label);
    const n = sections.reduce((all, section) => all + told(section.statements), 0);
    const known = asked;
    /** What is asked in a part that may not happen is no reason to call a later message its reply. */
    const apart = (write: () => Step[]) => { asked = new Set(known); const steps = write(); asked = known; return steps; };
    const body = (number: string) => (main ? write(main.statements, number, deep + 1) : []);
    /** One line for each part, with its own messages inside. */
    const parts = (words: (label: string, i: number) => string, maybe: boolean, of = sections, from = 1) => (number: string) => of.map((section, i) =>
      line(words(plain(section.label), i), number, from + i, inner => (maybe ? apart(() => write(section.statements, inner, deep + 2)) : write(section.statements, inner, deep + 2)), deep + 1, told(section.statements)));
    if (kind === 'alt' && others.length) return line('Only one of these happens.', prefix, at, parts((words, i) => (words || !i ? named(`Case ${i + 1}`, words) : 'Otherwise.'), true), deep, n);
    if (kind === 'par' || kind === 'par_over') return line('These happen at the same time.', prefix, at, parts((words, i) => named(`Part ${i + 1}`, words), false), deep, n);
    if (kind === 'critical') return line(named('This must happen', label), prefix, at, number => { const steps = body(number); return [...steps, ...parts(words => named('Or, in this case', words), true, others, steps.length + 1)(number)]; }, deep, n);
    if (kind === 'loop') return line(named('Repeat', label), prefix, at, body, deep, n);
    return line(kind === 'break' ? named('This can happen, and then the rest is skipped', label) : named('This may happen', label), prefix, at, number => apart(() => body(number)), deep, n);
  };

  const people = model.participants.map(person => `${name(person.id)}${KINDS[person.kind] ? ` (${KINDS[person.kind]})` : ''}`);
  const steps = write(model.statements, '', 0);
  const description = plain(model.accDescr);
  return {
    ...heading(model, 'Sequence diagram', [...(people.length ? [closed(`Taking part: ${list(people)}`)] : []), ...(model.boxes ?? []).map(box => closed(`${plain(box.label) || 'One group'}: ${list(box.participants.map(name))}`))]), ...(description ? { description } : {}),
    steps, notes: [],
  };
}
