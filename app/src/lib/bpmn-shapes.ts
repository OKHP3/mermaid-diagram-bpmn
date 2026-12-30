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

/**
 * A square of 14 units on a corner of an open or folded box, and what a pointer has to hit. It
 * reaches 11 units into the frame, less than the 12 that the name and the contents keep free.
 */
function cornerBox(x: number, y: number, k: number) {
  const square = (half: number) => ({ x: x - half * k, y: y - half * k, width: 2 * half * k, height: 2 * half * k });
  return { target: square(12), box: square(7) };
}

/** Classes that mark a sub-process or call with contents, by how it is drawn. */
export const FOLD_CLASS = { collapsed: 'bpmn-folded', expanded: 'bpmn-unfolded' } as const;

/** The name of a control. It says "expanded" on its own, so the name of the element does not have to. */
export const foldName = (name: string) => name.replace(/^Expanded (.)/, (_, first: string) => first.toUpperCase());

/** The minus that closes an open sub-process, on its upper right corner. */
export function foldControl(right: number, top: number, k: number) {
  const x = right - 4 * k;
  const y = top + 4 * k;
  return { ...cornerBox(x, y, k), minus: `M${x - 3.5 * k},${y}L${x + 3.5 * k},${y}` };
}

/** The link of a sub-process that opens and closes, on its upper left corner. `arrow` is drawn around (x, y). */
export function linkControl(left: number, top: number, k: number) {
  const x = left + 4 * k;
  const y = top + 4 * k;
  return { ...cornerBox(x, y, k), x, y, arrow: [[-3, 3, 3, -3], [-1.5, -3, 3, -3, 3, 1.5]] };
}
