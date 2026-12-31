import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { stepsBelow } from '../src/page.ts';

const from = createRequire(new URL('../../../app/package.json', import.meta.url));
const { createMermaid } = await import(pathToFileURL(from.resolve('mermaid')).href) as typeof import('mermaid');
const { Window } = await import(pathToFileURL(from.resolve('happy-dom')).href) as { Window: new () => { document: Document; happyDOM: { waitUntilComplete(): Promise<void> } } };

/** A page with one element, drawn by hand as Mermaid's `run` does it: the svg first, and then the hook. */
async function page() {
  const window = new Window();
  const { document } = window;
  document.body.innerHTML = '<pre class="mermaid" id="one"></pre>';
  const element = document.querySelector('pre')!;
  const mermaid = createMermaid();
  const errors: unknown[] = [];
  const extension = stepsBelow(mermaid, { onError: error => errors.push(error) });
  let drawing = 0;
  const draw = (source: string) => { element.innerHTML = `<svg id="svg${++drawing}"></svg>`; extension.afterMount(element, {}, {}, { source }); };
  const settled = async () => { for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 10)); };
  return { document, element, extension, draw, settled, errors, panels: () => [...document.querySelectorAll('details.mermaid-steps')] as HTMLDetailsElement[] };
}

test('the steps stand below the drawing, and follow it when it is drawn again', async () => {
  const { element, draw, settled, panels } = await page();
  draw('flowchart TD\n A[Old] --> B');
  await settled();
  const [first, ...more] = panels();
  assert.equal(more.length, 0);
  assert.equal(element.nextElementSibling, first);
  assert.match(first.textContent!, /^Read as steps: Flowchart.*1\. Old\./);
  first.open = true;
  draw('flowchart TD\n A[New] --> B');
  await settled();
  assert.equal(panels().length, 1);
  assert.match(panels()[0].textContent!, /1\. New\./);
  assert.ok(panels()[0].open, 'a reader who had them open keeps them open');
});

test('two drawings in a row leave the steps of the last one', async () => {
  const { draw, settled, panels } = await page();
  draw(`flowchart TD\n${Array.from({ length: 200 }, (_, i) => `A${i}[Old] --> A${i + 1}`).join('\n')}`);
  draw('flowchart TD\n A[New] --> B');
  await settled();
  assert.deepEqual(panels().map(panel => /Old|New/.exec(panel.textContent!)?.[0]), ['New']);
});

test('a drawing that Mermaid mounts again without a change keeps one panel, and it goes with the element', async () => {
  const { element, extension, settled, panels } = await page();
  element.innerHTML = '<svg id="same"></svg>';
  for (let i = 0; i < 3; i++) { extension.afterMount(element, {}, {}, { source: 'flowchart TD\n A --> B' }); await settled(); }
  assert.equal(panels().length, 1);
  element.remove();
  await settled();
  assert.equal(panels().length, 0);
});

test('steps go with their drawing, when an error or nothing takes its place', async () => {
  const { element, draw, settled, panels } = await page();
  draw('flowchart TD\n A --> B');
  await settled();
  element.innerHTML = '<p>Syntax error</p>';
  await settled();
  assert.equal(panels().length, 0);
});

test('a type without a writer adds nothing, and a text that fails is reported', async () => {
  const { draw, settled, panels, errors } = await page();
  draw('pie\n "a": 1');
  await settled();
  assert.deepEqual([panels().length, errors.length], [0, 0]);
  draw('flowchart TD\n A --> --> B');
  await settled();
  assert.deepEqual([panels().length, errors.length], [0, 1]);
});

test('steps move with their element, and go when it goes from its new place', async () => {
  const { document, element, draw, settled, panels } = await page();
  draw('flowchart TD\n A --> B');
  await settled();
  const other = document.createElement('section');
  document.body.append(other);
  other.append(element);
  await settled();
  assert.equal(element.nextElementSibling, panels()[0]);
  other.prepend(element);
  await settled();
  assert.equal(element.nextElementSibling, panels()[0]);
  element.remove();
  await settled();
  assert.equal(panels().length, 0);
});
