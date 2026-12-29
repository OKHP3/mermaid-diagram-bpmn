import { describe, expect, it } from "vitest";
import { updateWorksheetQuestion } from "@/lib/worksheet-review";

describe("worksheet questions", () => {
  it("retains one active question in place when a status changes", () => {
    const initial = ["Earlier?", "[Open] Q1 Who accepted it?", "Later?"];
    const next = updateWorksheetQuestion(initial, "[Disputed] Q1 Who accepted it?");
    expect(next).toEqual(["Earlier?", "[Disputed] Q1 Who accepted it?", "Later?"]);
    expect(initial[1]).toBe("[Open] Q1 Who accepted it?");
  });

  it("does not treat another ID with the same prefix as the same question", () => {
    const original = ["[Open] Q10 Who accepted it?"];
    expect(updateWorksheetQuestion(original, "[Open] Q1 Who sent it?")).toEqual([
      ...original,
      "[Open] Q1 Who sent it?",
    ]);
  });

  it("requires review for conflicting wording even when the ID spelling varies", () => {
    expect(updateWorksheetQuestion(["[Reopened] gap-2: Who sent it?"], "[Open] GAP-2 Who accepted it?")).toBeNull();
  });

  it("leaves preexisting duplicates for the user to reconcile", () => {
    const original = ["[Open] Q1 Who sent it?", "[Disputed] Q1 Who sent it?"];
    expect(updateWorksheetQuestion(original, "[Reopened] Q1 Who sent it?")).toBeNull();
  });

  it("keeps distinct unnumbered questions with the same first word", () => {
    expect(updateWorksheetQuestion(["Who sent it?"], "[Open] Who accepted it?")).toEqual([
      "Who sent it?",
      "[Open] Who accepted it?",
    ]);
  });

  it("matches an identical free-text question without adding another active entry", () => {
    const item = "[Open] Which record shows acceptance?";
    expect(updateWorksheetQuestion([item], item)).toEqual([item]);
  });
});
