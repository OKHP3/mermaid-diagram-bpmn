import { describe, expect, it } from "vitest";
import { blankBundle, intakeQuestions, newId } from "@/lib/process-bundle";
import { handoffFiles } from "@/lib/process-handoff";

describe("questions about unfinished steps", () => {
  const bundle = blankBundle();
  bundle.pir.steps = ["Check the invoice", "", "File it", "File it"].map((description) => ({
    id: newId("step"),
    description,
    actor_role_id: "",
  }));

  it("names each step by its words, or by its position", () => {
    expect(intakeQuestions(bundle)).toEqual(expect.arrayContaining([
      'Confirm the action and owner for "Check the invoice".',
      "Confirm the action and owner for step 2.",
      'Confirm the action and owner for "File it" (step 3).',
      'Confirm the action and owner for "File it" (step 4).',
    ]));
  });

  it("shows no generated step id in the documents people read", () => {
    const files = handoffFiles(bundle, "claude");
    for (const name of ["HANDOFF.md", "scope-statement.md"]) {
      for (const { id } of bundle.pir.steps) expect(files[name]).not.toContain(id);
    }
  });
});
