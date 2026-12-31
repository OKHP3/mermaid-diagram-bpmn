/** The privacy page says which outside services a visit contacts. The page shell has to agree. */
import { describe, expect, it } from "vitest";
import shell from "../../index.html?raw";

describe("privacy claims", () => {
  it("contacts no outside service except Google Fonts", () => {
    const hosts = [...shell.matchAll(/https?:\/\/([^/"'\s]+)/g)].map(([, host]) => host);
    expect([...new Set(hosts)].sort()).toEqual(["fonts.googleapis.com", "fonts.gstatic.com"]);
  });
});
