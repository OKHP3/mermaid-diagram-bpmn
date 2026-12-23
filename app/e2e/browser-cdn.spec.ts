/**
 * Browser CDN adoption contract.
 *
 * The example imports Mermaid from jsDelivr and the source-built plugin from
 * the static site through native browser ESM.
 */
import { test, expect } from '@playwright/test';

test.describe('standalone browser CDN proof', () => {
  test('loads the pinned Mermaid/plugin pair and renders an SVG', async ({ page }) => {
    const pluginResponse = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/bpmn-plugin.mjs'));
    await page.goto('browser-cdn-example.html');
    const response = await pluginResponse;
    expect(response.ok()).toBe(true);
    expect(new URL(response.url()).origin).toBe(new URL(page.url()).origin);
    expect(response.headers()['content-type']).toMatch(/javascript/);
    const status = page.locator('#status');

    await expect(status).toHaveAttribute('data-state', 'ok', { timeout: 30_000 });
    await expect(status).toContainText('mermaid@13.0.0');
    await expect(status).toContainText('source-built BPMN plugin');
    await expect(page.getByRole('link', { name: 'Download the BPMN plugin ES module' })).toHaveAttribute('href', './bpmn-plugin.mjs');
    await expect(page.locator('#output svg')).toBeVisible();
    await expect(page.locator('#output svg .bpmn-task')).toBeVisible();
  });

  test('surfaces a failure state instead of silently succeeding', async ({ page }) => {
    await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
    await page.goto('browser-cdn-example.html');
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'error', { timeout: 30_000 });
    await expect(page.locator('#status')).toContainText('Render failed');
    await expect(page.locator('#status')).toHaveAttribute('role', 'status');
  });
});
