/** Words, or a mention of another step: `text` is "step 3.2", `id` the item it is about. */
export type StepPart = string | { text: string; id: string };

export interface Step {
  /** The item in the diagram. Items of a nested diagram start with the id of the block and a slash. */
  id: string;
  /** Its place: "3.2" is the second step inside step 3. */
  number: string;
  /** The lane or group it is in, where that is not the one of the line before. */
  role?: string;
  parts: StepPart[];
  /** The page behind this step, as the author wrote it. Whoever shows it decides what to allow. */
  link?: { href: string; title?: string };
  /** What is inside a group, a composite state or a fragment. */
  steps: Step[];
}

/**
 * A diagram in words. The shape is the one that `@okhp3/mermaid-diagram-bpmn/steps` gives, with
 * `about` added, so one reader shows both.
 */
export interface WrittenSteps {
  title: string;
  /** The author's own description (`accDescr`). */
  description?: string;
  /** What to know before the first step: which type it is, how to read the list, and who takes part. */
  about?: string[];
  steps: Step[];
  /** Notes that belong to no step. */
  notes: string[];
}

export interface StepsOptions {
  /** How many levels of groups to open. The rest say how many steps they hold. All of them by default. */
  depth?: number;
  /** The diagram stands inside another one, which goes on where this one ends. `readAsSteps` sets it. */
  nested?: boolean;
}

/** What a diagram embedded in another one turned into: its own steps, or only the name of its type. */
export type Inside = WrittenSteps | { type: string };

/**
 * Writes one type of diagram. `model` is what Mermaid's own parser made of the text
 * (`(await mermaid.prepare(text)).parse.model`), so a writer never reads diagram text itself.
 */
export type StepsWriter = (model: never, options: StepsOptions, inside: ReadonlyMap<string, Inside>) => WrittenSteps;
