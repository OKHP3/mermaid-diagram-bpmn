#!/usr/bin/env node
/**
 * Count public agent skills, and how many draw or name a process.
 *
 * docs/public-skill-count.json holds the repositories, each pinned to a commit, the rules and
 * the totals. Counting the same list again must give the same totals.
 *
 * Usage (from the repository root, needs Git and network access):
 *   node scripts/count-public-skills.mjs            count the pinned list and compare the totals
 *   node scripts/count-public-skills.mjs --write    count the pinned list and store the totals
 *   node scripts/count-public-skills.mjs --select   choose a new list first (needs `gh`), then store
 *
 * Exit codes: 0 same totals, 1 other totals, 2 a repository could not be read.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = fileURLToPath(new URL("../docs/public-skill-count.json", import.meta.url));
export const SELECTION = {
  rule: "The 50 public repositories with the most stars and the GitHub topic agent-skills, without archived ones and without the owner's own",
  query: "topic:agent-skills archived:false -user:OKHP3",
  size: 50,
};

export const isSkillFile = (path) => basename(path).toLowerCase() === "skill.md";

/** What one skill file contains. Three numbered lines or headings count as steps. */
export function describe(text) {
  const steps = text.match(/^(?: {0,3}\d+[.)]\s|#{1,6}\s+(?:(?:step|phase)\s+)?\d+\b)/gim) ?? [];
  const mermaid = /^\s*(?:`{3,}|~{3,})\s*mermaid\b/im.test(text);
  const bpmn = /\bbpmn\b/i.test(text);
  return { steps: steps.length >= 3, mermaid, bpmn, both: mermaid && bpmn };
}

/** Totals over files, with exact copies counted once. Line endings do not make a copy different. */
export function tally(texts) {
  const distinct = new Map(texts.map((text) => {
    const same = text.replaceAll("\r\n", "\n");
    return [createHash("sha256").update(same).digest("hex"), same];
  }));
  const totals = { files: texts.length, distinct: distinct.size, steps: 0, mermaid: 0, bpmn: 0, both: 0 };
  for (const text of distinct.values()) {
    for (const [name, found] of Object.entries(describe(text))) totals[name] += Number(found);
  }
  return totals;
}

/** The program's output. Fails with the last line it wrote to standard error. */
const run = (command, args, input = "") => new Promise((done, fail) => {
  const child = spawn(command, args);
  const out = [];
  let errors = "";
  child.stdout.on("data", (chunk) => out.push(chunk));
  child.stderr.on("data", (chunk) => { errors += chunk; });
  child.on("error", fail);
  child.on("close", (code) => (code === 0 ? done(Buffer.concat(out))
    : fail(new Error(errors.trim().split("\n").at(-1) || `${command} ended with code ${code}`))));
  child.stdin.on("error", () => {}); // reported by "close"
  child.stdin.end(input);
});

/** `work` on every item, at most `size` at a time, with the results in order. */
async function inParallel(items, size, work) {
  const results = new Array(items.length);
  const queue = items.keys();
  await Promise.all(Array.from({ length: size }, async () => {
    for (const index of queue) results[index] = await work(items[index]);
  }));
  return results;
}

/** Splits the output of `git cat-file --batch`: a line "id type size", the bytes, a line end. */
export function splitBatch(bytes) {
  const texts = new Map();
  for (let at = 0; at < bytes.length;) {
    const end = bytes.indexOf(10, at);
    const [id, type, size] = bytes.toString("utf8", at, end).split(" ");
    if (type !== "blob") throw new Error(`Git could not read ${id}`);
    texts.set(id, bytes.toString("utf8", end + 1, end + 1 + Number(size)));
    at = end + Number(size) + 2;
  }
  return texts;
}

async function select() {
  const answer = await run("gh", ["api", "-X", "GET", "search/repositories", "-f", `q=${SELECTION.query}`, "-f", "sort=stars", "-F", `per_page=${SELECTION.size}`]);
  return inParallel(JSON.parse(answer).items, 6, async ({ full_name: repository }) => ({
    repository,
    commit: String(await run("git", ["ls-remote", `https://github.com/${repository}`, "HEAD"])).split("\t")[0],
  }));
}

/** Reads only the skill files of one commit. Nothing from the repository is checked out or run. */
async function skillTexts({ repository, commit }) {
  const folder = mkdtempSync(join(tmpdir(), "skill-count-"));
  const git = (args, input) => run("git", ["-C", folder, ...args], input);
  try {
    await git(["init", "--quiet"]);
    await git(["remote", "add", "origin", `https://github.com/${repository}`]);
    await git(["config", "remote.origin.promisor", "true"]);
    await git(["config", "remote.origin.partialclonefilter", "blob:none"]);
    await git(["fetch", "--quiet", "--depth", "1", "--filter=blob:none", "origin", commit]);
    const ids = String(await git(["ls-tree", "-r", "-z", commit])).split("\0").filter(Boolean)
      .map((line) => line.match(/^(\d+) (\w+) (\w+)\t([\s\S]+)$/))
      .filter(([, mode, type, , path]) => type === "blob" && mode !== "120000" && isSkillFile(path))
      .map(([, , , id]) => id);
    if (!ids.length) return [];
    const list = `${[...new Set(ids)].join("\n")}\n`;
    await git(["fetch", "--quiet", "--no-tags", "--no-write-fetch-head", "--filter=blob:none", "--stdin", "origin"], list);
    const texts = splitBatch(await git(["cat-file", "--batch"], list));
    return ids.map((id) => texts.get(id));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

async function main() {
  const args = process.argv.slice(2).filter((arg) => arg !== "--");
  const unknown = args.filter((arg) => !["--write", "--select"].includes(arg));
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(", ")}`);
  const choose = args.includes("--select");
  const stored = choose
    ? { selection: { ...SELECTION, chosen: new Date().toISOString().slice(0, 10) }, repositories: await select() }
    : JSON.parse(readFileSync(DATA, "utf8"));

  const failed = [];
  const all = [];
  const repositories = await inParallel(stored.repositories, 6, async ({ repository, commit }) => {
    try {
      const texts = await skillTexts({ repository, commit });
      all.push(texts);
      console.log(`${String(texts.length).padStart(6)}  ${repository}`);
      return { repository, commit, files: texts.length };
    } catch (error) {
      failed.push(repository);
      console.error(`FAILED  ${repository}: ${error.message}`);
      return { repository, commit };
    }
  });
  const totals = tally(all.flat());
  console.log(JSON.stringify(totals));
  if (failed.length) {
    console.error(`[count-public-skills] NOT COMPLETE: ${failed.length} of ${repositories.length} repositories could not be read. Nothing was stored.`);
    process.exitCode = 2;
  } else if (choose || args.includes("--write")) {
    writeFileSync(DATA, `${JSON.stringify({ selection: stored.selection, totals, repositories }, null, 2)}\n`);
    console.log("[count-public-skills] Stored in docs/public-skill-count.json");
  } else {
    const same = JSON.stringify(totals) === JSON.stringify(stored.totals);
    console.log(`[count-public-skills] ${same ? "OK. Same totals as stored." : `DIFFERENT from ${JSON.stringify(stored.totals)}`}`);
    process.exitCode = same ? 0 : 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(`[count-public-skills] FAIL: ${error.message}`);
    process.exitCode = 1;
  });
}
