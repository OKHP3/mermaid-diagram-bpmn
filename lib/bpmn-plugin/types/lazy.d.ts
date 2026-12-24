import type { DiagramPlugin } from 'mermaid';

/** Register with `mermaid.registerPlugins([bpmnLazy])`. Loads the plugin when a page first needs it. */
export declare const bpmnLazy: {
  readonly id: string;
  readonly detector: (text: string, config?: Readonly<Record<string, unknown>>) => boolean;
  readonly loader: () => Promise<DiagramPlugin>;
};
export default bpmnLazy;
