/**
 * Playground lint warnings — real-browser coverage.
 *
 * Confirms advisory diagnostics remain visibly distinct from parse errors and
 * never block rendering of a valid process-map diagram.
 */

import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const SOURCE_WITH_WARNING = [
  'process-map',
  'accTitle: Browser lint warning',
  'task:user t1 "Review request"',
  'end e1 "Complete"',
  't1 --> e1',
].join('\n');

const LEADING_COMMENTS = Array.from(
  { length: 40 },
  (_, index) => `%% Context note ${index + 1}`,
);
const SOURCE_WITH_DISTANT_GATEWAY_WARNING = [
  'process-map',
  ...LEADING_COMMENTS,
  'start s1 "Start"',
  'xor g1 "Route?"',
  'end e1 "Done"',
  's1 --> g1',
  'g1 --> e1',
].join('\n');
const GATEWAY_WARNING_LINE = 43;

const SOURCE_WITH_ASSOCIATION = [
  'process-map',
  'start s1 "Start"',
  'task t1 "Review request"',
  'end e1 "Complete"',
  'note n1 "See SLA policy"',
  's1 --> t1',
  't1 --> e1',
  't1 --- n1',
].join('\n');

test('shows an amber in-viewport warning panel while the diagram still renders', async ({ page }) => {
  await page.goto('playground?view=split');

  await page.locator('[data-testid="textarea-bpmn-source"]').fill(SOURCE_WITH_WARNING);

  const warningPanel = page.locator('[data-testid="div-lint-warnings"]');
  const warningBadge = page.locator('[data-testid="badge-lint-warnings"]');
  const diagram = page.locator('[data-testid="div-diagram-preview"] svg');

  await expect(warningPanel).toBeVisible();
  await expect(warningPanel).toHaveClass(/bg-amber-50\/80/);
  await expect(warningPanel).toContainText('Warning');
  await expect(warningPanel).toContainText('diagram still renders');
  await expect(warningBadge).toHaveText('1 warning');
  await expect(page.locator('[data-testid="text-parse-error"]')).toHaveCount(0);
  await expect(diagram).toBeVisible();
  await expect(diagram).toContainText('Review request');

  await expect.poll(() => warningPanel.evaluate((panel) => {
    const rect = panel.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
});

test('shows a lint warning line and takes the author to the flagged source row', async ({ page }) => {
  await page.goto('playground?view=split');

  const textarea = page.locator('[data-testid="textarea-bpmn-source"]');
  await textarea.fill(SOURCE_WITH_DISTANT_GATEWAY_WARNING);

  const lineButton = page.getByRole('button', {
    name: `Go to line ${GATEWAY_WARNING_LINE} for GATEWAY_SINGLE_OUTFLOW`,
  });
  await expect(lineButton).toHaveText(`Line ${GATEWAY_WARNING_LINE}`);
  await textarea.evaluate((editor) => {
    editor.scrollTop = 0;
    editor.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await lineButton.click();

  const highlight = page.locator('[data-testid="editor-lint-warning-line-highlight"]');
  await expect(highlight).toHaveAttribute('data-lint-warning-line', String(GATEWAY_WARNING_LINE));
  await expect(textarea).toBeFocused();
  await expect.poll(() => textarea.evaluate((editor) => editor.scrollTop)).toBeGreaterThan(0);
});

test('downloads association styling without flow markers in exported SVG', async ({ page }) => {
  await page.goto('playground?view=split');
  await page.locator('[data-testid="textarea-bpmn-source"]').fill(SOURCE_WITH_ASSOCIATION);

  const diagram = page.locator('[data-testid="div-diagram-preview"] svg');
  await expect(diagram).toBeVisible();
  const association = diagram.locator('g:has(> .bpmn-flow-association)');
  await expect(association).toHaveCount(1);
  await expect(association.locator('> *')).toHaveCount(1);
  await expect(association.locator('.bpmn-flow-association')).toHaveCSS('stroke-dasharray', '1px, 4px');

  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('button-export-svg').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.svg$/);

  const exportedPath = await download.path();
  expect(exportedPath, 'SVG download should have a readable temporary path').toBeTruthy();
  const exportedSvg = readFileSync(exportedPath!, 'utf8');
  expect(exportedSvg).toMatch(/<g[^>]*><path [^>]*class="bpmn-flow-association"[^>]*(\/>|><\/path>)<\/g>/);
  expect(exportedSvg).toMatch(/\.bpmn-flow-association \{[^}]*stroke-dasharray: 1 4/);
  // A document viewer does not know the site's custom properties.
  expect(exportedSvg).not.toContain('var(--border');
  expect(exportedSvg).not.toContain('hsl(');
});
