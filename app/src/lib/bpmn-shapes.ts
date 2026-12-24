/**
 * bpmn-shapes.ts
 *
 * Sizes shared by the layout and the scene, for text at `BASE_FONT_SIZE`.
 * The layout scales them when the host asks for another font size.
 */

/** Font size, in pixels, that the sizes below are drawn for. */
export const BASE_FONT_SIZE = 13;

/** Radius of an event ring. */
export const EVENT_RADIUS = 18;

/** Inner ring of an intermediate event. */
export const EVENT_INNER_RADIUS = 14;

/** Half the width of a gateway diamond. */
export const GATEWAY_HALF = 25;

/** A task with a short label. Longer labels widen it, then make it taller. */
export const TASK_WIDTH = 132;
export const TASK_HEIGHT = 64;
export const TASK_WIDTHS = [TASK_WIDTH, 158, 186] as const;

/** Corner radius of activities. */
export const TASK_RX = 8;

/** Center of a task type marker, from the task's top left corner. */
export const TASK_MARKER_OFFSET = 15;

/** Side of a marker at the lower edge of an activity, such as the plus of a collapsed sub-process. */
export const EDGE_MARKER = 14;
/** Space between two of them, and between them and the border. */
export const EDGE_MARKER_GAP = 3;

export const DATA_WIDTH = 34;
export const DATA_HEIGHT = 44;
export const STORE_WIDTH = 46;
export const STORE_HEIGHT = 40;

/** Line height as a multiple of the font size. */
export const LINE_HEIGHT = 1.25;
