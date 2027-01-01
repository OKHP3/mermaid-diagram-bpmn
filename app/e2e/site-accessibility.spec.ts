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
  // Measure the colors of each theme, not those halfway between the two. axe can't judge text on
  // a gradient, so take the grid lines away.
  await page.addStyleTag({ content: '* { transition: none !important; animation: none !important; } .forge-grid { background-image: none !important; }' });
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
  await page.setViewportSize({ width: 320, height: 780 });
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
    const { edge, items: boxes } = await page.locator('.forge-header').evaluate(header => {
      const shown = [...header.querySelectorAll<HTMLElement>('.forge-brand-title, .forge-nav-link, .forge-icon-btn')]
        .filter(element => element.offsetWidth > 0)
        .map(element => element.getBoundingClientRect());
      const row = getComputedStyle(header.firstElementChild!);
      const edge = header.firstElementChild!.getBoundingClientRect().right - parseFloat(row.paddingRight);
      return { edge, items: shown.map(({ left, right, height }) => ({ left, right, height })) };
    });
    expect(boxes[0].height, `the app name is one line high at ${width} px`).toBeLessThan(25);
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].left, `item ${i} starts after the one before it at ${width} px`).toBeGreaterThanOrEqual(boxes[i - 1].right);
      expect(boxes[i].height, `item ${i} is one line high at ${width} px`).toBeLessThan(40);
    }
    expect(boxes.at(-1)!.right, `the last button is inside ${width} px`).toBeLessThanOrEqual(edge + 0.5);
  }
});

// The same values are in Mermaid Theme Builder. See app/docs/okh-forge-ui-contract.md.
test('the header, footer and grid look like Mermaid Theme Builder', async ({ page }) => {
  await page.goto('privacy');
  await expect(page.locator('main h1').first()).toBeVisible();
  const title = page.locator('.forge-brand-title');
  await expect(title).toHaveCSS('font-family', /^"Alfa Slab One"/);
  await expect(title).toHaveCSS('font-size', '17px');
  await expect(title).toHaveCSS('color', 'rgb(232, 220, 200)');
  const footer = page.locator('.forge-footer');
  await expect(footer).toHaveCSS('background-color', 'rgb(15, 26, 23)');
  await expect(footer).toHaveCSS('font-size', '11px');
  const grid = page.locator('.forge-grid');
  await expect(grid).toHaveCSS('background-size', '28px 28px');
  await expect(grid).toHaveCSS('background-image', /rgba\(0, 0, 0, 0\.02\d*\)/);
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await expect(grid).toHaveCSS('background-image', /rgba\(255, 255, 255, 0\.0[12]\d*\)/);
});

test('buttons and the selected view look like Mermaid Theme Builder', async ({ page }) => {
  const rust = 'rgb(195, 107, 44)';
  // Links on reading pages stay pills.
  await page.goto('');
  expect(await page.locator('main .forge-btn-primary').first().evaluate(e => parseFloat(getComputedStyle(e).borderRadius))).toBeGreaterThan(100);
  await page.goto('sessions');
  await expect(page.locator('.session-workspace .forge-btn-primary').first()).toHaveCSS('background-color', rust);
  const other = page.locator('.session-workspace .forge-btn-outline').first();
  await expect(other).toHaveCSS('border-radius', '6px');
  await other.hover();
  await expect(other).toHaveCSS('border-color', rust);
  await page.goto('intake');
  const main = page.locator('.intake-page .forge-btn-primary').first();
  await expect(main).toHaveCSS('border-radius', '6px');
  await expect(main).toHaveCSS('background-color', rust);
  await page.goto('playground');
  const selected = page.locator('.workbench-view-tabs [aria-selected="true"]');
  await expect(selected).toHaveCSS('border-radius', '6px');
  await expect(selected).toHaveCSS('background-color', rust);
  await expect(page.getByTestId('button-toggle-theme')).toHaveAccessibleName(/^Light theme/);
  await expect(page.locator('[data-testid="button-toggle-theme"] svg.lucide-sun')).toBeVisible();
  await page.getByTestId('button-toggle-theme').click();
  await expect(page.getByTestId('button-toggle-theme')).toHaveAccessibleName(/^Dark theme/);
  await expect(page.locator('[data-testid="button-toggle-theme"] svg.lucide-moon')).toBeVisible();
});

test('the open phone menu passes the automated accessibility rules', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('privacy');
  await page.getByTestId('button-toggle-menu').click();
  await page.locator('#mobile-nav a[href$="/playground"]').click();
  await page.getByTestId('button-toggle-menu').click();
  await expect(page.locator('.forge-mobile-nav-link--active')).toBeVisible();
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => {
    const { axe: runner } = window as unknown as { axe: typeof axe };
    const result = await runner.run('.forge-header', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return result.violations.flatMap(({ id, nodes }) => nodes.map(node => `${id}: ${node.target.join(' ')}`));
  });
  expect(violations).toEqual([]);
});
