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
    for (const [name, form] of [["Report the problem", "diagram-problem.yml"], ["ask how to draw it", "process-question.yml"]]) {
      expect(screen.getByRole("link", { name }).getAttribute("href"))
        .toBe(`https://github.com/OKHP3/mermaid-diagram-bpmn/issues/new?template=${form}`);
      expect(existsSync(resolve(__dirname, "../../../.github/ISSUE_TEMPLATE", form)), form).toBe(true);
    }
    expect(screen.getByTestId("text-feedback").textContent).toContain("public, so change real names first");
  });

  it("stays out of guided intake and transcript sessions, where the process is not public", () => {
    render(<Playground processSession={{ source: SECRET, onChange: vi.fn() }} />);
    expect(screen.queryByTestId("text-feedback")).toBeNull();
  });
});
