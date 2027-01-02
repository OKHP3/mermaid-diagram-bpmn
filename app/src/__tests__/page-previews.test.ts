import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SKILLS } from "@/data/skills-registry";
import { BPMN_EXAMPLES } from "@/lib/bpmn-examples";
import { exampleSlug } from "@/lib/example-info";
import { exampleFingerprint, examplePicture, PAGES, pageFile, pageHtml, SITE_URL } from "../../scripts/page-previews.mjs";

const app = resolve(import.meta.dirname, "../..");
const indexHtml = readFileSync(resolve(app, "index.html"), "utf8");
const source = readFileSync(resolve(app, "src/App.tsx"), "utf8");

describe("page previews", () => {
  it("covers every fixed route in App.tsx, and no other", () => {
    const routes = [...source.matchAll(/<Route path="\/([^":]+)"/g)].map(([, route]) => route);
    const fixed = PAGES.map(({ route }) => route).filter((route) => !/^(skills|examples)\//.test(route));
    expect(fixed.sort()).toEqual(routes.sort());
  });

  it("covers the page of every skill, each with its own title and description", () => {
    const pages = PAGES.filter(({ route }) => route.startsWith("skills/"));
    expect(pages.map(({ route }) => route)).toEqual(SKILLS.map(({ id }) => `skills/${id}`));
    expect(new Set(pages.map(({ title }) => title)).size).toBe(SKILLS.length);
    expect(new Set(pages.map(({ description }) => description)).size).toBe(SKILLS.length);
    for (const { description } of pages) {
      expect(description).toMatch(/\.$/);
      expect(description.length).toBeLessThanOrEqual(200);
    }
  });

  it("covers every workbench example, with its own text and its own picture", () => {
    const pages = PAGES.filter(({ route }) => route.startsWith("examples/"));
    expect(pages.map(({ route }) => route)).toEqual(BPMN_EXAMPLES.map(({ id }) => `examples/${exampleSlug(id)}`));
    expect(new Set(pages.map(({ route }) => route)).size).toBe(BPMN_EXAMPLES.length);
    const html = pageHtml(indexHtml, pages.at(-1)!);
    expect(html).toContain(`<meta property="og:image" content="${SITE_URL}previews/chocolate-chip-cookies.png" />`);
    expect(html).toMatch(/og:image:alt" content="The diagram of this example\. Buy, bake/);
    expect(pageHtml(indexHtml, PAGES[0])).toContain(`<meta property="og:image" content="${SITE_URL}opengraph.jpg" />`);
  });

  // After a change to an example, run: node scripts/draw-example-previews.mjs <id>
  it.each(BPMN_EXAMPLES)("has an up-to-date picture of $id, 1200 by 630", (example) => {
    const drawn = JSON.parse(readFileSync(resolve(app, "scripts/example-previews.json"), "utf8"));
    expect(drawn[example.id]).toBe(exampleFingerprint(example));
    const png = readFileSync(resolve(app, "public", examplePicture(example.id)));
    expect([png.toString("latin1", 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(["PNG", 1200, 630]);
  });

  it("writes the page's own title, description and address", () => {
    const page = PAGES.find(({ route }) => route === "comparison")!;
    const html = pageHtml(indexHtml, page);
    expect(html).toContain(`<title>${page.title}</title>`);
    expect(html).toContain(`<meta property="og:title" content="${page.title}" />`);
    expect(html).toContain(`<meta name="description" content="${page.description}" />`);
    expect(html).toContain(`<meta property="og:url" content="${SITE_URL}comparison" />`);
  });

  it("escapes text that would break the tag", () => {
    expect(pageHtml(indexHtml, { route: "x", title: 'A "b" <c>', description: "d & e $1" }))
      .toContain('<meta property="og:title" content="A &quot;b&quot; &lt;c>" />');
  });

  it("fails when index.html loses a tag it fills in", () => {
    expect(() => pageHtml("<title>x</title>", PAGES[0])).toThrow(/Expected one match/);
  });

  it("puts a page inside its folder when the build has a folder of that name", () => {
    expect(pageFile("comparison")).toBe("comparison.html");
    expect(pageFile("skills")).toBe("skills/index.html");
    expect(pageFile("skills/okhp3-sipoc-generation")).toBe("skills/okhp3-sipoc-generation/index.html");
    expect(pageFile("walkthrough")).toBe("walkthrough/index.html");
    expect(pageFile("walkthrough/vendor-onboarding")).toBe("walkthrough/vendor-onboarding.html");
  });
});
