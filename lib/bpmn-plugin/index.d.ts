import type { DiagramPlugin } from 'mermaid';

/** Exact Mermaid host targeted by this package build. */
export declare const MERMAID_VERSION_TARGET: string;

/** Register with mermaid.registerPlugins([bpmnPlugin]) before rendering bpmn-beta. */
export declare const bpmnPlugin: DiagramPlugin;
export default bpmnPlugin;
