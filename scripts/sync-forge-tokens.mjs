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
 * Exit 2: the source block is missing, damaged or suspiciously small, or the
 *         arguments are wrong. Nothing is written.
 *
 * This file is the same in every companion app. Change all copies together.
 */
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const START = "/* @forge-tokens:start */";
export const END = "/* @forge-tokens:end */";
export const MIN_BYTES = 8000;

const REQUIRED = [
  "--okh-forge-bg:",
  "--okh-forge-rust:",
  "--forge-header-bg:",
  "--mermaid-line-color:",
  "--background:",
  "--primary:",
  "--radius:",
  "--app-font-sans:",
  "--app-font-display:",
  "--app-font-mono:",
  "@theme inline {",
  ".dark {",
];
const ALLOWED_RULES = new Set([":root", ".dark", "@theme inline"]);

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
  const missing = REQUIRED.filter((text) => !css.includes(text));
  if (missing.length) throw new Error(`the block has lost ${missing.join(" ")}`);

  const rest = css.replace(/([^{}]+)\{[^{}]*\}/g, (_, selector) => {
    const name = selector.trim().replace(/\s+/g, " ");
    if (!ALLOWED_RULES.has(name)) throw new Error(`the block styles "${name}", not only tokens`);
    return "";
  });
  if (rest.trim()) throw new Error("the block has unbalanced braces or loose text");
  return block;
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
