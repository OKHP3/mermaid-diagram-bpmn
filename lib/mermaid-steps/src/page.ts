/** Puts "Read as steps" below every diagram that Mermaid draws on a page. */
import { readAsSteps } from './index.ts';
import type { Parser, StepsOptions } from './index.ts';
import { stepsHtml } from './text.ts';

export interface PageOptions extends Pick<StepsOptions, 'depth'> {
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
  /** Whether the reader had the steps of an element open, for when it is drawn again. */
  const opened = new WeakMap<Element, boolean>();
  /** Takes away what stands below an element now. Mermaid calls the hook again for a drawing that stays. */
  const clear = new WeakMap<Element, () => void>();
  return {
    id: 'read-as-steps',
    afterMount(element: Element, _result: unknown, _state: Record<string, unknown>, mount?: { source: string }): void {
      const svg = element.querySelector('svg');
      const page = element.ownerDocument.defaultView;
      if (!mount || !svg || !page) return;
      const show = async () => {
        const written = await readAsSteps(mermaid, mount.source, options);
        // The element can be drawn again, show an error or go while the text is read.
        if (!written?.steps.length || !svg.isConnected || !element.parentNode) return;
        const details = element.ownerDocument.createElement('details');
        details.className = 'mermaid-steps';
        // Text of the author's reaches the page only through stepsHtml, which escapes it.
        details.innerHTML = `<summary></summary>${stepsHtml(written, element.id || svg.id)}`;
        details.querySelector('summary')!.textContent = `${label}: ${written.title}`;
        clear.get(element)?.();
        details.open = opened.get(element) ?? false;
        element.after(details);
        // The steps go with the drawing they were made from, and with its element when that is moved.
        const watch = new page.MutationObserver(changes => {
          if (!svg.isConnected) clear.get(element)?.();
          else if (element.parentNode && changes.some(({ addedNodes, removedNodes }) => [...addedNodes, ...removedNodes].includes(element))) {
            element.after(details);
            watch.observe(element.parentNode, { childList: true });
          }
        });
        watch.observe(element, { childList: true, subtree: true });
        watch.observe(element.parentNode, { childList: true });
        clear.set(element, () => {
          watch.disconnect();
          opened.set(element, details.open);
          details.remove();
          clear.delete(element);
        });
      };
      show().catch(error => onError?.(error));
    },
  };
}
