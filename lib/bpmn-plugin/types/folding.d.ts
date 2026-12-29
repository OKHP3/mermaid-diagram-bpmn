import type { ExtensionPlugin } from 'mermaid';
import type {} from './index.js';

/**
 * Lets a reader open and close sub-processes with a click, Enter or Space.
 * Register it beside the plugin: `mermaid.registerPlugins([bpmnPlugin, bpmnFolding])`.
 */
export declare const bpmnFolding: ExtensionPlugin;
export default bpmnFolding;
