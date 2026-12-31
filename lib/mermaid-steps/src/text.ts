import type { Step, StepPart, WrittenSteps } from './types.ts';

export const textOf = (parts: readonly StepPart[]): string => parts.map(part => (typeof part === 'string' ? part : part.text)).join('');

/** The steps as plain text, one line for each with its link, and what is inside a step set in. */
export function stepsText({ title, description, about = [], steps, notes }: WrittenSteps): string {
  const lines = (list: Step[], indent: string): string[] => list.flatMap(step => [
    ...(step.role ? [`${indent}${step.role}:`] : []), `${indent}${step.number}. ${textOf(step.parts)}${step.link ? ` (${step.link.title || 'More'}: ${step.link.href})` : ''}`, ...lines(step.steps, `${indent}  `),
  ]);
  return [[title, ...(description ? [description] : []), ...about], lines(steps, ''), notes].filter(block => block.length).map(block => block.join('\n')).join('\n\n');
}

const escaped = (text: string) => text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
/** The addresses that Mermaid's default security level draws: web, mail and relative ones. */
export function safeHref(href: string): string | undefined {
  // eslint-disable-next-line no-control-regex
  const address = href.trim().replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
  return /^(https?:|mailto:)/i.test(address) || !/^[^/?#]*:/.test(address) ? address || undefined : undefined;
}

/**
 * The steps as HTML: a list in a list, where every "go to step 3" is a link to that step. All
 * text is escaped. `prefix` keeps the ids of two diagrams on one page apart.
 */
export function stepsHtml(written: WrittenSteps, prefix: string): string {
  // Two different names never give the same ids.
  const base = `${prefix.replace(/[^a-z\d-]/gi, char => `_${char.charCodeAt(0).toString(16)}_`)}-step-`;
  const numbers = new Map<string, string>();
  const index = (steps: Step[]): void => steps.forEach(step => { numbers.set(step.id, step.number); index(step.steps); });
  index(written.steps);
  const at = (number: string) => base + number.replaceAll('.', '-');
  const item = (step: Step): string => {
    const href = step.link && safeHref(step.link.href);
    const words = step.parts.map(part => (typeof part === 'string' ? escaped(part) : `<a href="#${at(numbers.get(part.id) ?? '')}">${escaped(part.text)}</a>`)).join('');
    const role = step.role ? `<strong>${escaped(step.role)}:</strong> ` : '';
    return `<li id="${at(step.number)}" tabindex="-1">${role}<span>${step.number}.</span> ${words}${href ? ` <a href="${escaped(href)}">${escaped(step.link!.title || 'More about this step')}</a>` : ''}${step.steps.length ? list(step.steps) : ''}</li>`;
  };
  // The numbers are text, because "3.2" has to be read out as it is mentioned. The role keeps it a list where the markers are off.
  const list = (steps: Step[]) => `<ol role="list" style="list-style:none">${steps.map(item).join('')}</ol>`;
  const lines = [written.description, ...(written.about ?? [])].filter(Boolean).map(line => `<p>${escaped(line!)}</p>`).join('');
  return `${lines}${written.steps.length ? list(written.steps) : ''}${written.notes.length ? `<ul>${written.notes.map(note => `<li>${escaped(note)}</li>`).join('')}</ul>` : ''}`;
}
