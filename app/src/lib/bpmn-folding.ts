/**
 * bpmn-folding.ts
 *
 * Opens and closes a sub-process or call in the page, with a click, Enter or Space.
 *
 * A Mermaid extension beside the diagram plugin, because only an extension meets the
 * page. The plugin marks what a reader can open with a class. A click adds the same
 * statement that an author writes, `id@{ view: expanded }`, to the text that is drawn,
 * and Mermaid draws it again. The author's own text and the page's source do not change.
 */

import type { ExtensionPlugin } from 'mermaid';
import type { BpmnView } from './bpmn-db';
import { DETECTOR_KEY } from './bpmn-detector.js';
import { FOLD_CLASS, foldControl, foldName } from './bpmn-shapes.js';

type Mount = NonNullable<Parameters<NonNullable<ExtensionPlugin['afterMount']>>[3]>;

const STATEMENT = /^(\S+)@\{ view: (?:collapsed|expanded) \}$/;

/** `text` with `id` drawn open or folded. The last statement about an element counts, so it goes to the end. */
export function withView(text: string, id: string, view: BpmnView): string {
  const lines = text.split('\n');
  // An earlier click on the same element is replaced, so the text does not grow with every click.
  for (let i = lines.length - 1; i > 0; i--) {
    const written = STATEMENT.exec(lines[i])?.[1];
    if (!written) break;
    if (written === id) lines.splice(i, 1);
  }
  return [...lines, `${id}@{ view: ${view} }`].join('\n');
}

// ── Redrawing ─────────────────────────────────────────────────────────────────

/** The text that each element of the page is being redrawn with, and the text that is wanted after that. */
const redraws = new WeakMap<Element, { drawing: string; wanted: string }>();
/** What a drawing that is already bound redraws with. Mermaid can bind the same drawing again. */
const mounts = new WeakMap<Element, Mount>();

/** Draws `host` again with `id` open or folded. A click while it draws is kept, and drawn after it. */
async function show(host: Element, mount: Mount, id: string, view: BpmnView): Promise<void> {
  const running = redraws.get(host);
  if (running) {
    running.wanted = withView(running.wanted, id, view);
    return;
  }
  const state = { drawing: mount.source, wanted: withView(mount.source, id, view) };
  redraws.set(host, state);
  try {
    while (state.wanted !== state.drawing) {
      state.drawing = state.wanted;
      await mount.rerender(state.drawing);
    }
  } catch (error) {
    console.error(`process-map: "${id}" could not be drawn ${view}.`, error);
  } finally {
    redraws.delete(host);
  }
  // The new drawing has new elements. Whoever uses the keyboard goes on where they were, unless they left.
  const { activeElement, body } = host.ownerDocument;
  if (activeElement && activeElement !== body && !host.contains(activeElement)) return;
  for (const control of host.querySelectorAll<SVGElement>('[aria-expanded]')) {
    if (control.getAttribute('data-id') === id) control.focus({ preventScroll: true });
  }
}

// ── Controls ──────────────────────────────────────────────────────────────────

function add(parent: Element, tag: 'g' | 'rect' | 'path', attributes: Record<string, string | number>): SVGElement {
  const element = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  parent.appendChild(element);
  return element;
}

/** Where the outline of an activity is. The hand-drawn look has no rectangle to read it from. */
function frameOf(item: SVGGElement) {
  const rect = item.querySelector(':scope > rect');
  if (!rect) return item.getBBox();
  const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(name => Number(rect.getAttribute(name)));
  return { x, y, width, height };
}

/** Makes `control` a button that opens or closes `id`, with a frame that shows only for the keyboard. */
function button(control: SVGElement, name: string, id: string, open: boolean, ring: SVGElement, act: () => void) {
  const attributes = { role: 'button', tabindex: '0', 'aria-expanded': String(open), 'aria-label': name, 'data-id': id };
  for (const [key, value] of Object.entries(attributes)) control.setAttribute(key, value);
  control.style.cursor = 'pointer';
  control.style.outline = 'none';
  ring.style.display = 'none';
  control.addEventListener('focus', () => { if (control.matches(':focus-visible')) ring.style.display = ''; });
  control.addEventListener('blur', () => { ring.style.display = 'none'; });
  control.addEventListener('click', act);
  control.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    act();
  });
}

function bind(host: Element, svg: SVGSVGElement, mount: Mount) {
  const items = [...svg.querySelectorAll<SVGGElement>(`.${FOLD_CLASS.collapsed}, .${FOLD_CLASS.expanded}`)];
  if (!items.length) return;
  const bound = mounts.has(svg);
  mounts.set(svg, mount);
  if (bound) return;
  // What is inside an image is not there for a screen reader.
  svg.setAttribute('role', 'group');
  const surface = svg.querySelector('.bpmn-event[fill], .bpmn-task[fill]')?.getAttribute('fill') ?? 'Canvas';

  for (const item of items) {
    const id = item.getAttribute('data-id')!;
    const name = foldName(item.getAttribute('aria-label') ?? id);
    const open = item.classList.contains(FOLD_CLASS.expanded);
    const act = () => void show(host, mounts.get(svg)!, id, open ? 'collapsed' : 'expanded');
    const frame = frameOf(item);
    // Shapes scale with the labels, and so does this. The colors are the diagram's own.
    const label = item.querySelector('text');
    const k = (parseFloat(label?.getAttribute('font-size') ?? '') || 13) / 13;
    const ink = label?.getAttribute('fill') ?? 'currentColor';
    const ring = { fill: 'none', stroke: ink, 'stroke-width': 2 * k };
    if (!open) {
      const gap = 3 * k;
      button(item, name, id, open, add(item, 'rect', { ...ring, x: frame.x - gap, y: frame.y - gap, width: frame.width + 2 * gap, height: frame.height + 2 * gap, rx: 10 * k }), act);
      continue;
    }
    const at = foldControl(frame.x + frame.width, frame.y, k);
    const control = item.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    add(control, 'rect', { ...at.target, fill: 'transparent' });
    add(control, 'rect', { ...at.box, rx: 3 * k, fill: surface, stroke: item.querySelector('[stroke]')?.getAttribute('stroke') ?? ink, 'stroke-width': 1.3 * k });
    add(control, 'path', { d: at.minus, fill: 'none', stroke: ink, 'stroke-width': 1.6 * k, 'stroke-linecap': 'round' });
    button(control, name, id, open, add(control, 'rect', { ...ring, ...at.target, rx: 5 * k }), act);
    // After the frame, so the Tab key meets a sub-process before what is inside it.
    item.after(control);
  }
}

// ── Extension ─────────────────────────────────────────────────────────────────

/** Register beside the plugin: `mermaid.registerPlugins([bpmnPlugin, bpmnFolding])`. */
export const bpmnFolding: ExtensionPlugin = {
  kind: 'extension',
  id: 'okhp3-bpmn-folding',
  postRender(_tree, ctx) {
    type Options = { foldToggle?: unknown };
    const { bpmn, [DETECTOR_KEY]: options } = ctx.config as { bpmn?: Options; [DETECTOR_KEY]?: Options };
    const { foldToggle } = { ...bpmn, ...options };
    ctx.state.on = ctx.diagram === DETECTOR_KEY && foldToggle !== false;
  },
  afterMount(host, _result, state, mount) {
    // Without `mount` there is no way to draw it again, as for a diagram that stands inside another one.
    if (!state.on || !mount) return;
    const svg = host.querySelector<SVGSVGElement>('svg.mermaid-bpmn');
    if (svg) bind(host, svg, mount);
  },
};
export default bpmnFolding;
