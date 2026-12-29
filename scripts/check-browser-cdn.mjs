#!/usr/bin/env node
/**
 * Verify the native ESM import paths used by the standalone browser example.
 * Playwright verifies the emitted plugin module and renders the example.
 */
import fs from 'node:fs/promises';
import process from 'node:process';

const html = await fs.readFile(new URL('../app/public/browser-cdn-example.html', import.meta.url), 'utf8');
const urls = [...html.matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/[^"' ]+/g)].map(([url]) => url);
const mermaidUrl = 'https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.esm.min.mjs';
const failures = [];
if (urls.length !== 1 || urls[0] !== mermaidUrl || !html.includes(`const MERMAID_URL = "${mermaidUrl}"`)) {
  failures.push(`Expected only the pinned Mermaid CDN import at ${mermaidUrl}`);
}
if (!html.includes('const PLUGIN_URL = "./bpmn-plugin.mjs"') || !html.includes('import(PLUGIN_URL)') ||
    !html.includes('registerPlugins([bpmnPlugin, bpmnFolding])') || !html.includes('securityLevel: "strict"')) {
  failures.push('Expected the standalone example to import and register the local plugin module in strict mode');
}
try {
  const response = await fetch(mermaidUrl, { method: 'HEAD', signal: AbortSignal.timeout(15_000) });
  if (!response.ok) failures.push(`${response.status} ${response.statusText} for ${mermaidUrl}`);
  if (!response.headers.get('content-type')?.includes('javascript') ||
      response.headers.get('access-control-allow-origin') !== '*') {
    failures.push(`Expected a cross-origin JavaScript module at ${mermaidUrl}`);
  }
} catch (error) {
  failures.push(`Could not reach ${mermaidUrl}. ${error.message}`);
}
if (failures.length) {
  console.error('[check:browser-cdn] FAIL');
  failures.forEach((failure) => console.error(`  ${failure}`));
  process.exit(1);
}
console.log('[check:browser-cdn] OK. Pinned Mermaid CDN module is available and the example uses the local plugin.');
