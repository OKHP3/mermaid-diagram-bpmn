/** Words, or a mention of another step: `text` is "step 3.2", `id` the element it is about. */
export type StepPart = string | { text: string; id: string };

export interface Step {
  /** The element in the diagram. */
  id: string;
  /** Its place: "3.2" is the second step inside step 3. */
  number: string;
  /** The lane or pool it is in, where that is not the one of the line before. */
  role?: string;
  parts: StepPart[];
  /** The page behind this step. The address is `http`, `https`, `mailto` or relative. */
  link?: { href: string; tip?: string; target?: '_self' | '_blank' | '_parent' | '_top' };
  /** What is inside an open sub-process or call. */
  steps: Step[];
}

export interface WrittenSteps {
  title: string;
  description?: string;
  /** How to read the steps, where one of them leads to the next without saying so. */
  about?: string;
  steps: Step[];
  /** Notes, data and participants that belong to no step. */
  notes: string[];
}

export interface StepsOptions {
  /** How many levels of sub-process to open. 0 folds them all. A `view` in the text comes first. */
  depth?: number;
  /** The id of a sub-process or call to write as a page of its own. */
  focus?: string;
  /** `false` leaves out what the text says about folding, so `depth` alone decides. */
  views?: boolean;
}

/** Writes the text of a process-map diagram as numbered steps, in English. Throws a SyntaxError on a text with errors. */
export declare function bpmnSteps(source: string, options?: StepsOptions): WrittenSteps;

/** The steps as plain text, one line for each, with its link. */
export declare function stepsText(steps: WrittenSteps): string;
