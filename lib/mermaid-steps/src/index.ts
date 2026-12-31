/** Any Mermaid diagram as numbered steps, from what Mermaid's own parser made of the text. */
import { writeFlowchart } from './flowchart.ts';
import { writeSequence } from './sequence.ts';
import { writeState } from './state.ts';
import type { Inside, StepsOptions, StepsWriter, WrittenSteps } from './types.ts';

export type { Step, StepPart, StepsOptions, StepsWriter, WrittenSteps, Inside } from './types.ts';
export type { Arrow, Box, GraphOptions } from './graph.ts';
export { writeGraph } from './graph.ts';
export { plain } from './words.ts';
export { safeHref, stepsHtml, stepsText, textOf } from './text.ts';

/** The part of Mermaid 13 that this needs: the text's type, and the model that its parser made. */
export interface Parser {
  prepare(text: string): Promise<{ diagramType: string; parse: { model: unknown; embeds?: readonly { id: string; text: string; folded?: boolean }[] } }>;
}

/** One writer for each diagram type, by the name that Mermaid gives the type. Add one here for another type. */
export const writers = new Map<string, StepsWriter>([
  ...['flowchart', 'flowchart-v2', 'flowchart-elk', 'graph', 'swimlane'].map((type): [string, StepsWriter] => [type, writeFlowchart as StepsWriter]),
  ...['state', 'stateDiagram', 'stateDiagram-v2'].map((type): [string, StepsWriter] => [type, writeState as StepsWriter]),
  ['sequence', writeSequence as StepsWriter],
]);

/** How deep diagrams inside diagrams are followed. */
const DEEPEST = 8;

/**
 * Reads a diagram and writes it as steps. `undefined` for a type without a writer. An error in the
 * text rejects as `mermaid.prepare` does, with its line.
 */
export async function readAsSteps(mermaid: Parser, text: string, options: StepsOptions = {}): Promise<WrittenSteps | undefined> {
  const written = await read(mermaid, text, options, 0);
  return 'steps' in written ? written : undefined;
}

async function read(mermaid: Parser, text: string, options: StepsOptions, deep: number): Promise<Inside> {
  const { diagramType, parse } = await mermaid.prepare(text);
  const writer = writers.get(diagramType);
  if (!writer || deep > DEEPEST) return { type: `${diagramType.replace(/-?(beta|v\d+)$/i, '').replace(/diagram$/i, '')} diagram`.trim() };
  const inside = new Map<string, Inside>();
  for (const block of parse.embeds ?? []) {
    // A block drawn closed isn't parsed, so nothing is known but that it is there.
    inside.set(block.id, block.folded ? { type: 'diagram' } : await nested(mermaid, block.text, options, deep + 1));
  }
  return writer(parse.model as never, deep ? { ...options, nested: true } : options, inside);
}

/** The text of a block is set in as it stands in its host, and some types read that as part of the diagram. */
async function nested(mermaid: Parser, text: string, options: StepsOptions, deep: number): Promise<Inside> {
  const margin = Math.min(...text.split('\n').filter(line => line.trim()).map(line => line.search(/\S/)));
  for (const body of [text, text.split('\n').map(line => line.slice(margin)).join('\n')]) {
    try { return await read(mermaid, body, options, deep); } catch { /* Mermaid says what is wrong when it draws. */ }
  }
  return { type: 'diagram' };
}
