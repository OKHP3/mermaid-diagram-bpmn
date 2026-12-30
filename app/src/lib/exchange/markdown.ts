import { HEADER_LINE } from '../bpmn-detector.js';

/** The process diagrams in a Markdown text: fenced with ``` or ~~~, or Azure DevOps' `::: mermaid`. */
export function findDiagrams(markdown: string): { code: string; line: number }[] {
  const lines = markdown.replace(/^\ufeff/, '').split(/\r\n?|\n/);
  const found: { code: string; line: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    // A fence can stand in a list or a quote.
    const open = /^([ \t>]*)(`{3,}|~{3,}|:{3,})[ \t]*([\w-]*)/.exec(lines[i]);
    if (!open) continue;
    const [, lead, fence, language] = open;
    const close = new RegExp(`^[ \\t>]*\\${fence[0]}{${fence.length},}[ \\t]*$`);
    const start = i + 1;
    let end = start;
    while (end < lines.length && !close.test(lines[end])) end++;
    const strip = lead.includes('>') ? /^[ \t]*(?:>[ \t]?)+/ : new RegExp(`^[ \\t]{0,${lead.length}}`);
    const code = lines
      .slice(start, end)
      .map(line => line.replace(strip, ''))
      .join('\n');
    if (/^(mermaid|bpmn|bpmn-beta|process-map|mmd)$/i.test(language) && HEADER_LINE.test(code))
      found.push({ code: `${code}\n`, line: start + 1 });
    i = end;
  }
  return found;
}
