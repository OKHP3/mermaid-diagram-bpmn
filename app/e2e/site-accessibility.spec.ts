/**
 * Every page, in both themes and at phone width, against the WCAG 2.2 A and AA rules that
 * axe can check, and against sideways scrolling.
 *
 * What a tool can check is only part of accessibility. This keeps that part from slipping.
 */
import { expect, test } from '@playwright/test';
import axe from 'axe-core';

const ROUTES = [
  '', 'playground?view=split', 'dsl', 'architecture', 'roadmap', 'about', 'plugin', 'mermaid-host-demo', 'comparison', 'release',
  'privacy', 'intake', 'sessions', 'skills', 'skills/okhp3-visual-process-modeling',
  'walkthrough', 'walkthrough/purchase-approval', 'walkthrough/employee-offboarding', 'walkthrough/vendor-onboarding',
];

test.skip(({ browserName }) => browserName !== 'chromium', 'The rules read the page, not the browser.');

for (const route of ROUTES) {
  test(`/${route} passes the automated accessibility rules`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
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
