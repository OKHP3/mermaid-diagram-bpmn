import type { DiagramPlugin } from 'mermaid';
import type {} from './index.js';

/** Register with `mermaid.registerPlugins([bpmnLazy])`. Loads the plugin when a page first needs it. */
export declare const bpmnLazy: {
  readonly id: string;
  readonly detector: (text: string, config?: Readonly<Record<string, unknown>>) => boolean;
  readonly formats: readonly ['svg', 'ascii'];
  readonly loader: () => Promise<DiagramPlugin>;
};
export default bpmnLazy;
