/**
 * The way from a diagram to the public issue forms.
 *
 * @vitest-environment happy-dom
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/StatusRibbon", () => ({ StatusRibbon: () => null }));

import Playground from "@/pages/Playground";

const SECRET = 'process-map\nstart s1 "Secret customer"';

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/playground?view=split");
});

describe("Feedback from the workbench", () => {
  it("opens forms that exist, and never puts the diagram in the link", () => {
    render(<Playground />);
    fireEvent.change(screen.getByTestId("textarea-bpmn-source"), { target: { value: SECRET } });
    const links = Array.from(screen.getByTestId("text-feedback").querySelectorAll("a"));
    expect(links).toHaveLength(2);
    for (const link of links) {
      const url = new URL(link.href);
      expect(url.origin + url.pathname).toBe("https://github.com/OKHP3/mermaid-diagram-bpmn/issues/new");
      expect([...url.searchParams.keys()]).toEqual(["template"]);
      const form = resolve(__dirname, "../../../.github/ISSUE_TEMPLATE", url.searchParams.get("template")!);
      expect(existsSync(form), form).toBe(true);
    }
  });

  it("stays out of a transcript session, where the process is not public", () => {
    render(<Playground processSession={{ source: SECRET, onChange: vi.fn() }} />);
    expect(screen.queryByTestId("text-feedback")).toBeNull();
  });
});
