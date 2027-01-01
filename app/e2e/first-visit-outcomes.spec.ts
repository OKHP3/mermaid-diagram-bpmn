/**
 * First-visit outcome evaluation.
 *
 * This is a repeatable task walkthrough, not a substitute for moderated user
 * research. It records whether a fresh browser context can reach the promised
 * artifact or verification point without maintainer guidance.
 */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

const route = (path: string) => path.replace(/^\/+/, '');

async function timedTask(page: Page, name: string, action: () => Promise<void>) {
  const started = Date.now();
  await action();
  const elapsedMs = Date.now() - started;
  console.log(`[first-visit] ${name}: completed in ${elapsedMs} ms`);
  test.info().annotations.push({ type: 'time-to-outcome', description: `${name}: ${elapsedMs} ms` });
}

async function openHome(page: Page) {
  await page.goto(route('/'));
  await expect(page.getByTestId('heading-hero')).toBeVisible();
}

test.describe('First-visit outcome evaluation — desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the guide opens the same source it teaches and supplies the agent files', async ({ page }) => {
    await openHome(page);
    await page.getByTestId('nav-learn-dropdown').click();
    await page.getByRole('menuitem', { name: 'User guide' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Read your first process diagram');
    const figure = page.locator('figure:visible');
    for (const [label, line] of [
      ['A decision', 'g1 ==> t3: "no"'],
      ['Parallel work', 'and g2 "Join"'],
      ['A handoff', 't5 ~~> t3'],
    ]) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(figure.locator('.guide-canvas svg')).toBeVisible();
      await figure.locator('summary').click();
      await expect(figure.locator('pre')).toContainText(line);
    }
    const shown = await figure.locator('pre').innerText();
    const tasks = page.getByLabel('What should your agent do?');
    await tasks.selectOption('session');
    await expect(page.locator('.guide-requests blockquote')).toContainText('session-result.json');
    await tasks.selectOption('intake');
    await expect(page.locator('.guide-requests blockquote')).toContainText('process-bundle.json');
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await page.getByRole('button', { name: 'Copy request' }).click();
    await expect(page.locator('.guide-requests [role="status"]')).toContainText('copy it manually');
    for (const name of ['agent-tasks.json', 'agents.md']) {
      const pending = page.waitForEvent('download');
      await page.locator(`[download="${name}"]`).click();
      const file = await pending;
      expect(file.suggestedFilename()).toBe(name);
      const expected = readFileSync(new URL(`../../docs/guide/${name}`, import.meta.url), 'utf8');
      const actual = readFileSync(await file.path(), 'utf8');
      if (name.endsWith('.json')) expect(JSON.parse(actual)).toEqual(JSON.parse(expected));
      else expect(actual).toBe(expected);
    }
    await figure.getByRole('link', { name: 'Open in Workbench' }).click();
    await expect(page.getByTestId('select-example')).toHaveValue('03-pool-lane');
    await expect(page.getByRole('tab', { name: 'Split' })).toHaveAttribute('aria-selected', 'true');
    expect((await page.getByTestId('textarea-bpmn-source').inputValue()).trim()).toBe(shown.trim());
  });

  test('Create a diagram: reach a usable source and export controls', async ({ page, browserName }) => {
    await openHome(page);
    await timedTask(page, 'create a diagram', async () => {
      await page.getByTestId('button-open-playground').click();
      await expect(page).toHaveURL(/playground/);
      await page.getByRole('tab', { name: 'Split', exact: true }).click();
      await expect(page.getByTestId('div-diagram-preview')).toBeVisible();
      await expect(page.getByTestId('div-diagram-preview')).toBeVisible();
      await expect(page.getByTestId('button-copy-source')).toBeEnabled();
      await expect(page.getByTestId('button-download-mmd')).toBeEnabled();
      await expect(page.getByTestId('button-export-svg')).toBeEnabled();

      if (browserName === 'chromium') {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.getByTestId('button-copy-source').click();
        await expect(page.getByTestId('copy-live-region')).toContainText('Source copied');
      }

      const sourceDownload = page.waitForEvent('download');
      await page.getByTestId('button-download-mmd').click();
      await expect((await sourceDownload).suggestedFilename()).toMatch(/\.mmd$/);

      const svgDownload = page.waitForEvent('download');
      await page.getByTestId('button-export-svg').click();
      await expect((await svgDownload).suggestedFilename()).toMatch(/\.svg$/);
    });
  });

  test('Use with Mermaid: verify host proof and find integration guidance', async ({ page }) => {
    await openHome(page);
    await timedTask(page, 'use with Mermaid', async () => {
      const path = page.getByTestId('link-path-mermaid');
      await expect(path).toBeInViewport({ ratio: 1 });
      await path.click();
      await expect(page).toHaveURL(/mermaid-host-demo/);
      const installLink = page.getByTestId('host-demo-install').getByRole('link', { name: 'Plugin installation' });
      await expect(installLink).toBeVisible();
      await expect(page.getByTestId('version-metadata')).toContainText('strict');
      await expect(page.getByTestId('svg-output-demo-linear').locator('svg')).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.getByTestId('version-metadata')).toContainText(
        '13 rendered · 1 expected error',
      );
      await installLink.click();
      await expect(page).toHaveURL(/\/plugin$/);
      await expect(page.getByRole('heading', { name: 'Plugin Installation' })).toBeVisible();
    });
  });

  test('Start a process workflow: identify the first step and download its starter pack', async ({
    page,
  }) => {
    await openHome(page);
    await timedTask(page, 'start a process workflow', async () => {
      const path = page.getByTestId('link-path-skills');
      await expect(path).toBeInViewport({ ratio: 1 });
      await path.click();
      await expect(page).toHaveURL(/skills/);
      await expect(page.getByTestId('start-here-panel')).toBeVisible();
      await expect(page.getByTestId('start-here-env-notice')).toContainText(
        'not in this browser',
      );
      await expect(page.getByTestId('start-here-recommended-skill')).toContainText(
        'Process Intake & Scope',
      );
      await expect(page.getByTestId('button-copy-first-agent-prompt')).toBeVisible();
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download Starter Pack' }).click();
      const pack = await download;
      expect(pack.suggestedFilename()).toBe('bp-skill-starter-pack.zip');

      // Every file that a page in the pack links to or names must be in the pack.
      const files = unzipSync(readFileSync(await pack.path()));
      const skill = 'skills/okhp3-process-intake-and-scope';
      const missing = Object.keys(files).filter(name => name.endsWith('.md')).flatMap(name => {
        const text = strFromU8(files[name]);
        const links = [...text.matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)/g)].map(m => posix.join(posix.dirname(name), m[1]));
        const named = name === `${skill}/SKILL.md`
          ? [...text.matchAll(/`((?:references|scripts|assets|evals)\/[\w./-]+\.\w+)`/g)].map(m => `${skill}/${m[1]}`)
          : [];
        return [...links, ...named].filter(target => !files[target]).map(target => `${name}: ${target}`);
      });
      expect(missing).toEqual([]);
      expect(files[`${skill}/scripts/validate-pir.mjs`]).toBeTruthy();
    });
  });
});

test('the diagram lets the page scroll until somebody clicks it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto(route('/playground?view=split'));
  const canvas = page.getByTestId('div-diagram-preview');
  const zoom = page.getByTestId('zoom-level');
  await expect(canvas.locator('svg').first()).toBeVisible();
  const scale = await zoom.innerText();
  await canvas.hover();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await expect(zoom).toHaveText(scale);

  await canvas.click({ position: { x: 8, y: 300 } });
  const before = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 200);
  await expect(zoom).not.toHaveText(scale);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test.describe('First-visit outcome evaluation — small screen and recovery', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('the guide fits a full handoff on a phone and prints all lessons', async ({ page }) => {
    await page.goto(route('/guide'));
    await page.getByRole('button', { name: 'A handoff' }).click();
    await page.getByRole('button', { name: 'Fit whole diagram' }).click();
    const canvas = page.locator('.guide-canvas:visible');
    expect(await canvas.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.getByRole('button', { name: 'Enlarge labels' }).click();
    expect(await canvas.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.guide-canvas:visible')).toHaveCount(3);
    await expect(page.locator('.guide-print-task:visible')).toHaveCount(7);
  });

  test('mobile path chooser remains actionable and keyboard activation reaches Playground', async ({
    page,
  }) => {
    await openHome(page);
    for (const id of ['button-open-playground', 'link-path-mermaid', 'link-path-skills'])
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });

    const started = Date.now();
    await page.getByTestId('button-open-playground').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/playground/);
    await expect(page.getByTestId('div-diagram-preview')).toBeVisible();
    const elapsedMs = Date.now() - started;
    console.log(`[first-visit] mobile keyboard path selection: completed in ${elapsedMs} ms`);
    test.info().annotations.push({
      type: 'time-to-outcome',
      description: `mobile keyboard path selection: ${elapsedMs} ms`,
    });
  });

  test('invalid source preserves editing and recovers to a valid preview', async ({ page }) => {
    await page.goto(route('/playground?view=split'));
    const editor = page.getByTestId('textarea-bpmn-source');
    await expect(editor).toBeVisible();

    const started = Date.now();
    await editor.fill('process-map\nthis is not valid syntax');
    await expect(page.getByTestId('text-parse-error-detail')).toBeVisible();
    await expect(editor).toHaveValue(/this is not valid syntax/);

    await editor.fill('process-map\nstart s "Start"\nend e "End"\ns --> e');
    await expect(page.getByTestId('text-parse-error-detail')).toBeHidden();
    await expect(page.getByTestId('div-diagram-preview')).toBeVisible();
    const elapsedMs = Date.now() - started;
    console.log(`[first-visit] invalid-source recovery: completed in ${elapsedMs} ms`);
    test.info().annotations.push({
      type: 'time-to-outcome',
      description: `invalid-source recovery: ${elapsedMs} ms`,
    });
  });
});
