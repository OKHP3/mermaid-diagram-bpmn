/**
 * Opening and closing sub-processes in the drawing of the workbench.
 *
 * @vitest-environment happy-dom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/StatusRibbon", () => ({ StatusRibbon: () => null }));

import Playground from "@/pages/Playground";

const canvas = () => screen.getByTestId("div-diagram-preview");
const controls = () => Array.from(canvas().querySelectorAll<SVGElement>("[aria-expanded]"));
const states = () => controls().map(control => `${control.getAttribute("data-id")} ${control.getAttribute("aria-expanded")}`);
const control = (id: string) => controls().find(item => item.getAttribute("data-id") === id)!;
const choose = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const valueOf = (id: string) => screen.getByTestId<HTMLSelectElement>(id).value;
const FOLDED = ["take false", "credit false", "ship false", "bill false", "collect false"];

beforeEach(() => {
  window.history.replaceState(null, "", "/playground");
  localStorage.clear();
  render(<Playground />);
  choose("select-example", "15-order-to-cash");
});
afterEach(() => vi.restoreAllMocks());

describe("Workbench folding", () => {
  it("opens a sub-process and what is inside it, and leaves the source alone", () => {
    const source = screen.getByTestId<HTMLTextAreaElement>("textarea-bpmn-source").value;
    expect(states()).toEqual(FOLDED);
    fireEvent.click(control("credit"));
    expect(states()).toEqual(expect.arrayContaining(["credit true", "review false", "take false"]));
    fireEvent.keyDown(control("review"), { key: "Enter" });
    expect(states()).toEqual(expect.arrayContaining(["review true", "overdue false"]));
    fireEvent.click(control("credit"));
    expect(states()).toEqual(FOLDED);
    expect(screen.getByTestId<HTMLTextAreaElement>("textarea-bpmn-source").value).toBe(source);
  });

  it("shows in the list of levels that the reader chose, until a level or page is picked", () => {
    fireEvent.click(control("credit"));
    expect(valueOf("select-depth")).toBe("own");
    choose("select-depth", "");
    expect(states()).toEqual(FOLDED);
    choose("select-depth", "0");
    fireEvent.click(control("ship"));
    expect(states()).toContain("ship true");
    choose("select-page", "credit");
    expect(valueOf("select-depth")).toBe("");
    expect(states()).toEqual(["review false"]);
  });

  it("does not open a sub-process at the end of a drag", () => {
    fireEvent.mouseDown(canvas(), { button: 0, clientX: 0, clientY: 0 });
    fireEvent.mouseMove(canvas(), { clientX: 40, clientY: 0 });
    fireEvent.mouseUp(canvas());
    fireEvent.click(control("credit"), { detail: 1 });
    expect(states()).toEqual(FOLDED);
    fireEvent.mouseDown(canvas(), { button: 0, clientX: 0, clientY: 0 });
    fireEvent.mouseUp(canvas());
    fireEvent.click(control("credit"), { detail: 1 });
    expect(states()).toContain("credit true");
  });

  it("downloads the picture without its buttons", async () => {
    fireEvent.click(control("credit"));
    let blob: Blob | undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation(object => { blob = object as Blob; return "blob:folding"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    fireEvent.click(screen.getByTestId("button-export-svg"));
    const svg = await blob!.text();
    expect(svg).toContain("Within the limit?");
    expect(svg).not.toMatch(/aria-expanded|tabindex|role="button"|bpmn-fold-/);
  });
});
