/**
 * playground-error-panel.test.tsx
 *
 * Tests for Playground error-panel hardening (Task #206).
 *
 * Scope:
 *   - Any invalid source surfaces a visible error panel — never a blank canvas
 *   - Error messages include line numbers when the parser's ParseError carries them
 *   - A screen reader hears the first error once the author stops typing
 *   - data-parse-error-line attribute is set when a line number is known
 *   - The error panel clears when valid source is entered
 *   - The error badge appears/disappears correctly
 *   - Every error is listed and leads to its place in the source
 *   - The last drawing without errors stays while the author is typing
 *   - Empty source shows the renderer's fallback, not a blank canvas
 *
 * @vitest-environment happy-dom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";

// ── BpmnRenderer: use the REAL renderer to exercise its own error path; but we
// need to mock the heavy parser dependencies it pulls in. Instead we mock only
// StatusRibbon (no effect on error testing).
// We let bpmn-renderer remain real so its own catch-path can be exercised.
// We mock BpmnRenderer to a lightweight stub that still surface parse errors
// via getParseError in Playground (Playground calls parse() independently).
vi.mock("@/lib/bpmn-renderer", () => ({
  BpmnRenderer: ({ source }: { source: string }) => {
    if (!source.trim()) {
      return (
        <div data-testid="renderer-fallback">
          No nodes parsed. Check your process-map syntax.
        </div>
      );
    }
    return <svg data-testid="mock-renderer" data-source={source} />;
  },
}));

vi.mock("@/components/StatusRibbon", () => ({ StatusRibbon: () => null }));

import Playground from "@/pages/Playground";

afterEach(() => vi.restoreAllMocks());

// ── Helpers ───────────────────────────────────────────────────────────────────

const VALID_SOURCE = `process-map
start s1 "Begin"
task t1 "Do work"
end e1 "Done"
s1 --> t1
t1 --> e1`;

/** A parse error that the process-map parser throws with a line number. */
const SOURCE_WITH_NESTED_POOL = `process-map
pool p1 "Outer" {
  pool p2 "Inner" {
  }
}`;

/** A ParseError after comments and blank lines; its physical error line is 7. */
const SOURCE_WITH_GAPS_BEFORE_ERROR = `process-map
%% Document the outer participant

pool p1 "Outer" {
  %% This nested pool is invalid

  pool p2 "Inner" {
  }
}`;

/** A source that is syntactically legal but has no nodes (>10 chars). */
const SOURCE_NO_NODES = `process-map
%% This is a long comment with no actual node definitions whatsoever`;

function setSource(value: string) {
  fireEvent.change(screen.getByTestId("textarea-bpmn-source"), {
    target: { value },
  });
}

// ── Error panel presence ──────────────────────────────────────────────────────

describe("Playground error panel — appearance on invalid input", () => {
  it("shows the parse-error badge when source is syntactically invalid", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId("text-parse-error")).not.toBeNull();
  });

  it("shows the error detail bar when source is syntactically invalid", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId("text-parse-error-detail")).not.toBeNull();
  });

  it("shows an error message for source with no nodes (>10 chars)", () => {
    render(<Playground />);
    setSource(SOURCE_NO_NODES);
    const detail = screen.getByTestId("text-parse-error-detail");
    expect(detail.textContent).toContain("No nodes found");
  });

  it("error detail bar is non-empty — never blank on error", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    const detail = screen.getByTestId("text-parse-error-detail");
    expect(detail.textContent!.trim().length).toBeGreaterThan(0);
  });
});

// ── Line number in error message ──────────────────────────────────────────────

describe("Playground error panel — line number surfacing", () => {
  it("error message contains a line reference for structured ParseErrors", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    const detail = screen.getByTestId("text-parse-error-detail");
    // ParseError message format: "Line N: <description>"
    expect(detail.textContent).toMatch(/[Ll]ine\s+\d+/);
  });

  it("data-parse-error-line attribute is set for ParseErrors with a line", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    const detail = screen.getByTestId("text-parse-error-detail");
    const attr = detail.getAttribute("data-parse-error-line");
    expect(attr).not.toBeNull();
    expect(Number(attr)).toBeGreaterThan(0);
  });

  it("data-parse-error-line is absent for non-positional errors", () => {
    render(<Playground />);
    setSource(SOURCE_NO_NODES);
    const detail = screen.getByTestId("text-parse-error-detail");
    // "No nodes found" is about the whole file, so it has no line.
    expect(detail.getAttribute("data-parse-error-line")).toBeNull();
  });

  it("highlights the parser-reported source line in the editor", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_GAPS_BEFORE_ERROR);

    const detail = screen.getByTestId("text-parse-error-detail");
    const highlight = screen.getByTestId("editor-error-line-highlight");
    const editor = screen.getByTestId("textarea-bpmn-source");

    expect(detail.getAttribute("data-parse-error-line")).toBe("7");
    expect(highlight.getAttribute("data-error-line")).toBe(
      detail.getAttribute("data-parse-error-line"),
    );
    expect(highlight.getAttribute("aria-hidden")).toBe("true");
    expect(editor.getAttribute("wrap")).toBe("off");
  });

  it("clears the editor highlight when the parse error resolves", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId("editor-error-line-highlight")).not.toBeNull();

    setSource(VALID_SOURCE);

    expect(screen.queryByTestId("editor-error-line-highlight")).toBeNull();
  });

  it("clears the editor highlight when a new example is loaded", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId("editor-error-line-highlight")).not.toBeNull();

    fireEvent.change(screen.getByTestId("select-example"), { target: { value: "01-linear" } });

    expect(screen.queryByTestId("editor-error-line-highlight")).toBeNull();
  });
});

// ── Accessibility ─────────────────────────────────────────────────────────────

describe("Playground error panel — what a screen reader is told", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const spoken = () => screen.getByTestId("problem-live-region").textContent;
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it("announces the first error after the author stops typing, not on each key press", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    wait(900);
    setSource(`${SOURCE_WITH_NESTED_POOL} `);
    wait(900);
    expect(spoken()).toBe("");
    wait(100);
    expect(spoken()).toMatch(/^\d+ errors?\. Line \d+: /);
  });

  it("says when the last error is gone, and nothing for a source that never had one", () => {
    render(<Playground />);
    wait(1000);
    expect(spoken()).toBe("");
    setSource(SOURCE_WITH_NESTED_POOL);
    wait(1000);
    setSource(VALID_SOURCE);
    wait(1000);
    expect(spoken()).toBe("No errors or warnings.");
  });

  it("leaves the visible error bar out of the announcements", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId("text-parse-error-detail").closest("[role=alert], [role=status], [aria-live]")).toBeNull();
  });
});

// ── Error panel clears on valid input ─────────────────────────────────────────

describe("Playground error panel — clears when source becomes valid", () => {
  it("parse-error badge disappears after valid source is entered", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId("text-parse-error")).not.toBeNull();
    setSource(VALID_SOURCE);
    expect(screen.queryByTestId("text-parse-error")).toBeNull();
  });

  it("error detail bar disappears after valid source is entered", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId("text-parse-error-detail")).not.toBeNull();
    setSource(VALID_SOURCE);
    expect(screen.queryByTestId("text-parse-error-detail")).toBeNull();
  });
});

// ── Every error, not only the first ───────────────────────────────────────────

describe("Playground error panel: several errors", () => {
  const TWO_ERRORS = `process-map
start s1 "Begin"
taks t1 "Do work"
end e1 "Done"
s1 -> e1`;

  it("lists all errors and counts them", () => {
    render(<Playground />);
    setSource(TWO_ERRORS);
    expect(screen.getByTestId("text-parse-error").textContent).toBe("2 errors");
    expect(screen.getByTestId("text-parse-error-detail").textContent).toContain("Did you mean task?");
    expect(screen.getByRole("list", { name: "More errors", hidden: true }).textContent).toContain('"->" is not a flow operator');
    const lines = [...document.querySelectorAll("[data-error-line]")].map(el => el.getAttribute("data-error-line"));
    expect(lines).toEqual(["3", "5"]);
  });

  it("selects the text that an error is about", () => {
    render(<Playground />);
    setSource(TWO_ERRORS);
    fireEvent.click(screen.getByRole("button", { name: "Go to line 5 for INVALID_FLOW", hidden: true }));
    const editor = screen.getByTestId<HTMLTextAreaElement>("textarea-bpmn-source");
    expect(document.activeElement).toBe(editor);
    expect(editor.value.slice(editor.selectionStart, editor.selectionEnd)).toBe("->");
  });

  it("treats a flow to an element that does not exist as an error, as the plugin does", () => {
    render(<Playground />);
    setSource(VALID_SOURCE.replace("t1 --> e1", "t1 --> e2"));
    expect(screen.getByTestId("text-parse-error-detail").textContent).toContain('"e2"');
    expect(screen.getByTestId("text-parse-error-detail").getAttribute("data-parse-error-line")).toBe("6");
    expect(screen.queryByTestId("div-lint-warnings")).toBeNull();
  });

  it("does not move the editor while the author is typing in it", () => {
    render(<Playground />);
    const editor = screen.getByTestId<HTMLTextAreaElement>("textarea-bpmn-source");
    const broken = `process-map\n${"%% note\n".repeat(80)}t1 --> t2`;
    editor.focus();
    setSource(broken);
    expect(screen.getByTestId("text-parse-error-detail").getAttribute("data-parse-error-line")).toBe("82");
    expect(editor.scrollTop).toBe(0);
    editor.blur();
    setSource(`${broken}\n`.replace("%% note\n", ""));
    expect(editor.scrollTop).toBeGreaterThan(0);
  });
});

// ── The last valid drawing ────────────────────────────────────────────────────

describe("Playground: the last version without errors", () => {
  it("stays on the canvas, with a label, until the source is valid again", () => {
    render(<Playground />);
    setSource(VALID_SOURCE);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId("mock-renderer").getAttribute("data-source")).toBe(VALID_SOURCE);
    expect(screen.getByTestId("badge-last-valid")).not.toBeNull();
    const next = VALID_SOURCE.replace("Do work", "Do more work");
    setSource(next);
    expect(screen.getByTestId("mock-renderer").getAttribute("data-source")).toBe(next);
    expect(screen.queryByTestId("badge-last-valid")).toBeNull();
  });

  it("offers no SVG of a diagram with errors", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    expect(screen.getByTestId<HTMLButtonElement>("button-export-svg").disabled).toBe(true);
  });

  it("does not show another diagram when one is opened with errors", () => {
    const onChange = vi.fn();
    render(<Playground processSession={{ source: SOURCE_WITH_NESTED_POOL, onChange }} />);
    expect(screen.queryByTestId("mock-renderer")).toBeNull();
    expect(screen.getByTestId("text-no-drawing")).not.toBeNull();
    expect(screen.queryByTestId("badge-last-valid")).toBeNull();
  });
});

// ── No blank canvas on any input ──────────────────────────────────────────────

describe("Playground — no blank canvas on any input", () => {
  it("invalid syntax: canvas shows error panel, not blank", () => {
    render(<Playground />);
    setSource(SOURCE_WITH_NESTED_POOL);
    // Error panel is visible
    expect(screen.getByTestId("text-parse-error-detail")).not.toBeNull();
    // Canvas is still present (not unmounted)
    expect(screen.getByTestId("div-diagram-preview")).not.toBeNull();
  });

  it("empty source: renderer fallback is shown, not blank", () => {
    render(<Playground />);
    setSource("");
    // BpmnRenderer stub shows its fallback message for empty source
    expect(screen.getByTestId("renderer-fallback")).not.toBeNull();
  });

  it("no-nodes source: parse-error detail is visible with guidance", () => {
    render(<Playground />);
    setSource(SOURCE_NO_NODES);
    const detail = screen.getByTestId("text-parse-error-detail");
    expect(detail.textContent!.length).toBeGreaterThan(0);
  });

  it("valid source: no error panel, diagram canvas is present", () => {
    render(<Playground />);
    setSource(VALID_SOURCE);
    expect(screen.queryByTestId("text-parse-error")).toBeNull();
    expect(screen.queryByTestId("text-parse-error-detail")).toBeNull();
    expect(screen.getByTestId("div-diagram-preview")).not.toBeNull();
  });
});
