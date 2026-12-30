/**
 * Playground source-analysis memoization.
 *
 * @vitest-environment happy-dom
 */

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import * as analysis from "@/lib/bpmn-analyze";

vi.mock("@/lib/bpmn-analyze", { spy: true });
vi.mock("@/lib/bpmn-renderer", () => ({
  BpmnRenderer: () => <svg data-testid="mock-renderer" />,
}));
vi.mock("@/components/StatusRibbon", () => ({ StatusRibbon: () => null }));

import Playground from "@/pages/Playground";

describe("Playground source analysis", () => {
  it("reads an edited source once, with the function that the plugin uses", () => {
    render(<Playground />);
    vi.mocked(analysis.analyze).mockClear();

    const updatedSource = `process-map
start s2 "Updated"
end e2 "Done"
s2 --> e2`;
    fireEvent.change(screen.getByTestId("textarea-bpmn-source"), {
      target: { value: updatedSource },
    });

    expect(vi.mocked(analysis.analyze).mock.calls).toEqual([[updatedSource, 0]]);
  });
});
