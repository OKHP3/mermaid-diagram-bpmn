// @vitest-environment happy-dom
// The install commands must bring the whole skill folder. SKILL.md alone leaves
// instructions that call scripts and references which are not there.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { InstallTabs } from "@/components/skills/InstallTabs";
import { SKILLS, installCommand } from "@/data/skills-registry";

const FOLDERS = {
  "Claude Code": ".claude/skills",
  "OpenAI Codex": ".agents/skills",
  "GitHub Copilot": ".github/skills",
  "Gemini CLI": ".agents/skills",
  Cursor: ".cursor/skills",
};

describe("InstallTabs", () => {
  it("copies the whole folder to the one each agent reads", () => {
    const { container, getByText } = render(<InstallTabs skillId="okhp3-sipoc-generation" />);
    for (const [label, folder] of Object.entries(FOLDERS)) {
      fireEvent.click(getByText(label));
      const code = container.querySelector("pre")?.textContent ?? "";
      expect(code, label).toBe(installCommand("okhp3-sipoc-generation", folder));
      expect(code, label).not.toContain("SKILL.md");
    }
  });

  it("points a manual install at the folder, not at SKILL.md alone", () => {
    const { container, getByText } = render(<InstallTabs skillId="okhp3-sipoc-generation" />);
    fireEvent.click(getByText("Manual"));
    expect(container.querySelector("pre")?.textContent).toContain("/tree/main/skills/okhp3-sipoc-generation");
  });

  it("names a folder in this repository for every skill", () => {
    for (const { id } of SKILLS) {
      const [, path] = installCommand(id, ".claude/skills").match(/mermaid-diagram-bpmn-main\/(\S+)$/) ?? [];
      expect(existsSync(resolve(__dirname, "../../..", path, "scripts")), id).toBe(true);
    }
  });
});
