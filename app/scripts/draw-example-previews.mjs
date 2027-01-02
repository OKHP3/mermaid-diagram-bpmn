/**
 * Draws the link preview picture of each workbench example, 1200 by 630, into public/previews/.
 *
 *   node scripts/draw-example-previews.mjs          all of them
 *   node scripts/draw-example-previews.mjs cookies  the ones with this in their id
 *
 * Needs the network for the two fonts, and Chromium: Playwright's own, or the one that CHROMIUM_PATH names. Run it after changing an
 * example or its name: page-previews.test.ts fails until then. It can't
 * tell that the drawing itself changed, so run it after a change to the layout or the shapes too.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { Router } from "wouter";
import { examplePicture, exampleFingerprint } from "./page-previews.mjs";

const app = resolve(import.meta.dirname, "..");
const record = resolve(app, "scripts/example-previews.json");

/** The colors of public/opengraph.jpg, because the site's own ones are CSS variables. */
const THEME = {
  lineColor: "#1a3a34", mainBkg: "#f6f2ec", nodeBorder: "#c46a2c", clusterBkg: "#ffffff", clusterBorder: "#1a3a34",
  textColor: "#0f172a", primaryColor: "#c46a2c", fontFamily: '"DM Sans"',
};

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

const page = (name, drawing) => `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=DM+Sans:wght@400;500;600&display=block">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; padding: 36px 44px 28px; display: flex; flex-direction: column; gap: 22px; color: #0f172a;
    background: linear-gradient(#e4ddd3 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, #e4ddd3 1px, transparent 1px) 0 0 / 28px 28px, #f0ebe4; }
  h1 { font: 400 46px/1.1 "Alfa Slab One"; }
  main { flex: 1; min-height: 0; padding: 14px; background: #f6f2ec; border: 2px solid #1a3a34; }
  main > *, main svg { display: block; width: 100%; height: 100%; max-width: none; }
  p { font: 500 24px/1.2 "DM Sans"; color: #1a3a34; }
</style>
<h1>${escape(name)}</h1><main>${drawing}</main><p>BPMN for Mermaid. Written as text, drawn in the browser.</p>`;

async function draw(only = "") {
  const vite = await createServer({ root: app, configFile: resolve(app, "vite.config.ts"), server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const { BPMN_EXAMPLES } = await vite.ssrLoadModule("/src/lib/bpmn-examples.ts");
    const { BpmnRenderer } = await vite.ssrLoadModule("/src/lib/bpmn-renderer.tsx");
    const { getStyles } = await vite.ssrLoadModule("/src/lib/bpmn-styles.ts");
    const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    const drawn = {};
    for (const example of BPMN_EXAMPLES) {
      if (!example.id.includes(only)) continue;
      const drawing = renderToStaticMarkup(
        createElement(Router, { ssrPath: "/" }, createElement(BpmnRenderer, { source: example.source, interactivityHint: false })),
      ).replace(/<style>[^<]*<\/style>/, () => `<style>${getStyles(THEME)}</style>`);
      await tab.setContent(page(example.name, drawing), { waitUntil: "networkidle" });
      const fonts = await tab.evaluate(async () => {
        await document.fonts.ready;
        return ['46px "Alfa Slab One"', '24px "DM Sans"'].every((font) => document.fonts.check(font)) && document.fonts.size > 0;
      });
      if (!fonts) throw new Error("The fonts did not load, so the picture would look wrong.");
      const file = resolve(app, "public", examplePicture(example.id));
      mkdirSync(dirname(file), { recursive: true });
      await tab.screenshot({ path: file });
      drawn[example.id] = exampleFingerprint(example);
      console.log(file);
    }
    if (Object.keys(drawn).length === 0) throw new Error(`No example has "${only}" in its id.`);
    const before = only ? JSON.parse(readFileSync(record, "utf8")) : {};
    writeFileSync(record, `${JSON.stringify({ ...before, ...drawn }, null, 2)}\n`);
  } finally {
    await browser.close();
    await vite.close();
  }
}

await draw(process.argv[2]);
