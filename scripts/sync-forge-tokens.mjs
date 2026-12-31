#!/usr/bin/env node
/**
 * sync-forge-tokens.mjs
 *
 * Copies the shared design tokens out of the OverKill Hill site stylesheet
 * (assets/css/theme.css in OKHP3/OverKill-Hill) into this app.
 *
 * The site stylesheet holds one block between two marker lines:
 *
 *   @forge-tokens:start  ...  @forge-tokens:end   (each inside a CSS comment)
 *
 * Only that block belongs in an app. The rest of theme.css styles the sites
 * and would fight with the app's own styles.
 *
 * Usage:
 *   node scripts/sync-forge-tokens.mjs --source <theme.css> --target <forge-tokens.css> --check
 *   node scripts/sync-forge-tokens.mjs --source <theme.css> --target <forge-tokens.css> --write
 *
 * Exit 0: the copy matches the source, or --write updated it.
 * Exit 1: --check found a difference.
 * Exit 2: the source block is missing, damaged or suspiciously small, it has
 *         lost a token that the copy still has, or the arguments are wrong.
 *         Nothing is written. Add --allow-removed when a token was removed
 *         on purpose and nothing in this app uses it.
 *
 * This file is the same in every companion app. Change all copies together.
 */
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const START = "/* @forge-tokens:start */";
export const END = "/* @forge-tokens:end */";
export const MIN_BYTES = 8000;

const PALETTE = [
  "--background",
  "--foreground",
  "--border",
  "--card",
  "--card-foreground",
  "--popover",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--muted",
  "--muted-foreground",
  "--accent",
  "--accent-foreground",
  "--destructive",
  "--input",
  "--ring",
];
/** The only rules the block may hold, and the tokens each must set. */
const REQUIRED = {
  ":root": [
    ...PALETTE,
    "--okh-forge-bg",
    "--okh-forge-paper",
    "--okh-forge-ink",
    "--okh-forge-teal",
    "--okh-forge-rust",
    "--okh-forge-amber",
    "--okh-forge-code-bg",
    "--okh-forge-code-fg",
    "--forge-header-bg",
    "--forge-footer-bg",
    "--mermaid-line-color",
    "--radius",
    "--app-font-sans",
    "--app-font-display",
    "--app-font-mono",
  ],
  ".dark": PALETTE,
  "@theme inline": ["--color-background", "--color-primary", "--font-sans", "--radius-lg"],
};

/** Return the token block, or throw an Error that says what is wrong with it. */
export function extractForgeTokens(source) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const find = (marker) => lines.flatMap((line, i) => (line.trim() === marker ? [i] : []));
  const starts = find(START);
  const ends = find(END);
  if (starts.length !== 1 || ends.length !== 1) {
    throw new Error(
      `expected one start and one end marker, found ${starts.length} and ${ends.length}`
    );
  }
  if (ends[0] <= starts[0]) throw new Error("the end marker comes before the start marker");

  const block = lines.slice(starts[0] + 1, ends[0]).join("\n") + "\n";
  const size = Buffer.byteLength(block);
  if (size < MIN_BYTES) {
    throw new Error(`the block is only ${size} bytes, expected at least ${MIN_BYTES}`);
  }

  const css = block.replace(/\/\*[\s\S]*?\*\//g, "");
  if (css.includes("/*") || css.includes("*/")) throw new Error("the block cuts a comment in half");
  const found = Object.fromEntries(Object.keys(REQUIRED).map((name) => [name, new Set()]));
  const rest = css.replace(/([^{}]+)\{([^{}]*)\}/g, (_, selector, body) => {
    const name = selector.trim().replace(/\s+/g, " ");
    if (!Object.hasOwn(REQUIRED, name)) {
      throw new Error(`the block styles "${name}", not only tokens`);
    }
    for (const line of body.split(";").map((text) => text.trim())) {
      if (!line) continue;
      const token = /^(--[\w-]+)\s*:\s*([^:]+)$/.exec(line);
      if (!token) throw new Error(`"${line.replace(/\s+/g, " ")}" is not one token with a value`);
      found[name].add(token[1]);
    }
    return "";
  });
  if (rest.trim()) throw new Error("the block has unbalanced braces or loose text");
  for (const [name, tokens] of Object.entries(REQUIRED)) {
    const missing = tokens.filter((token) => !found[name].has(token));
    if (missing.length) throw new Error(`"${name}" has lost ${missing.join(" ")}`);
  }
  return block;
}

/** List every token as "selector --name". */
function tokenNames(css) {
  const names = new Set();
  for (const [, selector, body] of css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const [, token] of body.matchAll(/(?:^|;)\s*(--[\w-]+)\s*:/g)) {
      names.add(`${selector.trim().replace(/\s+/g, " ")} ${token}`);
    }
  }
  return names;
}

export function run(args, log = console) {
  const value = (name) => {
    const i = args.indexOf(name);
    return i === -1 ? undefined : args[i + 1];
  };
  const source = value("--source");
  const target = value("--target");
  const write = args.includes("--write");
  if (!source || !target || write === args.includes("--check")) {
    log.error("Use --source <theme.css> --target <forge-tokens.css> and one of --check, --write.");
    return 2;
  }

  let block;
  try {
    block = extractForgeTokens(readFileSync(source, "utf8"));
  } catch (error) {
    log.error(`Cannot sync from ${source}: ${error.message}. Nothing was written.`);
    return 2;
  }

  const current = existsSync(target) ? readFileSync(target, "utf8").replace(/\r\n/g, "\n") : null;
  if (current !== null && !args.includes("--allow-removed")) {
    const names = tokenNames(block);
    const removed = [...tokenNames(current)].filter((name) => !names.has(name));
    if (removed.length) {
      log.error(`The source has lost ${removed.join(", ")}. Nothing was written.`);
      log.error("If that is on purpose, run this by hand with --allow-removed.");
      return 2;
    }
  }
  if (current === block) {
    log.log(`${target} matches the source.`);
    return 0;
  }
  if (!write) {
    log.error(`${target} ${current === null ? "does not exist" : "differs from the source"}.`);
    return 1;
  }
  writeFileSync(target, block);
  log.log(`Updated ${target}.`);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
