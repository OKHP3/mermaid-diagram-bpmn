/**
 * The drawn diagram against the WCAG 2.1 A and AA criteria that a machine can measure
 * (docs/diagram-accessibility-audit-2026-12-31.md has the whole list and what is left to people).
 *
 * The packaged plugin draws every example in every Mermaid theme, and the browser says what color
 * each label, line and marker really has and what is painted under it.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const MERMAID = join(HERE, '../node_modules/mermaid/dist');
const read = (folder: string) => readdirSync(folder).filter(file => file.endsWith('.mmd')).sort()
  .map(file => ({ name: file.replace('.mmd', ''), source: readFileSync(join(folder, file), 'utf8') }));
const DIAGRAMS = [...read(resolve(HERE, '../examples')), ...read(resolve(HERE, '../../docs/guide/examples'))];
const THEMES = ['default', 'dark', 'redux', 'redux-color', 'redux-dark', 'redux-dark-color', 'classic', 'classic-dark',
  'forest', 'neutral', 'base', 'neo', 'neo-dark'];

test.skip(({ browserName }) => browserName !== 'chromium', 'The rules read the drawing, not the browser.');

type Measured = { what: string; ratio: number; needs: number };
type Audit = {
  /** Draws with the packaged plugin. Only where `openHost` ran. */
  draw(source: string, theme: string): Promise<SVGSVGElement>;
  contrasts(svg: SVGSVGElement, page: string): Measured[];
};
declare global { interface Window { audit: Audit } }

/** Adds the functions that measure a drawing to the page. */
async function measure(page: Page) {
  await page.evaluate(() => {
    const brush = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    /** `color` over `under`, as the screen shows it. */
    const over = (color: string, under: number[]) => {
      brush.fillStyle = `rgb(${under.join(' ')})`;
      brush.fillRect(0, 0, 1, 1);
      brush.fillStyle = color;
      brush.fillRect(0, 0, 1, 1);
      return [...brush.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const luminance = (color: number[]) => {
      const [r, g, b] = color.map(value => value / 255).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: number[], b: number[]) => {
      const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    };

    window.audit = {
      contrasts(svg, page) {
        const base = over(page, [255, 255, 255]);
        const painted: SVGGeometryElement[] = [];
        /** The color under a point, and the classes of what gives it. */
        const under = (x: number, y: number) => {
          let [color, cls] = [base, ''];
          const at = svg.createSVGPoint();
          [at.x, at.y] = [x, y];
          for (const shape of painted) {
            if (shape.isPointInFill(at)) [color, cls] = [over(getComputedStyle(shape).fill, color), shape.getAttribute('class') ?? ''];
          }
          return { color, cls };
        };
        const found: Measured[] = [];
        for (const element of svg.querySelectorAll<SVGGraphicsElement>('g :is(circle, rect, polygon, path, text)')) {
          const cls = element.getAttribute('class') ?? '';
          const { fill, stroke } = getComputedStyle(element);
          const what = `${element.closest('[aria-label], [data-id]')?.getAttribute('data-id')} ${cls}`;
          if (element.tagName === 'text') {
            const box = element.getBBox();
            // The middle of the label, turned with it.
            const turn = element.transform.baseVal.consolidate()?.matrix;
            const middle = svg.createSVGPoint();
            [middle.x, middle.y] = [box.x + box.width / 2, box.y + box.height / 2];
            const at = turn ? middle.matrixTransform(turn) : middle;
            const { color: below } = under(at.x, at.y);
            found.push({ what, ratio: contrast(over(fill, below), below), needs: 4.5 });
            continue;
          }
          const shape = element as SVGGeometryElement;
          if (stroke !== 'none') {
            const { x, y } = shape.getPointAtLength(shape.getTotalLength() / 3);
            const { color: below, cls: meets } = under(x, y);
            // Two connectors that end at the same place share an arrowhead.
            if (meets !== 'bpmn-arrow' || cls !== meets) found.push({ what, ratio: contrast(over(stroke, below), below), needs: 3 });
          }
          if (fill !== 'none') painted.push(shape);
        }
        return found;
      },
    } as Audit;
  });
}

/** A page with Mermaid and the packaged plugin. */
async function openHost(page: Page) {
  await page.route('**/audit-mermaid/**', route => route.fulfill({
    path: join(MERMAID, new URL(route.request().url()).pathname.split('/audit-mermaid/')[1]), contentType: 'text/javascript',
  }));
  await page.route('**/audit.html', route => route.fulfill({
    body: '<!doctype html><html lang="en"><head><title>Audit</title></head><body><main><h1>Audit</h1><div id="out"></div></main></body></html>',
    contentType: 'text/html',
  }));
  await page.goto('audit.html');
  await measure(page);
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ new URL(path, location.href).href);
    const [{ createMermaid }, { bpmnPlugin }] = await Promise.all([load('./audit-mermaid/mermaid.esm.min.mjs'), load('./bpmn-plugin.mjs')]);
    let surface = '';
    const mermaid = createMermaid();
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
    await mermaid.registerPlugins([{
      ...bpmnPlugin,
      render(model: unknown, layout: unknown, ctx: { theme: { color(name: string): string } }, w: unknown) {
        surface = ctx.theme.color('background');
        bpmnPlugin.render(model, layout, ctx, w);
      },
    }]);

    let count = 0;
    window.audit = {
      ...window.audit,
      async draw(source, theme) {
        const { svg } = await mermaid.render(`audit-${count++}`, source, { config: { theme } });
        const out = document.getElementById('out')!;
        out.innerHTML = svg;
        const drawn = out.querySelector('svg')!;
        drawn.style.background = surface;
        return drawn;
      },
    };
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`labels, lines and markers stand out in every theme on a ${scheme} system`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme: scheme });
    await openHost(page);
    // Only `auto` follows the system.
    for (const theme of scheme === 'light' ? [...THEMES, 'auto'] : ['auto']) {
      const faint = await page.evaluate(async ({ diagrams, theme }) => {
        const problems: string[] = [];
        for (const { name, source } of diagrams) {
          const svg = await window.audit.draw(source, theme);
          const all = window.audit.contrasts(svg, getComputedStyle(svg).backgroundColor);
          if (all.length < 5) problems.push(`${name}: only ${all.length} measurements`);
          for (const { what, ratio, needs } of all) if (ratio < needs) problems.push(`${name}: ${what} ${ratio.toFixed(2)}`);
        }
        return problems;
      }, { diagrams: DIAGRAMS, theme });
      expect([...new Set(faint)], theme).toEqual([]);
    }
  });
}

test('the playground draws in colors that stand out, light and dark', async ({ page }) => {
  for (const { name } of read(resolve(HERE, '../examples'))) {
    await page.goto(`playground?example=${name}&view=diagram`);
    const drawing = page.getByTestId('div-diagram-preview').locator('svg[aria-labelledby]').first();
    await expect(drawing).toBeVisible();
    await page.addStyleTag({ content: '* { transition: none !important; animation: none !important; }' });
    await measure(page);
    for (const dark of [false, true]) {
      await page.evaluate(on => document.documentElement.classList.toggle('dark', on), dark);
      const faint = await drawing.evaluate(svg => {
        let behind: Element | null = svg;
        while (behind && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement;
        const all = window.audit.contrasts(svg as SVGSVGElement, behind ? getComputedStyle(behind).backgroundColor : 'white');
        return all.length < 5 ? ['nothing measured'] : all.filter(({ ratio, needs }) => ratio < needs).map(({ what, ratio }) => `${what} ${ratio.toFixed(2)}`);
      });
      expect([...new Set(faint)], `${name}, ${dark ? 'dark' : 'light'}`).toEqual([]);
    }
  }
});

test('a screen reader finds every element and connector by name', async ({ page }) => {
  await openHost(page);
  const session = await page.context().newCDPSession(page);
  for (const { name, source } of DIAGRAMS) {
    const names = await page.evaluate(async source => {
      const svg = await window.audit.draw(source, 'default');
      // Chromium still reads what is inside an image. Others may not, and ARIA says they should not.
      if (svg.querySelector('[role="img"] [aria-label]') || svg.getAttribute('role') === 'img') return [];
      return [...svg.querySelectorAll('g[aria-label], a[aria-label]')].map(item => item.getAttribute('aria-label')!);
    }, source);
    // The tree that the browser hands to a screen reader, not the attributes.
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const heard = new Set(nodes.filter(node => !node.ignored).map(node => node.name?.value));
    expect(names.length, name).toBeGreaterThan(0);
    expect(names.filter(label => !heard.has(label)), name).toEqual([]);
  }
});

test('the drawing passes the automated rules', async ({ page }) => {
  await openHost(page);
  await page.addScriptTag({ content: axe.source });
  for (const { name, source } of DIAGRAMS) {
    const violations = await page.evaluate(async source => {
      const svg = await window.audit.draw(source, 'default');
      const { axe: runner } = window as unknown as { axe: typeof axe };
      const { violations } = await runner.run(svg, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
      return violations.flatMap(({ id, nodes }) => nodes.map(node => `${id}: ${node.target.join(' ')}`));
    }, source);
    expect(violations, name).toEqual([]);
  }
});

test('labels stay whole with the text spacing that a reader can set', async ({ page }) => {
  await openHost(page);
  const lost: string[] = [];
  for (const { name, source } of DIAGRAMS) {
    lost.push(...await page.evaluate(async ({ name, source }) => {
      const svg = await window.audit.draw(source, 'default');
      const style = document.createElement('style');
      style.textContent = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }';
      document.head.append(style);
      const view = svg.getBoundingClientRect();
      const cut = [...svg.querySelectorAll('text')].filter(text => {
        const box = text.getBoundingClientRect();
        return box.left < view.left - 1 || box.right > view.right + 1 || box.top < view.top - 1 || box.bottom > view.bottom + 1;
      }).map(text => `${name}: ${text.textContent}`);
      style.remove();
      return cut;
    }, { name, source }));
  }
  expect(lost).toEqual([]);
});
