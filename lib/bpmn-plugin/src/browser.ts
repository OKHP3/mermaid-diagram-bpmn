/**
 * For a page without a bundler: `<script src=".../dist/browser.js">`, before or
 * after Mermaid's own script. Mermaid's CDN build reads this queue.
 */
import { bpmnFolding } from '../../../app/src/lib/bpmn-folding';
import { bpmnPlugin } from '../../../app/src/lib/bpmn-plugin';

const page = globalThis as { mermaidPlugins?: unknown[] };
for (const plugin of [bpmnPlugin, bpmnFolding]) {
  (page.mermaidPlugins ??= []).push({ ...plugin, package: '@okhp3/mermaid-diagram-bpmn' });
}
