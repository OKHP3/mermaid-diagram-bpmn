/** Flowcharts and swimlanes: boxes, arrows and subgraphs. */
import { writeGraph } from './graph.ts';
import type { Arrow, Box } from './graph.ts';
import type { Inside, StepsOptions, WrittenSteps } from './types.ts';
import { plain } from './words.ts';

interface FlowModel {
  vertices: { id: string; text: string; labelType?: string; type?: string; link?: string }[];
  edges: { start: string; end: string; type: string; stroke: string; text: string; labelType?: string }[];
  subgraphs: { id: string; title: string; labelType?: string; nodes: string[]; metadata?: { view?: unknown } }[];
  tooltips?: [string, string][];
  title?: string;
  swimlane?: boolean;
  accTitle?: string;
  accDescr?: string;
}

const shapes = (words: string, names: string) => names.split(' ').map(name => [name, words] as const);
/** Only what Mermaid's own list of shapes calls them, and only for shapes that say more than "a box". */
const SAYS = new Map([
  ...shapes('subprocess', 'subroutine subprocess subproc fr-rect framed-rectangle'),
  ...shapes('database', 'cylinder cyl db database'),
  ...shapes('data store', 'datastore data-store'),
  ...shapes('input or output', 'lean_right lean-r lean-right in-out lean_left lean-l lean-left out-in'),
  ...shapes('document', 'doc document lin-doc lined-document tag-doc tagged-document'),
  ...shapes('documents', 'docs documents st-doc stacked-document'),
  ...shapes('delay', 'delay half-rounded-rectangle'),
  ...shapes('manual step', 'manual trap-t trapezoid-top'),
  ...shapes('manual input', 'manual-input sl-rect sloped-rectangle'),
  ...shapes('manual file', 'manual-file flip-tri flipped-triangle'),
  ...shapes('priority', 'priority trap-b trapezoid-bottom'),
  ...shapes('preparation', 'prepare'),
  ...shapes('display', 'display curv-trap curved-trapezoid'),
  ...shapes('disk', 'disk lin-cyl lined-cylinder'),
  ...shapes('direct access storage', 'das h-cyl horizontal-cylinder'),
  ...shapes('internal storage', 'internal-storage win-pane window-pane'),
  ...shapes('stored data', 'stored-data bow-rect bow-tie-rectangle'),
  ...shapes('several processes', 'procs processes st-rect stacked-rectangle'),
  ...shapes('loop limit', 'loop-limit notch-pent notched-pentagon'),
  ...shapes('card', 'card notch-rect notched-rectangle'),
  ...shapes('paper tape', 'paper-tape flag'),
  ...shapes('comment', 'comment brace brace-l brace-r braces'),
  ...shapes('communication link', 'com-link bolt lightning-bolt'),
  ...shapes('collate', 'collate hourglass'),
  ...shapes('extract', 'extract tri triangle'),
  ...shapes('summary', 'summary cross-circ crossed-circle'),
  ...shapes('event', 'event'),
  ...shapes('folder', 'folder directory'),
]);
const DECISION = new Set(['diamond', 'diam', 'decision', 'question']);
const BAR = new Set(['fork', 'join', 'forkJoin']);
const START = new Set(['start', 'sm-circ', 'small-circle', 'stateStart']);
const END = new Set(['stop', 'fr-circ', 'framed-circle', 'stateEnd']);
/** Mermaid draws these without their text. */
const WORDLESS = new Set([...BAR, ...START, ...END, 'junction', 'f-circ', 'filled-circle', 'collate', 'hourglass', 'com-link', 'bolt', 'lightning-bolt', 'summary', 'cross-circ', 'crossed-circle', 'anchor']);
const HEADS: Readonly<Record<string, string>> = { cross: 'a cross', circle: 'a circle' };

export function writeFlowchart(model: FlowModel, options: StepsOptions = {}, inside: ReadonlyMap<string, Inside> = new Map()): WrittenSteps {
  const groups = new Map(model.subgraphs.map(group => [group.id, group]));
  const parents = new Map(model.subgraphs.flatMap(group => group.nodes.filter(id => id !== group.id).map(id => [id, group.id] as const)));
  const tooltips = new Map(model.tooltips);
  const visible = model.edges.filter(edge => edge.stroke !== 'invisible');
  const degree = (id: string) => visible.filter(edge => edge.start === id).length;

  const boxes: Box[] = [];
  const added = new Set<string>();
  /** A group comes where its first box comes, so the order of the source is kept. */
  const addGroup = (id: string) => {
    if (added.has(id)) return;
    added.add(id);
    const parent = parents.get(id);
    if (parent !== undefined && groups.has(parent)) addGroup(parent);
    const group = groups.get(id)!;
    boxes.push({
      id, label: plain(group.title, group.labelType === 'markdown') || plain(id), group: true, folded: group.metadata?.view === 'collapsed', lane: !!model.swimlane && parent === undefined,
      ...(parent === undefined ? {} : { parent }),
    });
  };
  for (const vertex of model.vertices) {
    const { id, type = '' } = vertex;
    const parent = parents.get(id);
    if (groups.has(id)) { addGroup(id); continue; }
    if (parent !== undefined) addGroup(parent);
    const label = WORDLESS.has(type) ? '' : plain(vertex.text, vertex.labelType === 'markdown');
    const kind = DECISION.has(type) ? 'decision' : START.has(type) ? 'start' : END.has(type) ? 'end' : BAR.has(type) ? (degree(id) > 1 ? 'split' : 'join') : undefined;
    const shape = SAYS.get(type);
    const title = tooltips.get(id);
    boxes.push({
      id, label: label || (kind === undefined && shape ? shape.charAt(0).toUpperCase() + shape.slice(1) : ''), ...(parent === undefined ? {} : { parent }),
      ...(kind ? { kind } : {}), ...(shape ? { shape } : {}), ...(vertex.link ? { link: { href: vertex.link, ...(title ? { title: plain(title) } : {}) } } : {}),
    });
  }
  for (const id of groups.keys()) addGroup(id);

  // How a line looks is only worth words where the author draws some lines another way.
  const mixed = new Set(visible.map(edge => edge.stroke)).size > 1;
  const arrows = visible.map((edge): Arrow => {
    const both = edge.type.startsWith('double_');
    const head = HEADS[edge.type.replace(/^(double_)?arrow_/, '')];
    return {
      from: edge.start, to: edge.end, label: plain(edge.text, edge.labelType === 'markdown'),
      kind: edge.type === 'arrow_open' ? 'line' : both ? 'both' : 'to', ...(head ? { head } : {}),
      ...(mixed && (edge.stroke === 'dotted' || edge.stroke === 'thick') ? { mark: `${edge.stroke} line` } : {}),
    };
  });
  const { steps, next, notes } = writeGraph(boxes, arrows, options, inside);
  const description = plain(model.accDescr);
  return {
    title: plain(model.accTitle) || plain(model.title) || (model.swimlane ? 'Swimlane diagram' : 'Flowchart'), ...(description ? { description } : {}),
    ...(next ? { about: ['Each step leads to the next one unless it says otherwise.'] } : {}), steps, notes,
  };
}
