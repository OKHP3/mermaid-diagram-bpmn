/**
 * The address of one example, which has its own link preview.
 *
 * @vitest-environment happy-dom
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Route, Router, Switch } from "wouter";
import ExampleLink from "@/pages/ExampleLink";

function open(address: string) {
  window.history.replaceState(null, "", address);
  render(
    <Router>
      <Switch>
        <Route path="/examples/:slug" component={ExampleLink} />
        <Route path="/playground">workbench</Route>
      </Switch>
    </Router>,
  );
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("/examples/<slug>", () => {
  it("goes on to the workbench, and keeps the page and the levels but no source", () => {
    const before = window.history.length;
    open("/examples/order-to-cash?page=credit&open=review+overdue&levels=1&src=abc");
    // Back leaves the site's redirect out.
    expect(window.history.length).toBe(before);
    expect(window.location.pathname).toBe("/playground");
    expect(Object.fromEntries(new URLSearchParams(window.location.search)))
      .toEqual({ page: "credit", open: "review overdue", levels: "1", example: "15-order-to-cash" });
    expect(screen.getByText("workbench")).toBeTruthy();
  });

  it("says that an unknown example does not exist, and stays there", () => {
    open("/examples/gone");
    expect(window.location.pathname).toBe("/examples/gone");
    expect(document.body.textContent).toMatch(/not found/i);
  });
});
