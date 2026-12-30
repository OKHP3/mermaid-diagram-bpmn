/**
 * Levels of detail in the workbench: the whole process or one sub-process, and how much of it is open.
 *
 * @vitest-environment happy-dom
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/lib/bpmn-renderer", () => ({
  BpmnRenderer: ({ depth, focus }: { depth?: number; focus?: string }) => (
    <svg data-testid="mock-renderer" data-depth={String(depth)} data-focus={String(focus)} />
  ),
}));
vi.mock("@/components/StatusRibbon", () => ({ StatusRibbon: () => null }));

import Playground from "@/pages/Playground";

const drawn = () => {
  const { depth, focus } = screen.getByTestId("mock-renderer").dataset;
  return [focus, depth];
};
const choose = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const optionsOf = (id: string) => Array.from(screen.getByTestId(id).querySelectorAll("option"), option => option.textContent);

beforeEach(() => {
  window.history.replaceState(null, "", "/playground");
  localStorage.clear();
});

describe("Workbench levels of detail", () => {
  it("offers nothing to choose for a process without contents in its sub-processes", () => {
    render(<Playground />);
    expect(screen.queryByTestId("select-page")).toBeNull();
    expect(screen.queryByTestId("select-depth")).toBeNull();
  });

  it("opens the levels and pages of the order-to-cash example", () => {
    render(<Playground />);
    choose("select-example", "15-order-to-cash");
    expect(drawn()).toEqual(["undefined", "undefined"]);
    expect(optionsOf("select-page")).toEqual([
      "Whole process", "Take the order", "Check credit", "\u2003Review the account", "\u2003\u2003Add up what's overdue",
      "\u2003\u2003\u2003Get the total", "Ship the order", "Send the invoice", "Collect the payment",
    ]);
    expect(optionsOf("select-depth")).toEqual(["As written", "Nothing", "1 level", "2 levels", "3 levels", "Everything"]);

    choose("select-depth", "2");
    expect(drawn()).toEqual(["undefined", "2"]);
    choose("select-page", "credit");
    // Another page starts as it is written.
    expect(drawn()).toEqual(["credit", "undefined"]);
    choose("select-page", "total");
    expect(drawn()).toEqual(["total", "undefined"]);
    expect(screen.queryByTestId("select-depth")).toBeNull();

    choose("select-example", "02-gateway");
    expect(drawn()).toEqual(["undefined", "undefined"]);
  });

  it("goes back to the whole process when the sub-process is gone from the source", () => {
    render(<Playground />);
    choose("select-example", "15-order-to-cash");
    choose("select-page", "ship");
    choose("textarea-bpmn-source", "process-map\nsubprocess a \"A\" {\n  task b\n}");
    expect(drawn()).toEqual(["undefined", "undefined"]);
    expect(optionsOf("select-page")).toEqual(["Whole process", "A"]);
  });

  it("copies the drawing that is on the screen as text", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true, writable: true });
    render(<Playground />);
    choose("select-example", "15-order-to-cash");
    choose("select-page", "total");
    await act(async () => { fireEvent.click(screen.getByTestId("button-copy-drawing")); });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain("Sum the amounts");
    expect(writeText.mock.calls[0][0]).not.toContain("Take the order");
  });
});
