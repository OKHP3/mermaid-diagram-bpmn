/**
 * Every page, in both themes and at phone width, against the WCAG 2.2 A and AA rules that
 * axe can check, and against sideways scrolling.
 *
 * What a tool can check is only part of accessibility. This keeps that part from slipping.
 */
import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';

const ROUTES = [
  '', 'guide', 'playground?view=split', 'playground?example=15-order-to-cash&steps=1', 'dsl', 'architecture', 'roadmap', 'about', 'plugin', 'mermaid-host-demo', 'comparison', 'release',
  'privacy', 'intake', 'sessions', 'skills', 'skills/okhp3-visual-process-modeling',
  'walkthrough', 'walkthrough/purchase-approval', 'walkthrough/employee-offboarding', 'walkthrough/vendor-onboarding',
];

test.skip(({ browserName }) => browserName !== 'chromium', 'The rules read the page, not the browser.');

async function expectAccessible(page: Page) {
  // Measure the colors of each theme, not those halfway between the two.
  await page.addStyleTag({ content: '* { transition: none !important; animation: none !important; }' });
  await page.addScriptTag({ content: axe.source });
  for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(on => document.documentElement.classList.toggle('dark', on), dark);
    const violations = await page.evaluate(async () => {
      const { axe: runner } = window as unknown as { axe: typeof axe };
      const result = await runner.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
      return result.violations.flatMap(({ id, nodes }) => nodes.map(node => `${id}: ${node.target.join(' ')}`));
    });
    expect(violations, `${width} px, ${dark ? 'dark' : 'light'}`).toEqual([]);
  }
}

for (const route of ROUTES) {
  test(`/${route} passes the automated accessibility rules`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expectAccessible(page);
  });
}

for (const [state, source, sign] of [
  ['errors', 'process-map\ntaks t1 "Check"\nstart s1\ns1 -> t1', 'div-errors'],
  ['warnings', 'process-map\ntask t1 "Check"\ntask t2 "Send"\nt1 ~~> t2\nt1 ==> t2', 'div-lint-warnings'],
]) {
  test(`the playground stays readable with ${state}`, async ({ page }) => {
    await page.goto('playground?view=split');
    await page.getByTestId('textarea-bpmn-source').fill(source);
    await expect(page.getByTestId(sign)).toBeVisible();
    await expectAccessible(page);
  });
}

test('no page scrolls sideways on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const wide: string[] = [];
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (extra > 0) wide.push(`/${route}: ${extra} px`);
  }
  expect(wide).toEqual([]);
});

test('the header fits on one line from the narrowest phone to a tablet', async ({ page }) => {
  await page.goto('playground');
  await page.locator('.forge-brand-title').waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 768, 900, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const boxes = await page.locator('.forge-header').evaluate(header => {
      const shown = [...header.querySelectorAll<HTMLElement>('.forge-brand-title, .forge-nav-link, .forge-icon-btn')]
        .filter(element => element.offsetWidth > 0)
        .map(element => element.getBoundingClientRect());
      return shown.map(({ left, right, height }) => ({ left, right, height }));
    });
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].left, `item ${i} starts after the one before it at ${width} px`).toBeGreaterThanOrEqual(boxes[i - 1].right);
      expect(boxes[i].height, `item ${i} is one line high at ${width} px`).toBeLessThan(40);
    }
    expect(boxes.at(-1)!.right, `the last button is inside ${width} px`).toBeLessThanOrEqual(width - 8);
  }
});
