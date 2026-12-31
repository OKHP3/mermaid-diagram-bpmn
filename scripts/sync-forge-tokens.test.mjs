import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { END, START, extractForgeTokens, run } from "./sync-forge-tokens.mjs";

const palette = `  --background: 33 18% 94%;
  --foreground: 222 47% 11%;
  --border: 30 20% 88%;
  --card: 34 35% 95%;
  --card-foreground: 222 47% 11%;
  --popover: 34 35% 97%;
  --primary: 25 63% 47%;
  --primary-foreground: 222 47% 11%;
  --secondary: 33 28% 92%;
  --muted: 33 25% 91%;
  --muted-foreground: 220 9% 35%;
  --accent: 25 40% 92%;
  --accent-foreground: 25 63% 35%;
  --destructive: 0 72% 51%;
  --input: 30 20% 85%;
  --ring: 25 63% 47%;
`;
const darkRule = `.dark {\n${palette}}\n`;
const rules = `:root {
  --okh-forge-bg: #f0ebe5;
  --okh-forge-paper: #f6f2ee;
  --okh-forge-ink: #0f172a;
  --okh-forge-teal: #1c3a34;
  --okh-forge-rust: #c46a2c;
  --okh-forge-amber: #e6a03c;
  --okh-forge-code-bg: #0f1f1c;
  --okh-forge-code-fg: #d4c9b5;
  --forge-header-bg: #1c3a34;
  --forge-footer-bg: #0f1a17;
  --mermaid-line-color: #c46a2c;
  --radius: 0.75rem;
  --app-font-sans: "DM Sans";
  --app-font-display: "Alfa Slab One";
  --app-font-mono: "JetBrains Mono";
}
:root {
${palette}}
${darkRule}@theme inline {
  --color-background: hsl(var(--background));
  --color-primary: hsl(var(--primary));
  --font-sans: var(--app-font-sans);
  --radius-lg: var(--radius);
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
  "a lost token": [sheet(block.replace("--radius:", "--radios:")), /":root" has lost --radius/],
  "a lost dark palette": [
    sheet(block.replace(darkRule, ".dark {\n  --elevate-1: #fff;\n}\n")),
    /"\.dark" has lost --background/,
  ],
  "one lost dark token": [
    sheet(block.replace(darkRule, darkRule.replace(/ {2}--card: .*\n/, ""))),
    /"\.dark" has lost --card$/,
  ],
  "an empty value": [
    sheet(block.replace("--radius: 0.75rem;", "--radius: ;")),
    /"--radius:" is not/,
  ],
  "a dropped semicolon": [sheet(block.replace("0.75rem;", "0.75rem")), /is not one token/],
  "a property that is not a token": [
    sheet(block.replace(":root {", ":root {\n  display: none;")),
    /"display: none" is not/,
  ],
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

    const more = sheet(block.replace(darkRule, `${darkRule}.dark {\n  --extra: 1;\n}\n`));
    writeFileSync(source, more);
    assert.equal(run([...args, "--write"], quiet), 0);
    writeFileSync(source, sheet(block));
    assert.equal(run([...args, "--write"], quiet), 2, "a removed token needs a person");
    assert.match(readFileSync(target, "utf8"), /--extra/);
    assert.equal(run([...args, "--write", "--allow-removed"], quiet), 0);
    assert.equal(readFileSync(target, "utf8"), block);

    writeFileSync(source, "body {}\n");
    assert.equal(run([...args, "--write"], quiet), 2);
    assert.equal(readFileSync(target, "utf8"), block);
    assert.equal(run(args, quiet), 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
