/**
 * The page behind a step: following it from a shape, from the mark of a box that
 * opens, and from the written steps, with a pointer and with the keyboard.
 */
import { test, expect } from '@playwright/test';

test('a shape and the mark of a folded box lead to their reasons in a page of its own', async ({ page }) => {
  await page.goto('browser-cdn-example.html');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 });
  const diagram = page.locator('#folding');
  const ship = diagram.getByRole('link', { name: 'User task: Ship the order', exact: true });
  await ship.click();
  await expect(page).toHaveURL(/#why-ship$/);

  // The mark goes to the reason. The box around it still opens.
  const credit = diagram.getByRole('link', { name: 'Why this step: Check credit', exact: true });
  const box = diagram.getByRole('button', { name: 'Sub-process: Check credit', exact: true });
  await credit.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#why-credit$/);
  await expect(box).toHaveAttribute('aria-expanded', 'false');
  await box.click();
  await expect(box).toHaveAttribute('aria-expanded', 'true');
  await credit.click();
  await expect(box).toHaveAttribute('aria-expanded', 'true');

  // A pointer needs room to hit it (WCAG 2.2, 2.5.8).
  const size = (await credit.boundingBox())!;
  expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(20);
});

test('the Playground opens a link in a new tab, and says when an address has no page here', async ({ page, context }) => {
  await context.route('https://example.com/**', route => route.fulfill({ body: 'The reason', contentType: 'text/plain' }));
  await page.goto('playground?example=01-linear-process&view=split&steps=1');
  await page.getByTestId('textarea-bpmn-source').fill([
    'process-map', 'task a "Call back"', 'task b "Write it down"', 'a --> b',
    'click a href "https://example.com/why" "Why this step"', 'click b href "#act-002" "Why this step"',
  ].join('\n'));
  const canvas = page.getByTestId('div-diagram-preview');
  const steps = page.getByTestId('section-steps');
  for (const link of [canvas.getByRole('link', { name: 'Task: Call back' }), steps.getByRole('link', { name: 'Why this step' })]) {
    const opened = context.waitForEvent('page');
    await link.click();
    const reason = await opened;
    await expect(reason).toHaveURL('https://example.com/why');
    await reason.close();
  }
  await canvas.getByRole('link', { name: 'Task: Write it down' }).click();
  await expect(page.getByTestId('text-link-note')).toHaveText('The link #act-002 opens where the diagram is published.');
  await expect(page).not.toHaveURL(/#/);

  // Moving the canvas from a linked shape is not a click on it.
  const at = (await canvas.getByRole('link', { name: 'Task: Call back' }).boundingBox())!;
  const pages = context.pages().length;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2 + 40, at.y + at.height / 2 + 20, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(context.pages()).toHaveLength(pages);
});
