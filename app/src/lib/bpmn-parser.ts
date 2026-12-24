import { BpmnDb, BpmnNode } from './bpmn-db';
import { ParseError } from './bpmn-error';
export { BpmnDb } from './bpmn-db';
export { ParseError } from './bpmn-error';
export type { ParseErrorCode } from './bpmn-error';
export type { BpmnNode, BpmnFlow, BpmnPool, BpmnLane } from './bpmn-db';

type ContextEntry = { type: 'pool'; id: string } | { type: 'lane'; id: string };

const NODE_PATTERN = /^(start|end|intermediate|subprocess|task(?::[a-zA-Z]+)?|xor|or|and|note)\s+([a-zA-Z0-9_]+)\s+"([^"]*)"$/;
const POOL_PATTERN = /^pool\s+([a-zA-Z0-9_]+)\s+"([^"]*)"\s*\{?$/;
const LANE_PATTERN = /^lane\s+([a-zA-Z0-9_]+)\s+"([^"]*)"\s*\{?$/;
const COND_FLOW_PATTERN = /^([a-zA-Z0-9_]+)\s+-->\s+([a-zA-Z0-9_]+):\s+"([^"]*)"$/;
const SEQ_FLOW_PATTERN = /^([a-zA-Z0-9_]+)\s+-->\s+([a-zA-Z0-9_]+)$/;
const DEF_FLOW_PATTERN = /^([a-zA-Z0-9_]+)\s+==>\s+([a-zA-Z0-9_]+)$/;
const MSG_FLOW_PATTERN = /^([a-zA-Z0-9_]+)\s+~~>\s+([a-zA-Z0-9_]+)$/;
const ASSOCIATION_FLOW_PATTERN = /^([a-zA-Z0-9_]+)\s+---\s+([a-zA-Z0-9_]+)$/;
const ARROW_PATTERN = /-->|==>|~~>|---|->/;

/** How each statement is written, for the message about a line that is not one. */
const STATEMENTS: Record<string, string> = {
  start: 'start s1 "Label"',
  end: 'end e1 "Label"',
  intermediate: 'intermediate i1 "Label"',
  task: 'task t1 "Label"',
  subprocess: 'subprocess p1 "Label"',
  xor: 'xor g1 "Label"',
  and: 'and g1 "Label"',
  or: 'or g1 "Label"',
  note: 'note n1 "Label"',
  pool: 'pool p1 "Label" {',
  lane: 'lane l1 "Label" {',
  accTitle: 'accTitle: Label',
  accDescr: 'accDescr: Label',
};

/** The number of letters to add, drop or change to turn one word into the other. */
function editDistance(from: string, to: string): number {
  let row = Array.from({ length: to.length + 1 }, (_, i) => i);
  for (let i = 1; i <= from.length; i++) {
    const next = [i];
    for (let j = 1; j <= to.length; j++) {
      const changed = row[j - 1] + (from[i - 1] === to[j - 1] ? 0 : 1);
      next[j] = Math.min(changed, row[j] + 1, next[j - 1] + 1);
    }
    row = next;
  }
  return row[to.length];
}

/** What to write instead of a line that is not a statement, where that can be told. */
function hintFor(line: string): string {
  if (/^(#|\/\/)/.test(line)) return ' Start a comment with %%.';
  if (ARROW_PATTERN.test(line)) {
    return ' Write one flow on each line, between two ids: a --> b, a --> b: "yes", a ==> b, a ~~> b or a --- b.';
  }
  const [word] = line.split(/[^a-zA-Z]/, 1);
  if (Object.hasOwn(STATEMENTS, word)) return ` Write it like this: ${STATEMENTS[word]}`;
  const near = Object.keys(STATEMENTS).find(
    (keyword) => editDistance(word, keyword) <= (keyword.length > 3 ? 2 : 1),
  );
  return near ? ` Did you mean "${near}"?` : '';
}

/** The lines of the diagram itself, without front matter, directives and comments. */
function diagramLines(source: string): { text: string; sourceLine: number }[] {
  const lines = source.split('\n').map((raw, index) => ({ text: raw.trim(), sourceLine: index + 1 }));
  const first = lines.findIndex(({ text }) => text.length > 0);
  const frontMatterEnd =
    lines[first]?.text === '---' ? lines.findIndex(({ text }, i) => i > first && text === '---') : -1;
  const kept: typeof lines = [];
  let canClose = true;
  for (let i = frontMatterEnd + 1; i < lines.length; i++) {
    const { text } = lines[i];
    if (canClose && text.startsWith('%%{') && !text.includes('}%%')) {
      let end = i + 1;
      while (end < lines.length && !lines[end].text.includes('}%%')) end++;
      // A directive that never ends hides only its own first line.
      if (end < lines.length) i = end;
      else canClose = false;
    } else if (text.length > 0 && !text.startsWith('%%')) {
      kept.push(lines[i]);
    }
  }
  return kept;
}

export function parse(source: string): BpmnDb {
  const db = new BpmnDb();
  const lines = diagramLines(source);

  const contextStack: ContextEntry[] = [];
  let flowCounter = 0;
  // Keep direct references so context lookups stay O(1) per parsed line. These
  // are parser-local (rather than module-global) to keep concurrent parse calls
  // independent.
  let currentPoolRef: ContextEntry | undefined;
  let currentLaneRef: ContextEntry | undefined;

  const firstLine = new Map<string, number>();
  /** Two shapes with one ID would be drawn as one, so the second is refused. */
  const claimId = (kind: 'element' | 'pool' | 'lane', id: string, line: number) => {
    const earlier = firstLine.get(`${kind} ${id}`);
    if (earlier !== undefined) {
      throw new ParseError(`Line ${line}: line ${earlier} already uses the ID "${id}". Give each ${kind} its own ID`, line, 'DUPLICATE_ID');
    }
    firstLine.set(`${kind} ${id}`, line);
  };

  for (const { text: line, sourceLine } of lines) {

    if (line === 'bpmn-beta' || line === '{') continue;

    if (line.startsWith('accTitle:')) {
      db.setAccTitle(line.slice('accTitle:'.length).trim());
      continue;
    }
    if (line.startsWith('accDescr:')) {
      db.setAccDescription(line.slice('accDescr:'.length).trim());
      continue;
    }

    if (line === '}') {
      if (contextStack.length === 0) {
        throw new ParseError(`Line ${sourceLine}: unexpected } — no open block`, sourceLine, 'UNEXPECTED_CLOSE_BRACE');
      }
      const closedContext = contextStack.pop();
      if (closedContext?.type === 'lane') {
        currentLaneRef = undefined;
      } else {
        currentPoolRef = undefined;
      }
      continue;
    }

    const poolMatch = line.match(POOL_PATTERN);
    if (poolMatch) {
      if (currentPoolRef) {
        throw new ParseError(`Line ${sourceLine}: pools cannot be nested`, sourceLine, 'NESTED_POOL');
      }
      const poolId = poolMatch[1];
      const poolLabel = poolMatch[2];
      claimId('pool', poolId, sourceLine);
      db.addPool({ id: poolId, label: poolLabel, laneIds: [], sourceLine });
      currentPoolRef = { type: 'pool', id: poolId };
      contextStack.push(currentPoolRef);
      continue;
    }

    const laneMatch = line.match(LANE_PATTERN);
    if (laneMatch) {
      const pool = currentPoolRef;
      if (!pool) throw new ParseError(`Line ${sourceLine}: lane must be inside a pool block`, sourceLine, 'LANE_OUTSIDE_POOL');
      if (currentLaneRef) throw new ParseError(`Line ${sourceLine}: nested lanes are not supported`, sourceLine, 'NESTED_LANE');
      const laneId = laneMatch[1];
      const laneLabel = laneMatch[2];
      claimId('lane', laneId, sourceLine);
      db.addLane({ id: laneId, label: laneLabel, poolId: pool.id, sourceLine });
      const poolObj = db.getPools().find(p => p.id === pool.id);
      if (poolObj) poolObj.laneIds.push(laneId);
      currentLaneRef = { type: 'lane', id: laneId };
      contextStack.push(currentLaneRef);
      continue;
    }

    const nodeMatch = line.match(NODE_PATTERN);
    if (nodeMatch) {
      const typeStr = nodeMatch[1];
      const nodeId = nodeMatch[2];
      const label = nodeMatch[3];
      const pool = currentPoolRef;
      const lane = currentLaneRef;
      claimId('element', nodeId, sourceLine);

      let kind: BpmnNode['kind'];
      let subtype: string | undefined;
      let position: BpmnNode['position'];

      if (typeStr === 'start') {
        kind = 'event'; position = 'start';
      } else if (typeStr === 'end') {
        kind = 'event'; position = 'end';
      } else if (typeStr === 'intermediate') {
        kind = 'event'; position = 'intermediate';
      } else if (typeStr === 'subprocess') {
        kind = 'subprocess';
      } else if (typeStr.startsWith('task')) {
        kind = 'task';
        subtype = typeStr.includes(':') ? typeStr.split(':')[1] : undefined;
      } else if (typeStr === 'note') {
        kind = 'note';
      } else {
        kind = 'gateway'; subtype = typeStr;
      }

      db.addNode({
        id: nodeId, kind, subtype, position, label,
        laneId: lane?.id, poolId: pool?.id,
        sourceLine,
      });
      continue;
    }

    const condMatch = line.match(COND_FLOW_PATTERN);
    if (condMatch) {
      db.addFlow({ id: `f${++flowCounter}`, source: condMatch[1], target: condMatch[2], kind: 'conditional', label: condMatch[3], sourceLine });
      continue;
    }

    const seqMatch = line.match(SEQ_FLOW_PATTERN);
    if (seqMatch) {
      db.addFlow({ id: `f${++flowCounter}`, source: seqMatch[1], target: seqMatch[2], kind: 'sequence', sourceLine });
      continue;
    }

    const defMatch = line.match(DEF_FLOW_PATTERN);
    if (defMatch) {
      db.addFlow({ id: `f${++flowCounter}`, source: defMatch[1], target: defMatch[2], kind: 'default', sourceLine });
      continue;
    }

    const msgMatch = line.match(MSG_FLOW_PATTERN);
    if (msgMatch) {
      if (contextStack.length > 0) {
        throw new ParseError(`Line ${sourceLine}: message flows (~~>) must be declared at the top level, not inside a pool or lane block`, sourceLine, 'MESSAGE_FLOW_INSIDE_BLOCK');
      }
      db.addFlow({ id: `f${++flowCounter}`, source: msgMatch[1], target: msgMatch[2], kind: 'message', sourceLine });
      continue;
    }

    const associationMatch = line.match(ASSOCIATION_FLOW_PATTERN);
    if (associationMatch) {
      db.addFlow({ id: `f${++flowCounter}`, source: associationMatch[1], target: associationMatch[2], kind: 'association', sourceLine });
      continue;
    }

    // Skipping the line would draw a process with a step or a path missing, and say nothing.
    throw new ParseError(`Line ${sourceLine} is not a bpmn-beta statement: ${line}.${hintFor(line)}`, sourceLine, 'UNREADABLE_LINE');
  }

  return db;
}
