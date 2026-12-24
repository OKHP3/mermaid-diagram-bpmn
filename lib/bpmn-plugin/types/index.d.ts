import type { DiagramPlugin } from 'mermaid';

/** The Mermaid version this build was tested with. */
export declare const MERMAID_VERSION_TARGET: string;

/** Register with `mermaid.registerPlugins([bpmnPlugin])` before rendering bpmn-beta. */
export declare const bpmnPlugin: DiagramPlugin;
export default bpmnPlugin;

/** Options under `bpmn` in `mermaid.initialize()` or in front matter. */
export interface BpmnConfig {
  /** Font size of element labels in pixels. Shapes scale with it. Defaults to the theme's. */
  fontSize?: number;
  /** Least space between rows. Default 22. */
  nodeSpacing?: number;
  /** Least space between columns. Default 36. */
  rankSpacing?: number;
  /** Scale down to the width of the page. Default true. */
  useMaxWidth?: boolean;
}

declare module 'mermaid' {
  interface MermaidConfig {
    /** Options for bpmn-beta diagrams. */
    bpmn?: BpmnConfig;
  }
}
