/** Puts "Read as steps" below every diagram that Mermaid draws on a page. */
import { readAsSteps } from './index.ts';
import type { Parser, StepsOptions } from './index.ts';
import { stepsHtml } from './text.ts';

export interface PageOptions extends StepsOptions {
  /** The words on the control. */
  label?: string;
  /** Called when a diagram that was drawn can't be written as steps. */
  onError?: (error: unknown) => void;
}

/**
 * A Mermaid extension. It only reads the text of a diagram after it is drawn, so the drawing stays
 * the same, byte for byte.
 *
 *     await mermaid.registerPlugins([stepsBelow(mermaid)]);
 */
export function stepsBelow(mermaid: Parser, { label = 'Read as steps', onError, ...options }: PageOptions = {}) {
  return {
    id: 'read-as-steps',
    afterMount(element: Element, _result: unknown, _state: Record<string, unknown>, mount?: { source: string }): void {
      if (!mount) return;
      const show = async () => {
        const written = await readAsSteps(mermaid, mount.source, options);
        const old = element.nextElementSibling;
        const before = old?.matches('details.mermaid-steps') ? (old as HTMLDetailsElement) : undefined;
        if (!written?.steps.length || !element.parentNode) { before?.remove(); return; }
        const details = element.ownerDocument.createElement('details');
        details.className = 'mermaid-steps';
        const id = `${element.id || element.querySelector('svg')?.id || 'mermaid'}`;
        // Text of the author's reaches the page only through stepsHtml, which escapes it.
        details.innerHTML = `<summary></summary>${stepsHtml(written, id)}`;
        details.querySelector('summary')!.textContent = `${label}: ${written.title}`;
        details.open = before?.open ?? false;
        if (before) before.replaceWith(details); else element.after(details);
      };
      show().catch(error => onError?.(error));
    },
  };
}
