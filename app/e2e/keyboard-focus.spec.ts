/**
 * What axe cannot check: reaching every control with the Tab key, seeing where the focus is,
 * seeing where a field begins, and reading a page with wider text spacing.
 *
 * WCAG 2.2: 2.1.1, 2.1.2, 2.4.7, 2.4.11, 1.4.11 and 1.4.12.
 */
import { expect, test, type Page } from '@playwright/test';

const ROUTES = ['', 'guide', 'playground?view=split', 'plugin', 'intake', 'sessions', 'skills', 'walkthrough'];

test.skip(({ browserName }) => browserName !== 'chromium', 'Safari leaves links out of the Tab order by default.');

/** Contrast of two CSS colors, and the first solid color behind an element. */
async function addColorHelpers(page: Page) {
  await page.addStyleTag({ content: '* { transition: none !important; animation: none !important; scroll-behavior: auto !important; }' });
  await page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const rgba = (color: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const luminance = (color: string) => {
      const [r, g, b] = rgba(color).slice(0, 3).map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    Object.assign(window, {
      contrast: (a: string, b: string) => {
        const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
        return (high + 0.05) / (low + 0.05);
      },
      behind: (element: Element | null) => {
        for (let el = element; el; el = el.parentElement) {
          const color = getComputedStyle(el).backgroundColor;
          if (rgba(color)[3] > 242) return color;
        }
        return 'rgb(255, 255, 255)';
      },
    });
  });
}

interface Helpers { contrast(a: string, b: string): number; behind(element: Element | null): string }

for (const route of ROUTES) {
  for (const theme of ['light', 'dark']) {
    test(`/${route} shows the keyboard focus on every control, ${theme}`, async ({ page }) => {
      await page.goto(route);
      await expect(page.locator('main h1').first()).toBeVisible();
      await addColorHelpers(page);
      const total = await page.evaluate(dark => {
        document.documentElement.classList.toggle('dark', dark);
        const controls = [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]')]
          .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0);
        controls.forEach((el, i) => { el.dataset.stop = String(i); });
        return controls.length;
      }, theme === 'dark');

      const reached = new Set<string>();
      const problems: string[] = [];
      for (let press = 0; press < total + 5 && reached.size < total; press++) {
        await page.keyboard.press('Tab');
        const stop = await page.evaluate(() => {
          const { contrast, behind } = window as unknown as Helpers;
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const style = getComputedStyle(el);
          const box = el.getBoundingClientRect();
          const x = Math.min(innerWidth - 1, Math.max(0, box.x + box.width / 2));
          const seen = [Math.max(box.top + 2, 1), box.top + box.height / 2, Math.min(box.bottom - 2, innerHeight - 1)]
            .map(y => document.elementFromPoint(x, y))
            .some(top => top && (el.contains(top) || top.contains(el) || top.closest('label')?.contains(el)));
          const inside = parseFloat(style.outlineOffset) < 0;
          // The skip link and the fold control draw their own ring.
          const own = style.boxShadow !== 'none' || !!el.querySelector('.bpmn-fold-ring');
          const marked = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2
            && contrast(style.outlineColor, behind(inside ? el : el.parentElement)) >= 3;
          return {
            id: el.dataset.stop,
            name: `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`,
            seen, marked: marked || own,
          };
        });
        if (!stop) continue;
        if (stop.id !== undefined) reached.add(stop.id);
        if (!stop.marked) problems.push(`no clear focus mark: ${stop.name}`);
        if (!stop.seen) problems.push(`focus is covered: ${stop.name}`);
      }
      expect(problems).toEqual([]);
      expect(reached.size, 'controls reached with the Tab key').toBe(total);
    });
  }
}

test('fields have an outline that shows where they are', async ({ page }) => {
  const faint: string[] = [];
  for (const route of ['playground?view=split', 'intake', 'sessions', 'skills', 'guide']) {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    await addColorHelpers(page);
    for (const dark of [false, true]) {
      const found = await page.evaluate(on => {
        const { contrast, behind } = window as unknown as Helpers;
        document.documentElement.classList.toggle('dark', on);
        return [...document.querySelectorAll('input:not([type=checkbox], [type=radio]), select, textarea')]
          .filter(el => el.checkVisibility() && parseFloat(getComputedStyle(el).borderTopWidth) > 0)
          .map(el => ({ el, ratio: contrast(getComputedStyle(el).borderTopColor, behind(el.parentElement)) }))
          .filter(({ ratio }) => ratio < 3)
          .map(({ el, ratio }) => `${el.tagName.toLowerCase()} ${el.getAttribute('aria-label') ?? el.id}: ${ratio.toFixed(2)}`);
      }, dark);
      faint.push(...found.map(text => `/${route} ${dark ? 'dark' : 'light'}, ${text}`));
    }
  }
  expect(faint).toEqual([]);
});

test('wider text spacing cuts nothing off', async ({ page }) => {
  const cut: string[] = [];
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    const clipped = () => page.evaluate(() => [...document.querySelectorAll('body *')]
      .filter(el => !el.closest('svg') && !el.matches('.sr-only, input, textarea') && el.checkVisibility() && el.clientHeight > 1 && el.textContent?.trim())
      .filter(el => ['hidden', 'clip'].includes(getComputedStyle(el).overflowX) || ['hidden', 'clip'].includes(getComputedStyle(el).overflowY))
      .filter(el => el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
      .map(el => `${el.tagName.toLowerCase()} "${el.textContent?.trim().slice(0, 40)}"`));
    const before = new Set(await clipped());
    // The values of WCAG 2.2, 1.4.12.
    await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }' });
    cut.push(...(await clipped()).filter(text => !before.has(text)).map(text => `/${route} ${text}`));
  }
  expect(cut).toEqual([]);
});

test('Escape closes a header menu and gives the focus back to its button', async ({ page }) => {
  await page.goto('');
  for (const id of ['nav-plugin-dropdown', 'nav-learn-dropdown']) {
    const button = page.getByTestId(id);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).toBeFocused();
  }
});
