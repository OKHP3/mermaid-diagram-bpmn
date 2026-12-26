/**
 * For a page without a bundler: `<script src=".../dist/browser.js">`, before or
 * after Mermaid's own script. Mermaid's CDN build reads this queue.
 */
import { bpmnPlugin } from '../../../app/src/lib/bpmn-plugin';

const page = globalThis as { mermaidPlugins?: unknown[] };
(page.mermaidPlugins ??= []).push({ ...bpmnPlugin, package: '@okhp3/mermaid-diagram-bpmn' });
