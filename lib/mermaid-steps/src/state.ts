/** State diagrams: states, transitions and what lies inside a state. */
import { writeGraph } from './graph.ts';
import type { Arrow, Box } from './graph.ts';
import type { Inside, StepsOptions, WrittenSteps } from './types.ts';
import { plain } from './words.ts';

interface StateModel {
  states: { id: string; kind: string; descriptions: string[]; markdown?: number[]; parent?: string; title?: string; folded?: boolean }[];
  regions?: { id: string; parent: string }[];
  transitions: { from: string; to: string; label: string }[];
  notes?: { target: string; text: string }[];
  links?: { id: string; url: string; tooltip?: string }[];
  title?: string;
  accTitle?: string;
  accDescr?: string;
}
const KINDS: Readonly<Record<string, Box['kind']>> = { start: 'start', end: 'end', choice: 'decision', fork: 'split', join: 'join' };

export function writeState(model: StateModel, options: StepsOptions = {}, inside: ReadonlyMap<string, Inside> = new Map()): WrittenSteps {
  const regions = model.regions ?? [];
  const links = new Map(model.links?.map(link => [link.id, link]));
  const boxes: Box[] = [];
  for (const state of model.states) {
    const kind = KINDS[state.kind];
    const [first, ...rest] = state.descriptions.map((text, i) => plain(text, state.markdown?.includes(i))).filter(Boolean);
    const link = links.get(state.id);
    boxes.push({
      id: state.id, label: kind ? '' : plain(state.title) || first || plain(state.id), ...(state.parent === undefined ? {} : { parent: state.parent }), ...(kind ? { kind } : {}),
      ...(state.kind === 'composite' ? { group: true, folded: !!state.folded } : {}),
      extra: [...rest, ...(model.notes ?? []).filter(note => note.target === state.id).map(note => `Note: ${plain(note.text)}`)],
      ...(link ? { link: { href: link.url, ...(link.tooltip ? { title: plain(link.tooltip) } : {}) } } : {}),
    });
    const own = regions.filter(region => region.parent === state.id);
    own.forEach((region, i) => boxes.push({ id: region.id, label: `Part ${i + 1} of ${own.length}, at the same time as the other${own.length > 2 ? 's' : ''}`, parent: state.id, group: true }));
  }
  const arrows = model.transitions.map((transition): Arrow => ({ from: transition.from, to: transition.to, label: plain(transition.label), kind: 'to' }));
  const { steps, next, notes } = writeGraph(boxes, arrows, options, inside);
  const description = plain(model.accDescr);
  return {
    title: plain(model.accTitle) || plain(model.title) || 'State diagram', ...(description ? { description } : {}),
    ...(next ? { about: ['Each state leads to the next one unless it says otherwise.'] } : {}), steps, notes,
  };
}
