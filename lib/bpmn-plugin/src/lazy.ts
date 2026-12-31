/**
 * A small entry for web pages: the detector now, and the rest of the plugin when
 * a page has its first process-map diagram.
 */
import type { bpmnPlugin } from '../../../app/src/lib/bpmn-plugin';
import { DETECTOR_KEY, detect } from '../../../app/src/lib/bpmn-detector';

export const bpmnLazy = {
  id: DETECTOR_KEY,
  detector: detect,
  // Said here too, or Mermaid refuses text output until it has loaded the rest for a drawing.
  formats: ['svg', 'ascii'] as const,
  // The main entry beside this file in `dist/`, so a bundler makes one chunk of it.
  loader: async (): Promise<typeof bpmnPlugin> => {
    // @ts-expect-error It exists once the package is built.
    const module = await import('./index.mjs') as { bpmnPlugin: typeof bpmnPlugin };
    return module.bpmnPlugin;
  },
};
export default bpmnLazy;
