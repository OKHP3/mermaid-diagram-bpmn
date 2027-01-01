/**
 * What the site tells a screen reader: announcements, page titles, and the names of tables
 * and scrolling areas. This checks what the browser passes on. Only a person with a screen
 * reader can say how it sounds: docs/experience-evaluation.md, "Manual accessibility session".
 */
import { expect, test, type Page } from '@playwright/test';
import { PAGES, SITE_TITLE } from '../scripts/page-previews.mjs';

/** Collects what every live region says from now on. */
async function listen(page: Page) {
  await page.evaluate(() => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    new MutationObserver(changes => {
      for (const { target } of changes) {
        const element = target instanceof Element ? target : target.parentElement;
        const text = element?.closest('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]')?.textContent?.trim();
        if (text && heard.at(-1) !== text) heard.push(text);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  return () => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
}

test('typing in the Workbench announces an error once, and when it is gone', async ({ page }) => {
  await page.goto('playground?view=source');
  const editor = page.getByRole('textbox', { name: 'Editable process-map source' });
  await editor.focus();
  await editor.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(area.value.length, area.value.length));
  const heard = await listen(page);
  await page.keyboard.type('\nx --> y', { delay: 100 });
  await expect(page.getByTestId('draft-save-status')).toContainText('Draft saved');
  await expect.poll(async () => (await heard()).length).toBe(1);
  expect((await heard())[0]).toMatch(/^2 errors\. Line \d+: .*"x"/);
  await editor.fill('process-map\nstart s "Go"\nend e "Done"\ns --> e');
  await expect.poll(async () => (await heard()).slice(1)).toEqual(['No errors or warnings.']);
});

test('a download or link that is refused says why', async ({ page }) => {
  await page.goto('playground?view=source');
  const editor = page.getByTestId('textarea-bpmn-source');
  await editor.fill('');
  const heard = await listen(page);
  await page.getByTestId('button-download-mmd').press('Enter');
  await expect.poll(heard).toContain('There is nothing to download. The source is empty.');
  await editor.fill(`process-map\n%% ${'x'.repeat(20_000)}`);
  await page.getByTestId('button-share-url').press('Enter');
  await expect.poll(heard).toContain('The source is too large for a link. Download the .mmd file instead.');
});

test('a brief that saves itself is not announced', async ({ page }) => {
  await page.goto('intake');
  const heard = await listen(page);
  await page.getByLabel('Process name', { exact: true }).fill('Buying equipment');
  await expect(page.getByText('Brief saved in this browser.')).toBeVisible();
  expect(await heard()).toEqual([]);
});

test('following links gives each page its title, and announces it', async ({ page }) => {
  await page.goto('privacy');
  const spoken = page.getByTestId('page-live-region');
  await expect(spoken).toBeEmpty();
  for (const [menu, item, route] of [
    ['For developers', 'Host Demo', 'mermaid-host-demo'], ['For developers', 'Release Manifest', 'release'],
    ['For developers', 'Syntax Comparison', 'comparison'], ['Guides', 'User guide', 'guide'],
    ['Guides', 'DSL Reference', 'dsl'], ['Guides', 'Architecture', 'architecture'],
    ['Guides', 'Roadmap', 'roadmap'], ['Guides', 'About', 'about'],
  ]) {
    await page.getByRole('button', { name: menu }).press('Enter');
    await page.getByRole('menuitem', { name: item }).press('Enter');
    const { title } = PAGES.find(entry => entry.route === route)!;
    await expect(page).toHaveTitle(title);
    await expect(spoken).toHaveText(title);
  }
  await page.getByTestId('link-home-logo').press('Enter');
  await expect(spoken).toHaveText(SITE_TITLE);
});

test('a page that loads slowly is announced with its own title', async ({ page }) => {
  await page.goto('privacy');
  await page.route(/\/assets\/Roadmap-.*\.js$/, async route => {
    await new Promise(done => setTimeout(done, 1500));
    await route.continue();
  });
  const heard = await listen(page);
  await page.getByRole('button', { name: 'Guides' }).press('Enter');
  await page.getByRole('menuitem', { name: 'Roadmap' }).press('Enter');
  await expect(page.locator('[data-page-loading]')).toBeVisible();
  await expect(page.getByTestId('page-live-region')).toHaveText('Roadmap | BPMN for Mermaid');
  expect(await heard()).toEqual(['Roadmap | BPMN for Mermaid']);
});

test('tables and scrolling areas have names, and tables have row and column headings', async ({ page }) => {
  let tables = 0;
  for (const { route } of [{ route: '' }, ...PAGES, { route: 'skills/okhp3-process-intake-and-scope' }]) {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    for (const table of await page.locator('table:visible').all()) {
      tables++;
      await expect(table, `table on /${route}`).toHaveAccessibleName(/\w/);
      expect(await table.locator('thead th:not([scope=col])').count(), `column headings on /${route}`).toBe(0);
      expect(await table.locator('tbody tr:not(:has(> th[scope=row]))').count(), `row headings on /${route}`).toBe(0);
    }
    const unnamed = await page.locator('main :is(div, pre, section)[tabindex="0"]').evaluateAll(areas => areas
      .filter(area => !area.getAttribute('role') && !area.matches('section') || !(area.getAttribute('aria-label') || area.getAttribute('aria-labelledby')))
      .map(area => area.outerHTML.slice(0, 120)));
    expect(unnamed, `scrolling areas on /${route}`).toEqual([]);
  }
  expect(tables).toBeGreaterThan(15);
});

test('the drawing can be read, not only panned', async ({ page }) => {
  await page.goto('playground');
  const canvas = page.getByRole('group', { name: /^Diagram canvas/ });
  await expect(canvas).toBeVisible();
  // Inside role="application" a screen reader passes keys on and stops reading.
  await expect(page.locator('[role="application"]')).toHaveCount(0);
});
