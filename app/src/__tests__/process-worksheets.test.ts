import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PNS_TRANSITIONS } from "@/data/pns-transitions";
import sheets from "@/data/process-worksheets.json";
import { AGENT_TARGETS, type AgentTarget } from "@/lib/process-handoff";
import { buildHandoffFiles } from "@/lib/process-handoff-download";
import { purchaseBundle } from "@/lib/process-bundle";
import { blankChecks, supportedView } from "@/lib/worksheet-review";

const question = "Which messages did the team send?";
const checked = () => blankChecks().map(() => ({ result: "Yes", note: "E1" }));

describe("process worksheets", () => {
  it("holds for an incomplete check, a missing reference, a no or an unknown", () => {
    expect(checked()).toHaveLength(10);
    expect(supportedView(question, checked(), "messages")).toBe(true);
    expect(supportedView("   ", checked(), "messages")).toBe(false);
    expect(supportedView(question, checked().slice(1), "messages")).toBe(false);
    for (const result of ["", "No", "Unknown", "unrecognized"]) {
      const answers = checked();
      answers[3].result = result;
      expect(supportedView(question, answers, "messages")).toBe(false);
    }
    const answers = checked();
    answers[1].note = " ";
    expect(supportedView(question, answers, "messages")).toBe(false);
  });

  it("requires a reason for exclusions and never excludes evidence, scope, sharing or readability", () => {
    const answers = checked();
    answers[4] = { result: "N/A", note: "" };
    expect(supportedView(question, answers, "messages")).toBe(false);
    answers[4].note = "No decision in this exchange.";
    expect(supportedView(question, answers, "messages")).toBe(true);
    expect(supportedView(question, answers, "routing")).toBe(false);
    expect(supportedView(question, checked(), "unknown")).toBe(false);
    expect(supportedView(question, checked(), "")).toBe(false);
    for (const [intent, row] of [
      ["schedule", 1],
      ["messages", 3],
      ["roles", 2],
      ["states", 6],
    ] as const) {
      const excluded = checked();
      excluded[row].result = "N/A";
      expect(supportedView(question, excluded, intent)).toBe(false);
    }
    for (const i of [0, 7, 8, 9]) {
      const excluded = checked();
      excluded[i].result = "N/A";
      expect(supportedView(question, excluded, "messages")).toBe(false);
    }
  });

  it.each(Object.keys(AGENT_TARGETS) as AgentTarget[])(
    "ships the exact four referenced worksheets for %s",
    (target) => {
      expect(PNS_TRANSITIONS[sheets.interview.skill].before).toBe("scoped");
      expect(PNS_TRANSITIONS[sheets.picker.skill].before).toBe("modeled");
      const files = buildHandoffFiles(purchaseBundle(), target);
      const dir = AGENT_TARGETS[target].directory;
      expect(new Set(Object.values(sheets).map((s) => s.file)).size).toBe(4);
      for (const { skill, file } of Object.values(sheets)) {
        const path = skill + "/references/" + file;
        const raw = readFileSync(
          new URL("../../../skills/" + path, import.meta.url),
          "utf8",
        );
        expect(files[dir + "/" + path]).toBe(raw);
        expect(files[dir + "/" + skill + "/SKILL.md"]).toContain(
          "references/" + file,
        );
        expect(files["HANDOFF.md"]).toContain(dir + "/" + path);
        expect(raw).toContain("R17");
        expect(raw).toContain("Q1");
        expect(files["process-bundle.json"]).not.toContain("R17");
      }
      expect(files["HANDOFF.md"]).toContain(
        "keep existing diagram source intact",
      );
    },
  );
});
