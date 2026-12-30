/**
 * Public comparison evidence regression.
 *
 * This runs against the production build served by playwright.config.ts and
 * checks only the evidence visitors need to see on the comparison route. It
 * intentionally does not cover keyboard navigation, scrolling, or responsive
 * layout behavior.
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const sourceBaseline = JSON.parse(readFileSync(
  new URL('../../docs/dfki-7699-source-baseline.json', import.meta.url),
  'utf8',
));

const PUBLIC_SYNTAX_LABELS = [
  'process-map',
  'DFKI #7699',
  '@derari',
  'PlantUML',
  'Mermaid flowchart',
];

const DERARI_CATEGORY_HEADINGS = [
  '# linear flow',
  '# gateway split',
  '# pool / lane structure',
  '# message flow',
];

test.describe('Syntax comparison public evidence', () => {
  test('keeps syntax labels, @derari categories, and review dates visible', async ({ page }) => {
    await page.goto('comparison');
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Syntax Comparison' }),
    ).toBeVisible();

    for (const label of PUBLIC_SYNTAX_LABELS) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }

    const derariCode = page.locator('pre').filter({ hasText: '# linear flow' });
    await expect(derariCode).toBeVisible();
    for (const heading of DERARI_CATEGORY_HEADINGS) {
      await expect(derariCode).toContainText(heading);
    }

    await expect(
      page.getByText('DFKI #7699 example source', { exact: true }).locator('..'),
    ).toContainText(
      `The automated source recheck on ${sourceBaseline.reviewedAt} found no newer DOI or preprint link in the issue material reviewed.`,
    );
    await expect(
      page.getByText('DFKI #7699 example source', { exact: true }).locator('..'),
    ).toContainText(
      'Publication status remains unverified; the check cannot prove that no DOI or preprint exists.',
    );
    await expect(page.getByRole('link', { name: 'Mermaid issue #8160' }))
      .toHaveAttribute('href', 'https://github.com/mermaid-js/mermaid/issues/8160');
    await expect(
      page.getByText('@derari live prototype', { exact: true }).locator('..'),
    ).toContainText('checked 2026-08-21');
  });
});
