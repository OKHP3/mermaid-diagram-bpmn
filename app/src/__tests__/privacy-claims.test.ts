/** The privacy page says which outside services a visit contacts. The page shell has to agree. */
import { describe, expect, it } from "vitest";
import shell from "../../index.html?raw";
import browserExample from "../../public/browser-cdn-example.html?raw";
import privacyPage from "../pages/Privacy.tsx?raw";

describe("privacy claims", () => {
  it("contacts no outside service except Google Fonts", () => {
    const hosts = [...shell.matchAll(/https?:\/\/([^/"'\s]+)/g)].map(([, host]) => host);
    // The site's own address is not an outside service. Link previews have to name it in full.
    const outside = hosts.filter((host) => host !== "okhp3.github.io");
    expect([...new Set(outside)].sort()).toEqual(["fonts.googleapis.com", "fonts.gstatic.com"]);
  });
  it("names every outside service that a page loads an image or script from", () => {
    const sources = import.meta.glob("../**/*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const pages = Object.entries(sources).filter(([path]) => !path.includes("__tests__") && !path.includes(".test."));
    const loaded = pages.flatMap(([, source]) => [...source.matchAll(/<(?:img|iframe|script|link)\b[^>`]*?\s(?:src|href)="https:\/\/([^/"]+)/g)].map(([, host]) => host));
    const example = [...browserExample.matchAll(/_URL = "https:\/\/([^/"]+)/g)].map(([, host]) => host);
    // The install page prints jsDelivr script tags as sample text, so it is named here only through the example page.
    expect([...new Set([...loaded, ...example])].sort()).toEqual(["cdn.jsdelivr.net", "github.com", "img.shields.io"]);
    for (const name of ["GitHub Pages", "Google Fonts", "shields.io", "jsDelivr"]) expect(privacyPage).toContain(name);
  });
});
