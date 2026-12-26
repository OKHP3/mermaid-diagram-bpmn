/**
 * bpmn-analyze.ts
 *
 * One parse turned into what Mermaid and editors report: diagnostics, symbols
 * and statement spans. The plugin and the language facet share it so that a
 * document has the same problems while it is typed as when it is drawn. It
 * imports no layout or renderer code, which a language facet must not load.
 */

import { closest, parseSource } from './bpmn-parser.js';
import { STYLE_ADVICE, validate } from './bpmn-validate.js';

export function analyze(source: string, bodyStart: number) {
  const whole = { start: bodyStart, end: source.length };
  // Blank the preamble without moving any offset or line number.
  const { db, issues, tokens, symbols, spans } = parseSource(source.slice(0, bodyStart).replace(/[^\r\n]/g, ' ') + source.slice(bodyStart));
  const diagnostics: { severity: 'error' | 'warning'; code: string; message: string; range: { start: number; end: number } }[] =
    issues.map(({ severity, code, message, start, end }) => ({ severity, code, message, range: { start, end } }));

  const nodes = new Set(db.getNodes().map(node => node.id));
  const pools = new Set(db.getPools().filter(pool => !pool.implicit).map(pool => pool.id));
  const spanOf = new Map(spans.map(span => [span.id, span]));
  for (const symbol of symbols) {
    if (symbol.role === 'ref' && !nodes.has(symbol.name) && pools.has(symbol.name)) symbol.kind = 'pool';
  }
  /** What to do about a flow that names a pool, lane or group. */
  const blockNamed = (id: string) => (pools.has(id) ? `"${id}" is a pool. Connect an element inside it, or send the pool a message with ~~>.`
    : db.getLanes().some(lane => lane.id === id) ? `"${id}" is a lane. Connect an element inside it.`
      : db.getGroups().some(group => group.id === id) ? `"${id}" is a group, which has no effect on the flow. Connect an element inside it.` : undefined);
  // Checks on a text that did not parse would only repeat its errors.
  if (!diagnostics.some(entry => entry.severity === 'error')) {
    for (const problem of validate(db)) {
      const span = spanOf.get(problem.flowId ?? problem.nodeId ?? '');
      // Style advice belongs in the workbench, not in a host's warnings.
      if (STYLE_ADVICE.has(problem.code)) continue;
      const missing = problem.missingId;
      const reference = missing !== undefined && span
        ? symbols.find(symbol => symbol.role === 'ref' && symbol.name === missing && symbol.start >= span.start && symbol.end <= span.end)
        : undefined;
      const block = missing === undefined ? undefined : blockNamed(missing);
      const guess = missing !== undefined ? closest(missing, [...nodes, ...pools]) : undefined;
      diagnostics.push({
        severity: missing !== undefined ? 'error' : 'warning', code: problem.code,
        message: block ?? (guess ? `${problem.message} Did you mean ${guess}?` : problem.message),
        range: reference ? { start: reference.start, end: reference.end } : span ? { start: span.start, end: span.end } : whole,
      });
    }
  }

  const children = spans
    .map(({ id, type, start, end }) => ({ id: `${type}:${id}`, type, range: { start, end } }))
    .sort((a, b) => a.range.start - b.range.start);
  return {
    db, diagnostics, tokens, children, whole,
    symbols: symbols.map(({ name, kind, role, start, end }) => ({ name, kind: kind as string, role, range: { start, end } })),
    ast: { id: 'bpmn', type: 'bpmn', range: whole, children },
  };
}
