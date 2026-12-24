/** The diagram id that `mermaid.detectType()` returns. */
export const DETECTOR_KEY = 'BPMNDiagram';

/**
 * Whether `text` is a bpmn-beta diagram: its first statement is the keyword,
 * with an optional direction after it. Front matter, directives and comments
 * before it are skipped.
 */
export function detect(text: string, _config?: Readonly<Record<string, unknown>>): boolean {
  const body = text
    .replace(/^\s*---\s*[\r\n][\s\S]*?[\r\n]\s*---\s*(?:[\r\n]|$)/, '')
    .replace(/%%\{[\s\S]*?\}%%/g, '');
  const first = body.split(/\r\n?|\n/).map(line => line.trim()).find(line => line && !line.startsWith('%%'));
  return first !== undefined && /^bpmn-beta(?:\s+(?:LR|RL|TB|TD|BT))?\s*(?:%%.*)?$/.test(first);
}
