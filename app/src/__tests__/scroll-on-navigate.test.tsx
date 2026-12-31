/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { Link, Route, Router, Switch } from "wouter";
import { useScrollOnNavigate } from "@/hooks/useScrollOnNavigate";
import NotFound from "@/pages/not-found";

function Site({ late = false }: { late?: boolean }) {
  useScrollOnNavigate();
  return (
    <Router>
      <Link href="/next">next</Link>
      <Link href="/next#part">part</Link>
      <Switch><Route path="/next">{late ? null : <h2 id="part">Part</h2>}</Route></Switch>
    </Router>
  );
}

const follow = (view: ReturnType<typeof render>, name: string) => act(async () => { view.getByText(name).click(); });

describe("following a link", () => {
  const toTop = vi.fn();
  const toPlace = vi.fn();
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    vi.spyOn(window, "scrollTo").mockImplementation(toTop);
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) { toPlace(this.id); });
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); toTop.mockReset(); toPlace.mockReset(); });

  it("opens a new page at its top, and leaves the first page alone", async () => {
    const view = render(<Site />);
    expect(toTop).not.toHaveBeenCalled();
    await follow(view, "next");
    expect(toTop).toHaveBeenCalledWith(0, 0);
  });

  it("shows the place that the link names", async () => {
    await follow(render(<Site />), "part");
    expect(toPlace).toHaveBeenCalledWith("part");
  });

  it("waits for a page that is still loading", async () => {
    const view = render(<Site late />);
    await follow(view, "part");
    expect(toPlace).not.toHaveBeenCalled();
    await act(async () => { view.rerender(<Site />); });
    await vi.waitFor(() => expect(toPlace).toHaveBeenCalledWith("part"));
  });

  it("leaves Back to the browser", async () => {
    const view = render(<Site />);
    await follow(view, "next");
    toTop.mockClear();
    await act(async () => {
      window.history.replaceState(null, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(toTop).not.toHaveBeenCalled();
  });
});

it("the not-found page leads home under the path the site is published at", () => {
  window.history.replaceState(null, "", "/site/nowhere");
  const { getByText } = render(<Router base="/site"><NotFound /></Router>);
  expect(getByText("homepage").getAttribute("href")).toBe("/site/");
});
