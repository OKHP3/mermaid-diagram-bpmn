import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { END, START, extractForgeTokens, run } from "./sync-forge-tokens.mjs";

const rules = `:root {
  --okh-forge-bg: #f0ebe5;
  --okh-forge-rust: #c46a2c;
  --forge-header-bg: #1c3a34;
  --mermaid-line-color: #c46a2c;
  --background: 33 18% 94%;
  --primary: 25 63% 47%;
  --radius: 0.75rem;
  --app-font-sans: "DM Sans";
  --app-font-display: "Alfa Slab One";
  --app-font-mono: "JetBrains Mono";
}
.dark {
  --background: 224 30% 8%;
}
@theme inline {
  --color-background: hsl(var(--background));
}
`;
const block = `/* ${"padding ".repeat(1100)}*/\n${rules}`;
const sheet = (body) => `body { color: red; }\n${START}\n${body}${END}\n\n.hero { color: blue; }\n`;
const quiet = { log() {}, error() {} };

test("returns exactly the lines between the markers", () => {
  assert.equal(extractForgeTokens(sheet(block)), block);
});

test("gives the same result for Windows line endings", () => {
  assert.equal(extractForgeTokens(sheet(block).replace(/\n/g, "\r\n")), block);
});

const broken = {
  "no markers": ["body {}\n", /found 0 and 0/],
  "a second start marker": [sheet(`${START}\n${block}`), /found 2 and 1/],
  "markers in the wrong order": [`${END}\n${block}${START}\n`, /before the start/],
  "an empty block": [sheet(""), /only 1 bytes/],
  "a lost token": [sheet(block.replace("--radius:", "--radios:")), /lost --radius:/],
  "a site rule inside the block": [sheet(`${block}.hero { color: red; }\n`), /styles "\.hero"/],
  "a missing brace": [sheet(block.replace(/\}\n$/, "")), /unbalanced|loose/],
  "a comment cut in half": [sheet(`${block}/* open\n`), /comment/],
};
for (const [name, [source, message]] of Object.entries(broken)) {
  test(`rejects ${name}`, () => assert.throws(() => extractForgeTokens(source), message));
}

test("check reports, write updates, and a bad source never touches the copy", () => {
  const dir = mkdtempSync(join(tmpdir(), "forge-tokens-"));
  try {
    const source = join(dir, "theme.css");
    const target = join(dir, "forge-tokens.css");
    const args = ["--source", source, "--target", target];
    writeFileSync(source, sheet(block));

    assert.equal(run([...args, "--check"], quiet), 1);
    assert.equal(run([...args, "--write"], quiet), 0);
    assert.equal(readFileSync(target, "utf8"), block);
    assert.equal(run([...args, "--check"], quiet), 0);

    writeFileSync(source, "body {}\n");
    assert.equal(run([...args, "--write"], quiet), 2);
    assert.equal(readFileSync(target, "utf8"), block);
    assert.equal(run(args, quiet), 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
