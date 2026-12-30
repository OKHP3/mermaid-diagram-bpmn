import { describe, expect, it } from "vitest";
import { diagramBaseName, fileNameSlug } from "@/lib/download-name";

const diagram = (line: string) => `process-map\n${line}\nstart s1\nend e1\ns1 --> e1`;

describe("download names", () => {
  it.each([
    ["Purchase approval", "purchase-approval"],
    ["Prüfung der Anträge", "prüfung-der-anträge"],
    ["खरीद अनुमोदन", "खरीद-अनुमोदन"],
    ["  Order #42: pick & pack!  ", "order-42-pick-pack"],
    ["../..", "diagram"],
    ["", "diagram"],
  ])("turns %j into %j", (title, name) => {
    expect(fileNameSlug(title)).toBe(name);
  });

  it("composes accents so that one title gives one name", () => {
    expect(fileNameSlug("Pru\u0308fung")).toBe(fileNameSlug("Pr\u00fcfung"));
  });

  it("limits long names without splitting a character", () => {
    expect([...fileNameSlug("𠮷".repeat(200))]).toHaveLength(60);
  });

  it("reads the title, then the accessible title", () => {
    expect(diagramBaseName(diagram("title Antrag prüfen"))).toBe("antrag-prüfen");
    expect(diagramBaseName(diagram("accTitle: Claim intake"))).toBe("claim-intake");
    expect(diagramBaseName(`---\ntitle: Onboarding\n---\n${diagram("")}`)).toBe("onboarding");
    expect(diagramBaseName(diagram(""))).toBe("diagram");
  });

  it("uses the name of an unchanged example", () => {
    expect(diagramBaseName(diagram("title Other"), "Linear Process")).toBe("linear-process");
  });
});
