#!/usr/bin/env node
/**
 * Open every public download and check what comes back (PRD-06, release scope item 4).
 *
 * The list comes from the sources the download buttons use, so a new skill,
 * worksheet or context template is checked without a change here.
 *
 *   site    files served by GitHub Pages
 *   github  raw files that install commands, llms.txt and the guides link to
 *   npm     the package, its archive, and the CDN addresses in the install guides
 *
 * Usage (from the repository root):
 *   node scripts/check-public-downloads.mjs                     # live check of all three
 *   node scripts/check-public-downloads.mjs --only site,github  # before a new version is on npm
 *   node scripts/check-public-downloads.mjs --dist app/dist/public [--write FILE]
 *       Offline. Compares the list with a build, and can record its files and hashes.
 *   node scripts/check-public-downloads.mjs --built FILE
 *       Live. The site must serve exactly the files recorded with --write.
 *   node scripts/check-public-downloads.mjs --claims
 *       Live. Every version that a page says is on npm must be there.
 *   --attempts N   try again after a failure, for a site or registry that is still updating
 *
 * Exit codes: 0 all good, 1 a download is missing or wrong, 2 one could not be
 * verified (network failure, rate limit, server error). 2 is not a pass.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { GITHUB_RAW_BASE, SKILLS, VARIABLE_FILES } from "../app/src/data/skills-registry.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), "utf8");
export const SITE_BASE = "https://okhp3.github.io/mermaid-diagram-bpmn/";
export const PACKAGE_NAME = "@okhp3/mermaid-diagram-bpmn";
export const GROUPS = ["site", "github", "npm"];
const INSTALL_PAGE = "app/src/pages/PluginInstallation.tsx";

/** Site files that do not come from the skill registry. The build check fails when one is missing here. */
const OTHER_SITE_FILES = [
  "pns-template.yaml",
  "process-worksheets.pdf",
  "bpmn-plugin.mjs",
  "bpmn-folding.mjs",
  "browser-cdn-example.html",
  "bp-skill-readme.md",
  "skill-dependency-flow.md",
  "release-manifest.json",
  "llms.txt",
  "third-party-notices.txt",
];

function skillFiles() {
  const worksheets = Object.values(JSON.parse(read("app/src/data/process-worksheets.json")));
  return [
    ...SKILLS.map(({ id }) => `${id}/SKILL.md`),
    ...worksheets.map(({ skill, file }) => `${skill}/references/${file}`),
  ];
}

export function siteFiles() {
  return [
    ...skillFiles().map((file) => `skills/${file}`),
    ...VARIABLE_FILES.map(({ filename }) => `context/${filename}`),
    ...OTHER_SITE_FILES,
  ];
}

const walk = (folder) => readdirSync(join(ROOT, folder), { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && /\.(md|json)$/.test(entry.name))
  .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)));

/** Download addresses written out in text, with `${CONSTANT}` filled in from the same file. */
export function writtenLinks(text) {
  const constants = Object.fromEntries(
    [...text.matchAll(/const (\w+) = "([^"]*)"/g)].map(([, name, value]) => [name, value]),
  );
  const filled = text.replace(/\$\{(\w+)\}/g, (whole, name) => constants[name] ?? whole);
  return [...filled.matchAll(/https:\/\/(?:raw\.githubusercontent\.com|cdn\.jsdelivr\.net)\/[^\s"'`<>()\\]+/g)]
    .map(([url]) => url)
    .filter((url) => !url.includes("${"));
}

export function linkedFiles() {
  const pages = ["README.md", "lib/bpmn-plugin/README.md", "docs/agent-skills-install.md", "app/public/llms.txt",
    "app/public/browser-cdn-example.html", INSTALL_PAGE, ...walk("docs/guide")];
  return [...new Set([
    ...skillFiles().map((file) => `${GITHUB_RAW_BASE}/${file}`),
    ...pages.flatMap((page) => writtenLinks(read(page))),
  ])];
}

/** The version in the source and the one the install page names. They differ until a release is finished. */
export function packageVersions() {
  const named = read(INSTALL_PAGE).match(/PUBLISHED_NPM_VERSION = "([^"]+)"/)?.[1];
  if (!named) throw new Error(`PUBLISHED_NPM_VERSION not found in ${INSTALL_PAGE}`);
  return [...new Set([JSON.parse(read("lib/bpmn-plugin/package.json")).version, named])];
}

/** Versions a text says are on npm: "0.4.0 is on npm", a link to the version's npm page, or the constant of the install page. */
export function claimedVersions(text) {
  const version = String.raw`(\d+\.\d+\.\d+)(?![\d.]*\d)`;
  const said = new RegExp(String.raw`\b${version}((?:(?!\d+\.\d+\.\d+)[^\n|]){0,40}?)\b(?:on|from) npm\b`, "g");
  const linked = new RegExp(String.raw`npmjs\.com/package/${PACKAGE_NAME}/v/${version}`, "g");
  const named = new RegExp(String.raw`PUBLISHED_NPM_VERSION = "${version}"`, "g");
  return [...new Set([
    ...[...text.matchAll(said)].filter(([, , between]) => !/\b(?:not|never|until|before)\b|n't\b/i.test(between)),
    ...text.matchAll(linked), ...text.matchAll(named),
  ].map(([, found]) => found))];
}

/** One registry address per claimed version, with the first page that makes the claim. */
export function listClaims() {
  const pages = execFileSync("git", ["ls-files", "-z", "--", "*.md", "*.tsx", "*.html", "*.txt"], { cwd: ROOT, encoding: "utf8" })
    .split("\0").filter((page) => page && !/\.test\.tsx$/.test(page));
  const first = new Map();
  for (const page of pages) {
    for (const version of claimedVersions(read(page))) if (!first.has(version)) first.set(version, page);
  }
  return [...first].map(([version, page]) => ({
    group: "npm", version, page, url: `https://registry.npmjs.org/${PACKAGE_NAME}/${version}`,
  }));
}

/** `built` is a record written with --write. Without it the site list has no hashes. */
export function listDownloads({ only = GROUPS, built } = {}) {
  const site = built ?? siteFiles().map((path) => ({ path }));
  const links = linkedFiles().map((url) => ({ group: url.includes("cdn.jsdelivr.net") ? "npm" : "github", url }));
  return [
    ...site.map(({ path, sha256 }) => ({ group: "site", url: new URL(path, SITE_BASE).href, sha256 })),
    ...links,
    ...packageVersions().map((version) => ({
      group: "npm", version, url: `https://registry.npmjs.org/${PACKAGE_NAME}/${version}`,
    })),
  ].filter(({ group }) => only.includes(group));
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** What is wrong with a file, or null. `type` is null for a file on disk. */
export function contentProblem(url, type, bytes) {
  if (!bytes.length) return "empty file";
  const { hostname, pathname } = new URL(url);
  const wantsHtml = pathname.endsWith(".html");
  if (type !== null && wantsHtml !== /text\/html/i.test(type)) {
    return `expected ${wantsHtml ? "a page" : "a file, not a page"}, got ${type || "no content type"}`;
  }
  // Browsers refuse a module or a script with another type.
  const isScript = /\.m?js$/.test(pathname) || hostname === "cdn.jsdelivr.net";
  if (type !== null && isScript && !/javascript/i.test(type)) return `expected JavaScript, got ${type || "no content type"}`;
  if (pathname.endsWith(".pdf") && bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return "not a PDF file";
  if (pathname.endsWith(".json")) {
    try { JSON.parse(bytes.toString("utf8")); } catch { return "not valid JSON"; }
  }
  return null;
}

class Broken extends Error {}

async function open(url, { fetchImpl, timeoutMs }) {
  const response = await fetchImpl(url, { redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
  if (response.status === 404 || response.status === 410) throw new Broken(`HTTP ${response.status}`);
  if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
  return { type: response.headers.get("content-type") ?? "", bytes: Buffer.from(await response.arrayBuffer()) };
}

async function checkPackage({ url, version }, options) {
  const { bytes } = await open(url, options);
  let manifest;
  try { manifest = JSON.parse(bytes.toString("utf8")); } catch { throw new Broken("the registry answer is not JSON"); }
  if (manifest.name !== PACKAGE_NAME || manifest.version !== version) throw new Broken("the registry describes another package");
  const { tarball, integrity } = manifest.dist ?? {};
  if (!tarball || !integrity?.startsWith("sha512-")) throw new Broken("the registry gives no archive with a sha512 hash");
  const archive = await open(tarball, options);
  if (`sha512-${createHash("sha512").update(archive.bytes).digest("base64")}` !== integrity) {
    throw new Broken("the archive does not match its published hash");
  }
}

async function checkOnce(item, options) {
  try {
    if (item.version) await checkPackage(item, options);
    else {
      const { type, bytes } = await open(item.url, options);
      const problem = contentProblem(item.url, type, bytes);
      if (problem) throw new Broken(problem);
      if (item.sha256 && sha256(bytes) !== item.sha256) throw new Broken("not the file that was built");
    }
    return { ...item, status: "ok" };
  } catch (error) {
    const reason = error.cause?.code ? `${error.message} (${error.cause.code})` : error.message;
    return { ...item, status: error instanceof Broken ? "broken" : "unverified", reason };
  }
}

export async function checkDownloads(items, {
  fetchImpl = globalThis.fetch, timeoutMs = 20_000, attempts = 1, waitMs = 20_000, concurrency = 6,
} = {}) {
  const results = new Array(items.length);
  let pending = items.map((_, index) => index);
  for (let attempt = 1; pending.length && attempt <= attempts; attempt += 1) {
    if (attempt > 1) await new Promise((done) => setTimeout(done, waitMs));
    const queue = [...pending];
    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (queue.length) {
        const index = queue.shift();
        results[index] = await checkOnce(items[index], { fetchImpl, timeoutMs });
      }
    }));
    pending = pending.filter((index) => results[index].status !== "ok");
  }
  return results;
}

export function exitCode(results) {
  if (!results.length || results.some(({ status }) => status === "broken")) return 1;
  return results.some(({ status }) => status === "unverified") ? 2 : 0;
}

/** Files in a build that a person can download: all but the pages, pictures and app code. */
export function inspectBuild(folder) {
  const files = readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
  const expected = siteFiles();
  // The agent reference on /guide is a build asset with a hash in its name.
  const documents = files.filter((file) => /^assets\/.+\.(md|pdf|ya?ml|zip|txt)$/.test(file));
  const others = files.filter((file) => !/^assets\/|^(index|404)\.html$|\.(svg|png|jpg|ico)$|^\.vite\/|^\.nojekyll$/.test(file));
  const problems = [
    ...expected.filter((file) => !files.includes(file)).map((file) => `${file}: missing from the build`),
    ...others.filter((file) => !expected.includes(file)).map((file) => `${file}: published, but not on the list in scripts/check-public-downloads.mjs`),
  ];
  if (!documents.some((file) => /^assets\/agents-.+\.md$/.test(file))) problems.push("assets/agents-*.md: the agent reference is missing from the build");
  const record = [...expected.filter((file) => files.includes(file)), ...documents].map((path) => {
    const bytes = readFileSync(join(folder, path));
    const problem = contentProblem(new URL(path, SITE_BASE).href, null, bytes);
    if (problem) problems.push(`${path}: ${problem}`);
    return { path, sha256: sha256(bytes) };
  });
  return { problems, record };
}

const log = (text) => console.log(`[check-public-downloads] ${text}`);

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((arg) => arg !== "--"),
    options: {
      only: { type: "string" }, dist: { type: "string" }, write: { type: "string" },
      claims: { type: "boolean" }, built: { type: "string" }, attempts: { type: "string", default: "1" },
    },
  });
  if (values.write && !values.dist) throw new Error("--write needs --dist");
  if (values.dist) {
    if (values.only || values.built) throw new Error("--dist is offline and takes only --write");
    const { problems, record } = inspectBuild(resolve(values.dist));
    problems.forEach((problem) => log(`BROKEN: ${problem}`));
    if (values.write && !problems.length) writeFileSync(values.write, JSON.stringify(record));
    log(problems.length ? "FAIL" : `OK. All ${record.length} site downloads are in the build.`);
    process.exitCode = problems.length ? 1 : 0;
    return;
  }
  if (values.claims && (values.only || values.built)) throw new Error("--claims takes only --attempts");
  const only = values.claims ? ["npm"] : values.only?.split(",") ?? GROUPS;
  const unknown = only.filter((group) => !GROUPS.includes(group));
  if (unknown.length) throw new Error(`Unknown group: ${unknown.join(", ")}. Use ${GROUPS.join(", ")}.`);
  const attempts = Number(values.attempts);
  if (!Number.isInteger(attempts) || attempts < 1) throw new Error("--attempts must be a whole number from 1");
  const built = values.built ? JSON.parse(readFileSync(values.built, "utf8")) : undefined;
  if (built && !built.length) throw new Error("The build record is empty");

  const results = await checkDownloads(values.claims ? listClaims() : listDownloads({ only, built }), { attempts });
  for (const { status, url, page, reason } of results) {
    log(`${status.toUpperCase()}: ${url}${page ? ` (${page})` : ""}${reason ? `: ${reason}` : ""}`);
  }
  const count = (wanted) => results.filter(({ status }) => status === wanted).length;
  log(`${count("ok")} ok, ${count("broken")} broken, ${count("unverified")} not verified (${only.join(", ")}).`);
  process.exitCode = exitCode(results);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(`[check-public-downloads] FAIL: ${error.message}`);
    process.exitCode = 1;
  });
}
