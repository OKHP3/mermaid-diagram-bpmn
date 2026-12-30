import type { DiagramPlugin } from 'mermaid';

/** The Mermaid version this build was tested with. */
export declare const MERMAID_VERSION_TARGET: string;

/** Register with `mermaid.registerPlugins([bpmnPlugin])` before rendering process-map. */
export declare const bpmnPlugin: DiagramPlugin;
export default bpmnPlugin;

/** Options under `process-map` in `mermaid.initialize()` or in front matter. */
export interface BpmnConfig {
  /** Font size of element labels in pixels. Shapes scale with it. Defaults to the theme's. */
  fontSize?: number;
  /** Least space between rows. Default 22. */
  nodeSpacing?: number;
  /** Least space between columns. Default 36. */
  rankSpacing?: number;
  /** Scale down to the width of the page. Default true. */
  useMaxWidth?: boolean;
  /** How many levels of sub-process to draw open. 0 folds them all. A `view` in the text comes first. */
  depth?: number;
  /** The id of a sub-process or call to draw as a page of its own. */
  focus?: string;
  /** Whether a reader can open and close sub-processes in the page, where `bpmnFolding` is registered. Default true. */
  foldToggle?: boolean;
}

declare module 'mermaid' {
  interface MermaidConfig {
    /** Options for process-map diagrams. */
    'process-map'?: BpmnConfig;
    /** The section of these options until 0.3.0. It is still read, and `process-map` comes first. */
    bpmn?: BpmnConfig;
  }
}
