/** The skills pages describe files that people download. The descriptions have to match the files. */
import { describe, expect, it } from "vitest";
import { PNS_LIFECYCLE, PNS_SECTIONS, VARIABLE_FILES } from "@/data/skills-registry";
import { PURCHASE_APPROVAL_STEPS } from "@/data/purchase-approval-steps";
import { VENDOR_ONBOARDING_STEPS } from "@/data/vendor-onboarding-steps";
import { EMPLOYEE_OFFBOARDING_STEPS } from "@/data/employee-offboarding-steps";
import pnsTemplate from "../../scripts/pns-template.mjs?raw";

const templates = import.meta.glob("../../../context/*.md", { eager: true, query: "?raw", import: "default" }) as Record<string, string>;
const templateOf = (filename: string) => templates[`../../../context/${filename}`];

/** Field names of the first table under each heading that says "Required Fields", or of the rows marked "yes". */
function requiredFields(markdown: string): string[] {
  const table = markdown.match(/### Required Fields\n([\s\S]*?)\n### /)?.[1];
  const rows = table ? table.matchAll(/^\| `(\w+)` \|/gm) : markdown.matchAll(/^\| `(\w+)` \| [^|]+ \| yes \|/gm);
  return [...rows].map(([, name]) => name);
}

describe("skills registry", () => {
  it("lists the sections of pns.yaml, in the order of the template", () => {
    const required = pnsTemplate.split("The 13 required sections")[1].split("Optional sections")[0];
    expect(PNS_SECTIONS.map(({ key }) => key)).toEqual([...required.matchAll(/^([a-z_]+):/gm)].map(([, key]) => key));
  });

  it("lists every context template", () => {
    expect(VARIABLE_FILES.map(({ filename }) => filename).sort()).toEqual(Object.keys(templates).map((path) => path.split("/").pop()).sort());
  });

  it.each(VARIABLE_FILES)("names the required fields and the skills of $filename", ({ filename, requiredFields: fields, usedBy }) => {
    const markdown = templateOf(filename);
    expect(fields).toEqual(requiredFields(markdown));
    expect(usedBy.join(", ")).toBe(markdown.match(/^applies_to: "(.*)"$/m)?.[1]);
  });

  it("uses only real lifecycle states in the walkthroughs", () => {
    const states = PNS_LIFECYCLE.map(({ status }) => status);
    for (const { pnsConsumed, pnsSet } of [...PURCHASE_APPROVAL_STEPS, ...VENDOR_ONBOARDING_STEPS, ...EMPLOYEE_OFFBOARDING_STEPS]) {
      for (const state of [pnsConsumed, pnsSet]) if (state) expect(states).toContain(state);
    }
  });
});
