/**
 * Opening and closing sub-processes in the page, through the real Mermaid host.
 *
 * @vitest-environment happy-dom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMermaid } from 'mermaid';
import { bpmnFolding, withView } from '../bpmn-folding';
import { bpmnPlugin } from '../bpmn-plugin';

const LEVELS = `process-map
start s "Order"
subprocess credit "Check credit" {
  task a "Look it up"
  subprocess review "Review" {
    task b "Read the history"
  }
}
call ship "Ship" {
  task c "Pack"
}
s --> credit --> ship
credit@{ view: collapsed }
review@{ view: collapsed }
ship@{ view: collapsed }`;

const host = async () => {
  const mermaid = createMermaid();
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
  await mermaid.registerPlugins([bpmnPlugin, bpmnFolding]);
  return mermaid;
};
const controls = (element: Element) => [...element.querySelectorAll<SVGElement>('[aria-expanded]')];
/** By name, because a drawing has its outer levels first and then what is inside them. */
const states = (element: Element) => controls(element).map(control => `${control.getAttribute('data-id')} ${control.getAttribute('aria-expanded')}`).sort();
const control = (element: Element, id: string) => controls(element).find(item => item.getAttribute('data-id') === id)!;
const click = (element: Element, id: string) => control(element, id).dispatchEvent(new MouseEvent('click', { bubbles: true }));
const press = (element: Element, id: string, key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  control(element, id).dispatchEvent(event);
  return event;
};

let element: HTMLElement;
beforeEach(() => {
  element = document.createElement('div');
  document.body.replaceChildren(element);
});
afterEach(() => vi.restoreAllMocks());

const mounted = async (source = LEVELS, config = {}) => {
  await (await host()).mount(element, source, { config }).ready;
};

describe('the text that a click draws', () => {
  it('adds the statement that an author writes, at the end', () => {
    expect(withView('process-map\ntask a', 'a', 'expanded')).toBe('process-map\ntask a\na@{ view: expanded }');
  });

  it('replaces what an earlier click added, and leaves other elements alone', () => {
    const once = withView(withView(LEVELS, 'credit', 'expanded'), 'ship', 'expanded');
    expect(once.split('\n')).toHaveLength(LEVELS.split('\n').length);
    expect(once).toContain('review@{ view: collapsed }');
    expect(withView(once, 'credit', 'collapsed').match(/^credit@/gm)).toHaveLength(1);
  });

  it('does not touch the same words in the middle of the text', () => {
    const source = 'process-map\naccDescr {\na@{ view: collapsed }\n}\ntask a';
    expect(withView(source, 'a', 'expanded')).toBe(`${source}\na@{ view: expanded }`);
  });
});

describe('opening and closing in the page', () => {
  it('opens one level at a time with a click, and closes it again', async () => {
    await mounted();
    expect(states(element)).toEqual(['credit false', 'ship false']);
    expect(element.textContent).not.toContain('Look it up');

    click(element, 'credit');
    await vi.waitFor(() => expect(states(element)).toEqual(['credit true', 'review false', 'ship false']));
    expect(element.textContent).toContain('Look it up');
    expect(element.textContent).not.toContain('Read the history');

    click(element, 'credit');
    await vi.waitFor(() => expect(states(element)).toEqual(['credit false', 'ship false']));
  });

  it('opens and closes with Enter and Space, and keeps the keyboard where it was', async () => {
    await mounted();
    control(element, 'ship').focus();
    expect(press(element, 'ship', 'Enter').defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(states(element)).toContain('ship true'));
    await vi.waitFor(() => expect(document.activeElement).toBe(control(element, 'ship')));
    press(element, 'ship', ' ');
    await vi.waitFor(() => expect(states(element)).toContain('ship false'));
    expect(press(element, 'ship', 'Tab').defaultPrevented).toBe(false);
  });

  it('does not take the keyboard back from someone who moved on', async () => {
    await mounted();
    const field = document.body.appendChild(document.createElement('input'));
    click(element, 'ship');
    field.focus();
    await vi.waitFor(() => expect(states(element)).toContain('ship true'));
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(document.activeElement).toBe(field);
  });

  it('keeps clicks that come while it draws, and what is inside a closed one', async () => {
    await mounted();
    click(element, 'credit');
    click(element, 'credit');
    click(element, 'ship');
    await vi.waitFor(() => expect(states(element)).toEqual(['credit true', 'review false', 'ship true']));
    click(element, 'review');
    await vi.waitFor(() => expect(states(element)).toContain('review true'));
    click(element, 'credit');
    await vi.waitFor(() => expect(states(element)).toEqual(['credit false', 'ship true']));
    click(element, 'credit');
    await vi.waitFor(() => expect(states(element)).toEqual(['credit true', 'review true', 'ship true']));
  });

  it('works for diagrams that Mermaid finds in a page', async () => {
    element.className = 'mermaid';
    element.textContent = LEVELS;
    await (await host()).run({ nodes: [element] });
    click(element, 'credit');
    await vi.waitFor(() => expect(states(element)).toContain('credit true'));
    click(element, 'ship');
    await vi.waitFor(() => expect(states(element)).toEqual(['credit true', 'review false', 'ship true']));
  });

  it('opens what the depth folds', async () => {
    await mounted(LEVELS.replace(/\n\w+@\{.*/g, ''), { bpmn: { depth: 0 } });
    click(element, 'credit');
    await vi.waitFor(() => expect(states(element)).toEqual(['credit true', 'review false', 'ship false']));
  });

  it('says what each control is, in a drawing that a screen reader can enter', async () => {
    await mounted(LEVELS.replace('credit@{ view: collapsed }', ''));
    expect(element.querySelector('svg')!.getAttribute('role')).toBe('group');
    expect(controls(element).map(item => `${item.getAttribute('role')}, ${item.getAttribute('tabindex')}, ${item.getAttribute('aria-label')}`))
      .toEqual(['button, 0, Sub-process: Check credit', 'button, 0, Call activity: Ship', 'button, 0, Sub-process: Review']);
  });

  it('can be switched off, and leaves other drawings alone', async () => {
    await mounted(LEVELS, { bpmn: { foldToggle: false } });
    expect(controls(element)).toEqual([]);
    for (const source of ['process-map\nsubprocess a "No contents"', 'flowchart LR\nsubgraph a\nb\nend']) {
      await mounted(source);
      expect(controls(element)).toEqual([]);
      expect(element.querySelector('svg')!.getAttribute('role')).not.toBe('group');
    }
  });

  it('adds nothing to a picture that is only rendered', async () => {
    const alone = createMermaid();
    await alone.registerPlugins([bpmnPlugin]);
    const { svg } = await (await host()).render('same', LEVELS);
    expect(svg).toBe((await alone.render('same', LEVELS)).svg);
    expect(svg).not.toMatch(/button|tabindex|aria-expanded/);
  });
});
