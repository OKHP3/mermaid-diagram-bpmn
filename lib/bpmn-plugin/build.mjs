/**
 * Builds the package. Every entry is one file without imports, so each can also
 * be copied and served on its own. Only `lazy.mjs` refers to another, `index.mjs`, and
 * only `check.mjs`, the command, imports from Node.
 */
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const at = path => fileURLToPath(new URL(path, import.meta.url));

// index.mjs and index.cjs. The website builds these with the same config file.
await build({ configFile: at('vite.config.ts') });

const entry = (name, format, fileName) => build({
  configFile: false,
  root: at('.'),
  build: {
    outDir: at('dist'),
    emptyOutDir: false,
    minify: format === 'iife',
    lib: { entry: at(`src/${name}.ts`), name: 'BpmnPlugin', formats: [format], fileName: () => fileName },
    rollupOptions: { external: ['./index.mjs'] },
  },
});
await entry('detector', 'es', 'detector.mjs');
await entry('lazy', 'es', 'lazy.mjs');
await entry('folding', 'es', 'folding.mjs');
await entry('steps', 'es', 'steps.mjs');
await entry('language', 'es', 'language.mjs');
await entry('browser', 'iife', 'browser.js');

// The command. It runs in Node, so the file modules stay imports.
await build({
  configFile: false,
  root: at('.'),
  build: {
    outDir: at('dist'),
    emptyOutDir: false,
    minify: false,
    target: 'node20',
    lib: { entry: at('src/check.ts'), formats: ['es'], fileName: () => 'check.mjs' },
    rollupOptions: { external: /^node:/, output: { banner: '#!/usr/bin/env node' } },
  },
});

for (const name of ['index', 'detector', 'lazy', 'folding', 'steps', 'language']) copyFileSync(at(`types/${name}.d.ts`), at(`dist/${name}.d.ts`));
copyFileSync(at('types/index.d.ts'), at('dist/index.d.cts'));
