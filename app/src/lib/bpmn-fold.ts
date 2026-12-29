/**
 * bpmn-fold.ts
 *
 * One process text, drawn at the level of detail a reader asks for.
 *
 * The text holds every level and is always checked as a whole. `fold` makes the
 * smaller store that the layout and the drawing use: what is inside a folded
 * sub-process or call is left out, and a connector that reached into it ends on
 * its border. The full store does not change, so opening it again loses nothing.
 */

import { BpmnDb } from './bpmn-db.js';
import type { BpmnNode, BpmnView } from './bpmn-db.js';

export interface FoldOptions {
  /** How many levels of sub-process to draw open. 0 folds them all. Without it, all are open. */
  depth?: number;
  /** `false` leaves out what the text says about single sub-processes, for a reader who asks for a level. */
  views?: boolean;
  /** What the reader opened or closed by hand. It counts more than the text and the depth. */
  reader?: ReadonlyMap<string, BpmnView>;
  /** Draw only the contents of this sub-process or call, as a page of its own. */
  focus?: string;
}

/** Whether `id` is a sub-process or call with contents, which can be folded or drawn on its own. */
export const canFold = (db: BpmnDb, id: string): boolean => db.getNodes().some(node => node.id === id && node.expanded);

/** How many sub-processes stand inside each other at the deepest place, counted from `focus` when it is given. */
export function foldLevels(db: BpmnDb, focus?: string): number {
  const nodes = new Map(db.getNodes().map(node => [node.id, node]));
  const root = focus !== undefined && canFold(db, focus) ? focus : undefined;
  let most = 0;
  for (const node of nodes.values()) {
    if (!node.expanded) continue;
    let level = 1;
    let at: string | undefined = node.parentId;
    while (at !== undefined && at !== root) { level++; at = nodes.get(at)?.parentId; }
    if (at === root && node.id !== root) most = Math.max(most, level);
  }
  return most;
}

export function fold(db: BpmnDb, { depth, focus, views: heeded = true, reader }: FoldOptions = {}): BpmnDb {
  const views: ReadonlyMap<string, BpmnView> = new Map([...(heeded ? db.getViews() : []), ...(reader ?? [])]);
  const levels = Number.isInteger(depth) && depth! >= 0 ? depth! : Infinity;
  const root = focus !== undefined && canFold(db, focus) ? focus : undefined;
  // Most diagrams have nothing to fold, and are drawn from the store they were read into.
  if (root === undefined && levels === Infinity && ![...views.values()].includes('collapsed')) return db;

  const byId = new Map(db.getNodes().map(node => [node.id, node]));
  /** The sub-processes around a node, from the outside in. Undefined when the node is not on this page. */
  const around = (node: BpmnNode): string[] | undefined => {
    const path: string[] = [];
    for (let at = node.parentId; at !== root; at = byId.get(at)?.parentId) {
      if (at === undefined) return undefined;
      path.unshift(at);
    }
    return path;
  };
  // What the text says about one sub-process counts more than the depth for all of them.
  const isOpen = (id: string, level: number) => {
    const view = views.get(id);
    return view === undefined ? level < levels : view === 'expanded';
  };
  /** What stands for an end of a connector: the element, or the folded sub-process that holds it. */
  const standIn = (id: string): string | undefined => {
    const node = byId.get(id);
    // The end is a whole pool, or was never declared.
    if (!node) return root === undefined ? id : undefined;
    const path = around(node);
    if (!path) return undefined;
    const shut = path.findIndex((outer, level) => !isOpen(outer, level));
    return shut < 0 ? id : path[shut];
  };

  const out = new BpmnDb();
  const page = root === undefined ? undefined : byId.get(root)!;
  const name = page && (page.label || page.id);
  out.setDiagramTitle(name ?? db.getDiagramTitle());
  const accTitle = name ?? db.getAccTitle();
  if (accTitle !== undefined) out.setAccTitle(accTitle);
  // The author's description is about the whole process, so a page does not repeat it.
  const accDescr = page ? undefined : db.getAccDescription();
  if (accDescr !== undefined) out.setAccDescription(accDescr);
  views.forEach((view, id) => out.setView(id, view));

  const lanes = db.getLanes();
  const own = lanes.filter(lane => lane.parentId === root);
  // On a page of its own, a sub-process with lanes is drawn as a pool with its name.
  const pool = page && own.length ? { id: page.id, label: name!, laneIds: own.map(lane => lane.id), sourceLine: page.sourceLine } : undefined;
  if (pool) out.addPool(pool);
  else if (!page) db.getPools().forEach(entry => out.addPool(entry));

  const drawn = new Set<string>();
  /** Groups that stand on this page. An element also carries the group around the sub-process it is in. */
  const groups = new Set(db.getGroups().filter(({ parentId }) => {
    const parent = parentId === undefined ? undefined : byId.get(parentId);
    return parentId === root || (parentId === undefined ? root === undefined : !!parent && !!around(parent));
  }).map(group => group.id));
  for (const node of db.getNodes()) {
    if (standIn(node.id) !== node.id) continue;
    drawn.add(node.id);
    const copy: BpmnNode = { ...node };
    if (node.expanded) copy.expanded = isOpen(node.id, around(node)!.length);
    if (page) {
      copy.poolId = pool?.id;
      if (copy.groupId !== undefined && !groups.has(copy.groupId)) copy.groupId = undefined;
      if (node.parentId === root) copy.parentId = undefined;
      if (node.laneParentId === root) copy.laneParentId = undefined;
      else if (node.laneParentId === undefined || !drawn.has(node.laneParentId)) { copy.laneId = undefined; copy.laneParentId = undefined; }
    }
    out.addNode(copy);
  }
  for (const lane of lanes) {
    if (page && lane.parentId === root) out.addLane({ ...lane, parentId: undefined, poolId: pool!.id });
    else if (lane.parentId === undefined ? !page : drawn.has(lane.parentId) && out.getNodes().some(node => node.id === lane.parentId && node.expanded)) out.addLane(lane);
  }
  for (const group of db.getGroups()) {
    if (groups.has(group.id) && out.getNodes().some(node => node.groupId === group.id)) out.addGroup(group.parentId === root ? { ...group, parentId: undefined } : group);
  }

  const seen = new Set<string>();
  for (const flow of db.getFlows()) {
    const [source, target] = [standIn(flow.source), standIn(flow.target)];
    if (source === undefined || target === undefined) continue;
    if (source === flow.source && target === flow.target) { out.addFlow(flow); continue; }
    // Both ends are inside the same folded sub-process.
    if (source === target) continue;
    // Several connectors into one folded sub-process that say the same are one line.
    const key = [flow.kind, source, target, flow.label ?? '', flow.directed ? 1 : 0].join('\0');
    if (seen.has(key)) continue;
    seen.add(key);
    out.addFlow({ ...flow, source, target });
  }
  return out;
}
