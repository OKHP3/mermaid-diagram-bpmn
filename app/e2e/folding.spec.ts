/**
 * Opening and closing sub-processes with a pointer and with the keyboard:
 * in the Playground, and in a page that uses Mermaid with the packaged plugin.
 */
import { test, expect, type Locator } from '@playwright/test';

const control = (diagram: Locator, name: string) => diagram.getByRole('button', { name, exact: true });

test('the Playground opens one sub-process at a time', async ({ page }) => {
  await page.goto('playground?example=15-order-to-cash&view=diagram');
  const canvas = page.getByTestId('div-diagram-preview');
  const credit = control(canvas, 'Sub-process: Check credit');
  await expect(credit).toHaveAttribute('aria-expanded', 'false');
  await credit.click();
  await expect(credit).toHaveAttribute('aria-expanded', 'true');
  await expect(control(canvas, 'Sub-process: Take the order')).toHaveAttribute('aria-expanded', 'false');

  const review = control(canvas, 'Sub-process: Review the account');
  await review.focus();
  await page.keyboard.press('Enter');
  await expect(review).toHaveAttribute('aria-expanded', 'true');
  await expect(review).toBeFocused();
  await page.keyboard.press('Space');
  await expect(review).toHaveAttribute('aria-expanded', 'false');

  await credit.click();
  await expect(credit).toHaveAttribute('aria-expanded', 'false');
  await expect(review).toHaveCount(0);
});

test('a Playground link opens at the level it was shared at', async ({ page }) => {
  await page.goto('playground?example=15-order-to-cash&view=diagram&page=credit&levels=0');
  const canvas = page.getByTestId('div-diagram-preview');
  await expect(page.getByTestId('select-page')).toHaveValue('credit');
  const review = control(canvas, 'Sub-process: Review the account');
  await expect(review).toHaveAttribute('aria-expanded', 'false');
  await review.click();
  await expect(page).toHaveURL(/[?&]open=review(&|$)/);
  await page.reload();
  await expect(review).toHaveAttribute('aria-expanded', 'true');
});

test('the packaged extension opens sub-processes in a page of its own', async ({ page }) => {
  await page.goto('browser-cdn-example.html');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 });
  const diagram = page.locator('#folding');
  const credit = control(diagram, 'Sub-process: Check credit');
  await expect(credit).toHaveAttribute('aria-expanded', 'false');
  await credit.click();
  await expect(credit).toHaveAttribute('aria-expanded', 'true');
  await expect(diagram).toContainText('Compare with the limit');

  const review = control(diagram, 'Sub-process: Review the account');
  await review.focus();
  await page.keyboard.press('Enter');
  await expect(review).toHaveAttribute('aria-expanded', 'true');
  await expect(review).toBeFocused();
  await expect(diagram).toContainText('Write a recommendation');

  await credit.click();
  await expect(credit).toHaveAttribute('aria-expanded', 'false');
  await expect(diagram).not.toContainText('Compare with the limit');
});
