/**
 * host-demo.spec.ts
 *
 * Exercises BPMN rendering, accessibility, SVG downloads, and error reporting
 * through the strict Mermaid host demo in Chromium, Firefox, and WebKit.
 */

import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Navigate to the demo page and wait until the render phase is complete. */
async function loadDemoPage(page: Page) {
  await page.goto('mermaid-host-demo');
  // The version-metadata panel is always rendered, regardless of diagram state.
  await expect(page.locator('[data-testid="version-metadata"]')).toBeVisible({ timeout: 15_000 });
}

/**
 * Wait for a specific diagram's SVG output to appear.
 * Uses a generous timeout because mermaid.registerExternalDiagrams() +
 * mermaid.render() is async and depends on the browser's script parse time.
 */
async function expectSvgRendered(page: Page, diagramId: string) {
  const locator = page.locator(`[data-testid="svg-output-${diagramId}"] svg`);
  await expect(locator).toBeVisible({ timeout: 30_000 });
  // SVG must be non-trivial — confirm it has a viewBox or width attribute.
  const el = locator.first();
  const viewBox = await el.getAttribute('viewBox');
  const width   = await el.getAttribute('width');
  expect(viewBox || width, `SVG for ${diagramId} has no viewBox or width`).toBeTruthy();
}

/** Assert an error panel appears for the given diagram ID. */
async function expectErrorPanel(page: Page, diagramId: string) {
  await expect(
    page.locator(`[data-testid="error-${diagramId}"]`),
  ).toBeVisible({ timeout: 30_000 });
}

// ── Metadata panel ────────────────────────────────────────────────────────────

test.describe('Host demo — metadata panel', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('version-metadata panel is visible', async ({ page }) => {
    await expect(page.locator('[data-testid="version-metadata"]')).toBeVisible();
  });

  test('security level badge shows strict', async ({ page }) => {
    const metadata = page.locator('[data-testid="version-metadata"]');
    await expect(metadata).toContainText('strict');
  });

  test('environment badge shows real browser DOM', async ({ page }) => {
    await expect(page.locator('[data-testid="version-metadata"]')).toContainText('real browser DOM');
  });

  test('plugin target badge shows the Mermaid version', async ({ page }) => {
    const metadata = page.locator('[data-testid="version-metadata"]');
    await expect(metadata).toContainText(/mermaid@\d+\.\d+\.\d+/);
  });
});

// ── Flat flow (01-linear-process) ─────────────────────────────────────────────

test.describe('Host demo — flat flow diagram (01-linear-process.mmd)', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('renders without error', async ({ page }) => {
    await expectSvgRendered(page, 'demo-linear');
    // Error panel must NOT be present
    await expect(page.locator('[data-testid="error-demo-linear"]')).not.toBeVisible();
  });

  test('SVG exposes the diagram name and description to assistive technology', async ({ page }) => {
    await expectSvgRendered(page, 'demo-linear');
    const svg = page.getByTestId('svg-output-demo-linear').getByRole('img', { name: 'Simple Linear Process' });
    await expect(svg).toBeVisible();
    await expect(svg).toHaveAccessibleDescription('A single user task between a start event and an end event.');
    await expect(svg.locator('.bpmn-task')).toHaveCount(1);
  });
});

test('process text shows the native Mermaid text rendering and can be copied', async ({ page, browserName }) => {
  await loadDemoPage(page);
  const panel = page.getByTestId('diagram-panel-demo-linear');
  const summary = panel.locator('summary').filter({ hasText: 'Process text' });
  const text = panel.locator('pre[id="demo-linear-text"]');
  await expect(summary).toBeVisible();
  await expect(text).toBeHidden();
  await summary.click();
  await expect(text).toBeVisible();
  await expect(text).toContainText('Simple Linear Process');
  // The text rendering is a drawing: a typed task box, its name, and arrowheads.
  await expect(text).toContainText('\u256d\u2500 user \u2500');
  await expect(text).toContainText('Submit Request');
  await expect(text).toContainText('\u2500\u25b6');
  await expect(text).toContainText('(\u25cf)');
  const copy = panel.getByRole('button', { name: 'Copy process text' });
  await expect(copy).toBeEnabled();
  if (browserName === 'chromium') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await copy.click();
    await expect(panel.getByRole('status')).toHaveText('Process text copied.');
  }
});

// ── Intermediate event export ─────────────────────────────────────────────────

test.describe('Host demo — intermediate event SVG export', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('downloaded SVG retains the plain double-ring circles and label', async ({ page }) => {
    const panel = page.locator('[data-testid="diagram-panel-demo-intermediate-event"]');
    const svg = panel.locator('[data-testid="svg-output-demo-intermediate-event"] svg');
    await expect(svg).toBeVisible({ timeout: 30_000 });

    const intermediateGroup = svg.locator('g').filter({ hasText: 'Validated' }).first();
    await expect(intermediateGroup.locator('circle')).toHaveCount(2);
    await expect(intermediateGroup.locator('circle').nth(0)).toHaveAttribute('r', '18');
    await expect(intermediateGroup.locator('circle').nth(1)).toHaveAttribute('r', '15');
    await expect(intermediateGroup).toContainText('Validated');

    const downloadPromise = page.waitForEvent('download');
    await panel.getByTestId('button-export-svg-demo-intermediate-event').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('intermediate-event.svg');

    const exportedPath = await download.path();
    expect(exportedPath, 'intermediate-event SVG download should be readable').toBeTruthy();
    const radii = await page.evaluate(markup => {
      const root = new DOMParser().parseFromString(markup, 'image/svg+xml');
      const label = Array.from(root.querySelectorAll('g > text')).find(text => text.textContent === 'Validated');
      return Array.from(label?.parentElement?.querySelectorAll('circle.bpmn-event, circle.bpmn-event-inner') ?? [], circle => circle.getAttribute('r'));
    }, readFileSync(exportedPath!, 'utf8'));
    expect(radii).toEqual(['18', '15']);
  });
});

// ── Collapsed subprocess export ───────────────────────────────────────────────

test.describe('Host demo — collapsed subprocess SVG export', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('downloaded SVG retains the task-sized box, boxed plus marker, and label', async ({ page }) => {
    const panel = page.locator('[data-testid="diagram-panel-demo-collapsed-subprocess"]');
    const svg = panel.locator('[data-testid="svg-output-demo-collapsed-subprocess"] svg');
    await expect(svg).toBeVisible({ timeout: 30_000 });
    await expect(svg).toContainText('Process Order');

    const downloadPromise = page.waitForEvent('download');
    await panel.getByTestId('button-export-svg-demo-collapsed-subprocess').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('collapsed-subprocess.svg');

    const exportedPath = await download.path();
    expect(exportedPath, 'collapsed-subprocess SVG download should be readable').toBeTruthy();
    const subprocess = await page.evaluate(markup => {
      const root = new DOMParser().parseFromString(markup, 'image/svg+xml');
      const rect = root.querySelector('rect.bpmn-task');
      if (!rect) return null;
      const [left, top, width, height, radius] = ['x', 'y', 'width', 'height', 'rx']
        .map(name => Number(rect.getAttribute(name)));
      const centerX = left + width / 2;
      const markerY = top + height - 9;
      const markers = rect.parentElement?.querySelectorAll('line.bpmn-subprocess-marker') ?? [];
      const markerOffsets = Array.from(markers, line => [
        Number(line.getAttribute('x1')) - centerX,
        Number(line.getAttribute('y1')) - markerY,
        Number(line.getAttribute('x2')) - centerX,
        Number(line.getAttribute('y2')) - markerY,
      ]);
      return { width, height, radius, markerOffsets, label: rect.parentElement?.querySelector('text')?.textContent };
    }, readFileSync(exportedPath!, 'utf8'));
    expect(subprocess).toEqual({
      width: 132,
      height: 64,
      radius: 8,
      markerOffsets: [[-3.5, 0, 3.5, 0], [0, -3.5, 0, 3.5]],
      label: 'Process Order',
    });
  });
});

// ── Gateway decision (02-gateway-decision) ────────────────────────────────────

test.describe('Host demo — gateway diagram (02-gateway-decision.mmd)', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('gateway diagram renders without error', async ({ page }) => {
    await expectSvgRendered(page, 'demo-gateway');
    await expect(page.locator('[data-testid="error-demo-gateway"]')).not.toBeVisible();
  });

  test('gateway SVG shows both decisions and the default-flow slash', async ({ page }) => {
    await expectSvgRendered(page, 'demo-gateway');
    const svg = page.locator('[data-testid="svg-output-demo-gateway"] svg');
    await expect(svg.locator('polygon.bpmn-gateway')).toHaveCount(1);
    await expect(svg.locator('.bpmn-flow-conditional')).toHaveCount(2);
    await expect(svg.locator('.bpmn-flow-default')).toHaveCount(1);
    await expect(svg.locator('.bpmn-slash')).toHaveCount(1);
  });
});

// ── Pool / lane (08-purchase-order-approval) ──────────────────────────────────

test.describe('Host demo — pool/lane diagram (08-purchase-order-approval.mmd)', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('pool/lane diagram renders without error', async ({ page }) => {
    await expectSvgRendered(page, 'demo-purchase-order');
    await expect(page.locator('[data-testid="error-demo-purchase-order"]')).not.toBeVisible();
  });

  test('pool/lane SVG contains pool-related bpmn-* classes', async ({ page }) => {
    await expectSvgRendered(page, 'demo-purchase-order');
    const svg = page.locator('[data-testid="svg-output-demo-purchase-order"] svg');
    const hasPoolClass = await svg.evaluate((el) =>
      el.querySelector('.bpmn-pool, .bpmn-lane, [class*="bpmn-pool"], [class*="bpmn-lane"]') !== null,
    );
    expect(hasPoolClass, 'Pool/lane SVG should contain pool or lane elements').toBe(true);
  });
});

// ── Cross-pool / message flow (06-cross-pool-collaboration) ───────────────────

test.describe('Host demo — cross-pool message flow (06-cross-pool-collaboration.mmd)', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('cross-pool diagram renders without error', async ({ page }) => {
    await expectSvgRendered(page, 'demo-cross-pool');
    await expect(page.locator('[data-testid="error-demo-cross-pool"]')).not.toBeVisible();
  });

  test('cross-pool SVG shows three message flows with open arrowheads', async ({ page }) => {
    await expectSvgRendered(page, 'demo-cross-pool');
    const svg = page.locator('[data-testid="svg-output-demo-cross-pool"] svg');
    await expect(svg.locator('path.bpmn-flow-message')).toHaveCount(3);
    await expect(svg.locator('polygon.bpmn-arrow-open')).toHaveCount(3);
  });
});

test.describe('Host demo — non-purchase process corpus', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  for (const [diagramId, title] of [
    ['demo-employee-onboarding', 'Employee onboarding'],
    ['demo-quote-to-order', 'Quote to order'],
    ['demo-support-ticket', 'Support ticket triage'],
  ]) {
    test(`${title} renders as a non-empty Mermaid SVG`, async ({ page }) => {
      await expectSvgRendered(page, diagramId);
      await expect(page.locator(`[data-testid="error-${diagramId}"]`)).not.toBeVisible();
      const shapeCount = await page
        .locator(`[data-testid="svg-output-${diagramId}"] svg [class*="bpmn-"]`)
        .count();
      expect(shapeCount, `${title} SVG should contain BPMN shapes`).toBeGreaterThan(0);
    });
  }
});

// ── Error case — invalid source ───────────────────────────────────────────────

test.describe('Host demo — error case (invalid bpmn-beta source)', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('error panel shows the parser diagnostic for nested pools', async ({ page }) => {
    await expectErrorPanel(page, 'demo-error-case');
    await expect(page.getByTestId('error-demo-error-case')).toContainText('pools cannot be nested');
  });

  test('error panel does not crash the page — other diagrams still render', async ({ page }) => {
    // The flat flow diagram should still render even when the error-case entry fails.
    await expectSvgRendered(page, 'demo-linear');
  });

  test('no top-level registration error — only the per-diagram error panel shows', async ({ page }) => {
    // The registration-error testid appears only when registerExternalDiagrams() itself throws.
    await expect(page.locator('[data-testid="registration-error"]')).not.toBeVisible();
  });
});

// ── Render-status badge ───────────────────────────────────────────────────────

test.describe('Host demo — render-status badge', () => {
  test.beforeEach(async ({ page }) => { await loadDemoPage(page); });

  test('render-status badge eventually appears after loading', async ({ page }) => {
    // Wait for at least one diagram output — confirms the page is no longer in 'loading' phase.
    await expectSvgRendered(page, 'demo-linear');
    // The metadata panel now shows a render-status badge
    await expect(page.locator('[data-testid="version-metadata"]')).toContainText(/rendered|error/i);
  });
});
