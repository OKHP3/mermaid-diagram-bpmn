/**
 * Reading a process without looking at the drawing: with the keyboard only, at
 * the level of detail that the drawing shows.
 */
import { test, expect } from '@playwright/test';

test('a keyboard reader follows a decision to both outcomes', async ({ page }) => {
  await page.goto('playground?example=15-order-to-cash&view=diagram');
  const toggle = page.getByRole('button', { name: 'Read as steps' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  const steps = page.getByRole('region', { name: 'Order to cash, step by step' });
  await expect(steps.getByRole('listitem')).toHaveCount(9);
  const decision = steps.getByRole('listitem').filter({ hasText: 'Decide: Credit approved?' });

  await decision.getByRole('link', { name: 'step 5' }).focus();
  await page.keyboard.press('Enter');
  await expect(steps.getByText('5. Ship the order.')).toBeFocused();
  await expect(steps.getByText('5. Ship the order.')).toBeInViewport();

  await decision.getByRole('link', { name: 'step 9' }).focus();
  await page.keyboard.press('Enter');
  await expect(steps.getByText('9. End: Order declined.')).toBeFocused();
  await expect(steps.getByText('9. End: Order declined.')).toBeInViewport();
});

test('the steps open with the drawing, and both fit on a phone', async ({ page }) => {
  await page.goto('playground?example=15-order-to-cash&view=diagram&steps=1');
  const steps = page.getByTestId('section-steps');
  const canvas = page.getByTestId('div-diagram-preview');
  const [picture, text] = [await canvas.boundingBox(), await steps.boundingBox()];
  expect(text!.x).toBeGreaterThanOrEqual(picture!.x + picture!.width - 1);
  await canvas.getByRole('button', { name: 'Sub-process: Collect the payment', exact: true }).click();
  await expect(steps).toContainText('7.6. Send a reminder. Go back to step 7.1.');

  await page.setViewportSize({ width: 360, height: 780 });
  const [above, below] = [await canvas.boundingBox(), await steps.boundingBox()];
  expect(below!.y).toBeGreaterThanOrEqual(above!.y + above!.height - 1);
  expect(Math.min(above!.height, below!.height)).toBeGreaterThan(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
