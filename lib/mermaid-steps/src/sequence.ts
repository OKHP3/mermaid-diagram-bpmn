/** Sequence diagrams: who says what to whom, in order. */
import type { Step, StepsOptions, WrittenSteps } from './types.ts';
import { capital, closed, count, listed, named, plain } from './words.ts';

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

const KINDS: Readonly<Record<string, string>> = { actor: 'a person', boundary: 'a boundary', control: 'a control', entity: 'an entity', database: 'a database', collections: 'a collection', queue: 'a queue' };
const list = (names: string[]) => listed(names.map(name => [name])).join('');

export function writeSequence(model: SequenceModel, options: StepsOptions = {}): WrittenSteps {
  const names = new Map(model.participants.map(person => [person.id, plain(person.label) || person.id]));
  const name = (id: string) => names.get(id) ?? id;
  const joins = new Map(model.participants.filter(person => person.createdBy).map(person => [person.createdBy, person.id]));
  const leaves = new Map(model.participants.filter(person => person.destroyedBy).map(person => [person.destroyedBy, person.id]));
  /** "from\0to" of the solid messages so far, so a dotted one the other way reads as the reply. */
  const asked = new Set<string>();
  let counter: { at: number; by: number } | undefined;

  const message = (statement: Statement & { kind: 'message' }): string => {
    const { arrow, ast } = statement;
    const dotted = arrow.includes('dotted');
    const reverse = arrow.includes('reverse');
    const [from, to] = reverse ? [statement.to, statement.from] : [statement.from, statement.to];
    const text = plain(statement.text);
    const both = arrow.startsWith('bidirectional');
    const open = arrow.endsWith('_open');
    const replies = dotted && !both && !open && from !== to && asked.has(`${to}\0${from}`);
    if (!dotted) asked.add(`${from}\0${to}`);
    const who = from === to ? `${name(from)}, on its own`
      : both ? `${name(from)} and ${name(to)}, to each other`
      : open ? `A line${dotted ? ' of dots' : ''} from ${name(from)} to ${name(to)}`
      : replies ? `${name(from)} replies to ${name(to)}` : `${name(from)} to ${name(to)}`;
    const marks = [dotted && !replies && !open ? 'dotted line' : '', arrow.includes('cross') ? 'the line ends in a cross' : '', arrow.includes('point') ? 'without waiting' : ''].filter(Boolean);
    const lead = `${counter ? `Message ${counter.at}. ` : ''}${capital(who)}${marks.length ? ` (${marks.join(', ')})` : ''}`;
    if (counter) counter.at += counter.by;
    const [joining, leaving] = [joins.get(ast), leaves.get(ast)];
    return [closed(text ? `${lead}: ${text}` : lead), ...(joining ? [`${name(joining)} joins here.`] : []), ...(leaving ? [`${name(leaving)} leaves here.`] : [])].join(' ');
  };

  let id = 0;
  const line = (parts: string, prefix: string, at: number, inside: (number: string) => Step[] = () => [], deep = 0): Step => {
    const number = `${prefix}${at}`;
    const own = `s${++id}`;
    const steps = inside(`${number}.`);
    const n = count(steps);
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
      else if (statement.kind === 'autonumber') counter = statement.visible ? { at: statement.start ?? counter?.at ?? 1, by: statement.step ?? counter?.by ?? 1 } : undefined;
      else if (statement.kind === 'fragment') steps.push(fragment(statement, prefix, next(), deep));
    }
    return steps;
  };
  const fragment = ({ fragment: kind, sections }: Statement & { kind: 'fragment' }, prefix: string, at: number, deep: number): Step => {
    const [first, ...others] = sections;
    const label = plain(first?.label);
    const body = (section: { statements: readonly Statement[] }) => (number: string) => write(section.statements, number, deep + 1);
    /** One line for each part, with its own messages inside. */
    const parts = (words: (label: string, i: number) => string, of = sections) => (number: string) => of.map((section, i) => line(words(plain(section.label), i), number, i + 1, inner => write(section.statements, inner, deep + 2), deep + 1));
    if (kind === 'alt' && others.length) return line('Only one of these happens.', prefix, at, parts((words, i) => (words || !i ? named(`Case ${i + 1}`, words) : 'Otherwise.')), deep);
    if (kind === 'par' || kind === 'par_over') return line('These happen at the same time.', prefix, at, parts((words, i) => closed(words || `Part ${i + 1}`)), deep);
    if (kind === 'critical') {
      const options = parts(words => named('In this case instead', words), others);
      return line(named('This has to happen', label), prefix, at, number => { const steps = body(first)(number); return [...steps, ...options(number).map((step, i) => renumber(step, number, steps.length + i + 1))]; }, deep);
    }
    const lead = kind === 'loop' ? named('Repeat', label) : kind === 'break' ? `${named('In this case', label)} The rest is then skipped.` : named('Only in this case', label);
    return line(lead, prefix, at, body(first ?? { statements: [] }), deep);
  };
  const renumber = (step: Step, prefix: string, at: number): Step => {
    const number = `${prefix}${at}`;
    return { ...step, number, steps: step.steps.map((inner, i) => renumber(inner, `${number}.`, i + 1)) };
  };

  const people = model.participants.map(person => `${name(person.id)}${KINDS[person.kind] ? ` (${KINDS[person.kind]})` : ''}`);
  const steps = write(model.statements, '', 0);
  const description = plain(model.accDescr);
  return {
    title: plain(model.accTitle) || plain(model.title) || 'Sequence diagram', ...(description ? { description } : {}),
    about: [...(people.length ? [closed(`Taking part: ${list(people)}`)] : []), ...(model.boxes ?? []).map(box => closed(`${plain(box.label) || 'One group'}: ${list(box.participants.map(name))}`))],
    steps, notes: [],
  };
}
