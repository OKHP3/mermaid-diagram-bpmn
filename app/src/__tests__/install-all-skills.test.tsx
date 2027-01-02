// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { InstallAllSkills } from "@/components/skills/InstallAllSkills";
import { PLUGIN_INSTALL_COMMAND } from "@/data/skills-registry";

describe("InstallAllSkills", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("shows the command and copies exactly that", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const page = render(<InstallAllSkills />);
    expect(page.getByText(PLUGIN_INSTALL_COMMAND)).toBeTruthy();
    fireEvent.click(page.getByRole("button", { name: "Copy the command" }));
    expect(await page.findByText("Copied.")).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(PLUGIN_INSTALL_COMMAND);
  });

  it("says so when the browser refuses to copy", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    const page = render(<InstallAllSkills />);
    fireEvent.click(page.getByRole("button", { name: "Copy the command" }));
    expect(await page.findByText(/Copying did not work/)).toBeTruthy();
  });
});
