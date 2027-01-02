/**
 * One link for each reader: the address holds the page and the level of detail of the workbench.
 *
 * @vitest-environment happy-dom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/components/StatusRibbon", () => ({ StatusRibbon: () => null }));

import Playground from "@/pages/Playground";
import { BPMN_EXAMPLES } from "@/lib/bpmn-examples";
import { encodeSource } from "@/lib/url-share";

const canvas = () => screen.getByTestId("div-diagram-preview");
const states = () => Array.from(canvas().querySelectorAll("[aria-expanded]"))
  .map(control => `${control.getAttribute("data-id")} ${control.getAttribute("aria-expanded")}`);
const valueOf = (id: string) => screen.getByTestId<HTMLSelectElement>(id).value;
const choose = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const address = (name: string) => new URLSearchParams(window.location.search).get(name);

function open(search: string) {
  window.history.replaceState(null, "", `/playground?${search}`);
  render(<Playground />);
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  window.history.replaceState(null, "", "/");
});

describe("Workbench links to a level", () => {
  it("opens the page and the level of the link", () => {
    open("example=15-order-to-cash&page=credit&levels=1");
    expect(valueOf("select-page")).toBe("credit");
    expect(valueOf("select-depth")).toBe("1");
    expect(states()).toEqual(expect.arrayContaining(["review true", "overdue false"]));
    expect(address("page")).toBe("credit");
  });

  it("opens what the sender opened by hand", () => {
    open("example=15-order-to-cash&open=credit+review");
    expect(states()).toEqual(expect.arrayContaining(["take false", "credit true", "review true", "overdue false"]));
    expect(valueOf("select-depth")).toBe("own");
  });

  it("follows the reader in the address bar, and forgets the level with another example", () => {
    open("example=15-order-to-cash");
    choose("select-page", "credit");
    choose("select-depth", "0");
    expect([address("page"), address("levels")]).toEqual(["credit", "0"]);
    fireEvent.click(canvas().querySelector('[data-id="review"][aria-expanded]')!);
    expect(address("open")).toBe("review");
    choose("select-example", "01-linear");
    expect([address("example"), address("page"), address("levels"), address("open")]).toEqual(["01-linear", null, null, null]);
  });

  it("copies the level with Share, and leaves out a page that is gone", async () => {
    vi.stubEnv("BASE_URL", "/site/");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true, writable: true });
    open("example=15-order-to-cash&page=credit&levels=9");
    fireEvent.click(screen.getByTestId("button-share-url"));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const link = new URL(writeText.mock.calls[0][0]);
    const shared = link.searchParams;
    // Three levels stand inside the credit check, so nine are the same as three.
    expect([link.pathname, shared.get("page"), shared.get("levels")]).toEqual(["/site/examples/order-to-cash", "credit", "3"]);
    expect(shared.has("example")).toBe(false);

    cleanup();
    open("example=15-order-to-cash&page=gone");
    expect(valueOf("select-page")).toBe("");
    fireEvent.click(screen.getByTestId("button-share-url"));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(new URL(writeText.mock.calls[1][0]).searchParams.has("page")).toBe(false);
  });

  it("keeps the level of a link that carries its own source", async () => {
    const { source } = BPMN_EXAMPLES.find(({ id }) => id === "15-order-to-cash")!;
    open(`src=${await encodeSource(source)}&page=review`);
    await waitFor(() => expect(valueOf("select-page")).toBe("review"));
    expect(states()).toEqual(["overdue false"]);
  });
});
