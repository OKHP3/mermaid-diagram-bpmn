/**
 * The process as numbered steps, beside the drawing in the workbench.
 *
 * @vitest-environment happy-dom
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/StatusRibbon", () => ({ StatusRibbon: () => null }));

import Playground from "@/pages/Playground";

const toggle = () => screen.getByTestId("button-read-as-steps");
const panel = () => screen.queryByTestId("section-steps");
const lines = () => Array.from(panel()!.querySelectorAll("li > p[id]"), line => line.textContent);
const choose = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const open = (search = "", example = "15-order-to-cash") => {
  window.history.replaceState(null, "", `/playground${search}`);
  const page = render(<Playground />);
  choose("select-example", example);
  return page;
};

beforeEach(() => {
  localStorage.clear();
  // happy-dom does not scroll.
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

describe("Read as steps", () => {
  it("opens beside the drawing, closes again, and is in the address for sharing", () => {
    const { unmount } = open();
    expect(panel()).toBeNull();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("region", { name: "Order to cash, step by step" })).toBe(panel());
    expect(window.location.search).toContain("steps=1");
    unmount();

    const again = render(<Playground />);
    expect(panel()).not.toBeNull();
    fireEvent.click(toggle());
    expect(panel()).toBeNull();
    expect(window.location.search).not.toContain("steps=");
    again.unmount();
  });

  it("follows what is folded, opened or shown as a page", () => {
    open("?steps=1");
    expect(lines()[2]).toBe("3. Check credit. 7 steps inside, not shown.");
    expect(lines()).toHaveLength(9);

    const credit = screen.getByTestId("div-diagram-preview").querySelector<SVGElement>('[aria-expanded][data-id="credit"]')!;
    fireEvent.click(credit);
    expect(lines().slice(2, 5)).toEqual([
      "3. Check credit.", "3.1. Compare with the credit limit.", "3.2. Decide: Within the limit? Yes: go to step 3.6. Otherwise (no): go to step 3.3.",
    ]);
    // What is inside a step is a list inside its item.
    expect(document.getElementById("step-of-c2")!.closest("ol")!.closest("li")!.querySelector("p[id]")!.id).toBe("step-of-credit");

    choose("select-page", "collect");
    expect(lines()[0]).toBe("1. Go on with whichever happens first: step 2 or step 5.");
    expect(screen.getByRole("heading", { name: "Collect the payment, step by step" })).toBeTruthy();
  });

  it("leads from a decision to each of its outcomes", () => {
    open("?steps=1", "02-gateway");
    const ways = Array.from(document.getElementById("step-of-g1")!.querySelectorAll("a"));
    expect(ways.map(way => way.textContent)).toEqual(["step 4", "step 6"]);
    for (const [i, outcome] of [[0, "4. Issue Purchase Order."], [1, "6. Notify Rejection."]] as const) {
      fireEvent.click(ways[i]);
      expect(document.activeElement?.textContent).toBe(outcome);
    }
    expect(window.location.hash).toBe("");
  });

  it("keeps the steps of the last version without errors", () => {
    open("?steps=1", "02-gateway");
    const before = lines();
    fireEvent.change(screen.getByTestId("textarea-bpmn-source"), { target: { value: "process-map\ntaks t1" } });
    expect(lines()).toEqual(before);
    fireEvent.change(screen.getByTestId("textarea-bpmn-source"), { target: { value: 'process-map\nstart s1\ntask t1 "Call back"\ns1 --> t1' } });
    expect(lines()).toEqual(["1. Call back. The process ends."]);
  });

  it("copies the steps as plain text, and says when it cannot", async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new DOMException("NotAllowedError"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true, writable: true });
    open("?steps=1", "02-gateway");
    await act(async () => { fireEvent.click(screen.getByTestId("button-copy-steps")); });
    expect(writeText.mock.calls[0][0]).toContain("\n3. Decide: Approved? Yes: go to step 4. Otherwise (no): go to step 6.\n");
    expect(panel()!.querySelector('[role="status"]')!.textContent).toBe("Steps copied as text.");
    await act(async () => { fireEvent.click(screen.getByTestId("button-copy-steps")); });
    expect(panel()!.querySelector('[role="status"]')!.textContent).toBe("The steps could not be copied.");
  });

  it("shows the page behind a step, and only names an address that has no page here", () => {
    open("?steps=1", "02-gateway");
    fireEvent.change(screen.getByTestId("textarea-bpmn-source"), { target: { value: [
      "process-map", 'task a "Call"', 'task b "Write"', "a --> b", 'click a href "https://example.com/a" "Why this step"', 'click b href "#act-002"',
    ].join("\n") } });
    expect(lines()).toEqual(["1. Call. Why this step (opens in a new tab)", "2. Write. The process ends. (More about this step: #act-002)"]);
    const [link, ...others] = Array.from(panel()!.querySelectorAll("a"));
    expect(others).toEqual([]);
    expect([link.getAttribute("href"), link.target, link.rel]).toEqual(["https://example.com/a", "_blank", "noopener noreferrer"]);

    const note = screen.getByTestId("text-link-note");
    expect(note.textContent).toBe("");
    fireEvent.click(screen.getByTestId("div-diagram-preview").querySelector('a[href="#act-002"]')!);
    expect(note.textContent).toBe("The link #act-002 opens where the diagram is published.");
    expect(window.location.hash).toBe("");
  });
});
