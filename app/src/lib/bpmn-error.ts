/**
 * bpmn-error.ts
 *
 * Typed error class for the process-map parser.
 *
 * ParseError extends the native Error class with structured fields so callers
 * can programmatically inspect parse failures rather than parsing the message
 * string. This satisfies TD-010: "Define ParseError type with line, column,
 * message, code fields."
 */

// ---------------------------------------------------------------------------
// Error codes
// ---------------------------------------------------------------------------

/** Structured codes for everything the process-map parser reports. */
export type ParseErrorCode =
  | 'MISSING_HEADER'            // the first statement is not process-map
  | 'UNKNOWN_STATEMENT'         // a line that is neither an element nor a flow
  | 'UNEXPECTED_TEXT'           // extra text after a complete statement
  | 'UNKNOWN_SUBTYPE'           // a task type, data role or trigger that does not exist
  | 'TRIGGER_NOT_ALLOWED'       // a trigger that BPMN does not draw at this position
  | 'UNTERMINATED_LABEL'        // a label with no closing quote
  | 'INVALID_FLOW'              // a flow with a missing or malformed end
  | 'DUPLICATE_ID'              // an id that is already taken
  | 'BOUNDARY_WITHOUT_HOST'     // a boundary event attached to nothing
  | 'UNCLOSED_BLOCK'            // { without a matching }
  | 'MIXED_INDENT'              // tabs and spaces that leave the nesting open
  | 'UNEXPECTED_CLOSE_BRACE'    // } without a matching open block
  | 'NESTED_POOL'               // pool declared inside another block
  | 'LANE_OUTSIDE_POOL'         // lane block declared outside a pool or sub-process block
  | 'NESTED_LANE'               // lane declared inside another lane
  | 'NESTED_GROUP'              // group declared directly inside another group
  | 'NESTED_TOO_DEEP'           // more levels of blocks than a drawing can show
  | 'MESSAGE_FLOW_INSIDE_BLOCK' // ~~> flow inside a pool or lane block
  | 'INVALID_VIEW'              // `id@{ ... }` that is malformed or names nothing that was declared
  | 'INVALID_LINK'              // a `click` line that is malformed or names no step
  | 'LINK_REFUSED'              // warning: an address that is not safe to follow, left out
  | 'NOTHING_TO_FOLD'           // warning: a view for an element without contents
  | 'DIRECTION_IGNORED'         // warning: only left-to-right is drawn
  | 'OLD_KEYWORD'               // warning: bpmn-beta, the first word until 0.3.0
  | 'UNCLOSED_DIRECTIVE'        // warning: `%%{` with no `}%%`, read as a comment
  | 'REPEATED_LINE'             // warning: a second header, title or description
  | 'EMPTY_GROUP'               // warning: a group with nothing to draw a frame around
  | 'LANE_IN_GROUP'             // warning: a lane written in a group, and drawn outside it
  | 'TRIGGER_READ_AS_ID'        // warning: `start message "..."` names the event "message"
  | 'KEYWORD_AS_ID';            // warning: `start start "..."` names the event "start"

// ---------------------------------------------------------------------------
// ParseError class
// ---------------------------------------------------------------------------

/**
 * A structured parse error emitted by the process-map parser.
 *
 * Extends the native Error so it can be caught with a plain `catch` block
 * and used wherever an Error is expected, but also carries typed fields for
 * tooling that wants to display structured diagnostics (editor gutter markers,
 * inline error bars, LSP diagnostics, etc.).
 *
 * @example
 * ```typescript
 * import { parse } from './bpmn-parser';
 * import { ParseError } from './bpmn-error';
 *
 * try {
 *   const db = parse(source);
 * } catch (e) {
 *   if (e instanceof ParseError) {
 *     console.error(`Line ${e.line}: [${e.code}] ${e.message}`);
 *   }
 * }
 * ```
 */
export class ParseError extends Error {
  /** 1-based line number where the error was detected. */
  readonly line: number;

  /** 1-based column of the first character the error is about. */
  readonly column: number;

  /** Structured error code for programmatic handling. */
  readonly code: ParseErrorCode;

  constructor(message: string, line: number, code: ParseErrorCode, column = 1) {
    super(message);
    this.name = 'ParseError';
    this.line = line;
    this.column = column;
    this.code = code;
    // Maintain correct prototype chain in environments that patch Error.
    Object.setPrototypeOf(this, ParseError.prototype);
  }
}
