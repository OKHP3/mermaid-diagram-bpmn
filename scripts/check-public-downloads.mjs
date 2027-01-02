#!/usr/bin/env node
/**
 * Open every public download and check what comes back (PRD-06, release scope item 4).
 *
 * The list comes from the sources the download buttons use, so a new skill,
 * worksheet or context template is checked without a change here. The fixed
 * pages of the site are opened too, because people share their addresses.
 *
 *   site    files served by GitHub Pages
 *   github  raw files that install commands, llms.txt and the guides link to
 *   npm     the package versions and CDN files in install commands and package links, and
 *           every plugin version that a page says is on npm
 *   release the version in lib/bpmn-plugin/package.json: package, archive, "latest" and CDN file
 *
 * Usage (from the repository root):
 *   node scripts/check-public-downloads.mjs                     # live check of everything
 *   node scripts/check-public-downloads.mjs --only site,github,npm  # before the release is on npm
 *   node scripts/check-public-downloads.mjs --dist app/dist/public [--write FILE]
 *       Offline. Compares the list with a build, and can record its files and hashes.
 *   node scripts/check-public-downloads.mjs --built FILE
 *       Live. The site must serve exactly the files recorded with --write.
 *   --attempts N   try again after a failure, for a site or registry that is still updating
 *
 * Exit codes: 0 all good, 1 a download is missing or wrong, 2 one could not be
 * verified (network failure, rate limit, server error). 2 is not a pass.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { examplePicture, PAGES, pageFile } from "../app/scripts/page-previews.mjs";
import { EXAMPLE_INFO } from "../app/src/lib/example-info.ts";
import { GITHUB_RAW_BASE, SKILLS, SKILLS_ARCHIVE_URL, VARIABLE_FILES } from "../app/src/data/skills-registry.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), "utf8");
export const SITE_BASE = "https://okhp3.github.io/mermaid-diagram-bpmn/";
export const PACKAGE_NAME = "@okhp3/mermaid-diagram-bpmn";
export const GROUPS = ["site", "github", "npm", "release"];
const REGISTRY = "https://registry.npmjs.org";
const CDN = "https://cdn.jsdelivr.net/npm";
/** Ships inside the package, so it names the next version before that version is on npm. */
const PACKAGE_README = "lib/bpmn-plugin/README.md";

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
    ...EXAMPLE_INFO.map(({ id }) => examplePicture(id)),
    ...OTHER_SITE_FILES,
  ];
}

const walk = (folder, type = /\.(md|json)$/) => readdirSync(join(ROOT, folder), { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && type.test(entry.name))
  .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)));

/** Text with `${CONSTANT}`, or `{CONSTANT}` in JSX, filled in from the same file or the plugin source. */
function fillConstants(text) {
  const constants = Object.fromEntries(
    [...`${read("app/src/lib/bpmn-plugin.ts")}\n${text}`.matchAll(/const (\w+) = (["'`])(.*?)\2;/g)].map(([, name, , value]) => [name, value]),
  );
  // A constant can use another one.
  for (let depth = 0; depth < 3; depth += 1) {
    text = text.replace(/\$?\{(\w+)\}/g, (whole, name) => constants[name] ?? whole);
  }
  return text;
}

/** Download addresses written out in text. Fails on a constant it does not know, so no address drops out unseen. */
export function writtenLinks(text) {
  const links = [...fillConstants(text).matchAll(/https:\/\/(?:raw\.githubusercontent\.com|cdn\.jsdelivr\.net)\/(?:\$\{[^}]*\}|[^\s"'`<>()\\])+/g)]
    .map(([url]) => url);
  const open = links.find((url) => url.includes("${"));
  if (open) throw new Error(`Cannot tell which file this address opens: ${open}`);
  return links;
}

/**
 * The packages in install commands, package links and CDN addresses, as { name, version }.
 * Without a version npm installs "latest". Any version that cannot be looked up is an error.
 */
export function namedPackages(text) {
  const names = /(@okhp3\/mermaid-diagram-bpmn|(?<![\w/.@-])(?:@mermaid-js\/[\w-]+|mermaid))(?:(?:@|\/v\/)(\$\{[^}]*\}|[^\s"'`()[\]|,;*/]*))?/g;
  return [...fillConstants(text).matchAll(names)].map(([whole, name, written = "latest"]) => {
    const version = written.replace(/<.*|[.:!?]+$/g, "");
    if (!/^(latest|\d+(\.\d+)*(-[\w.-]+)?)$/.test(version)) throw new Error(`Cannot tell which version this installs: ${whole}`);
    return { name, version };
  });
}

/** The versions of the plugin that text says are on npm, such as "0.4.0 is on npm", but not "0.5.0 is not on npm". */
export function versionsSaidToBeOnNpm(text) {
  const claim = /((?:[\w'’]+\s+){0,2}[`*]*)(?<![\w.-])(?:@okhp3\/mermaid-diagram-bpmn@)?v?(\d+\.\d+\.\d+)(?![\w-])((?:(?!\d+\.\d+\.\d+)[\s\S]){0,40}?)\b(?:on|from)\s+npm\b/gi;
  return [...text.matchAll(claim)]
    // Not yet true, or about Mermaid's own version.
    .filter(([, before, , between]) => !/\b(until|before|once|after|when|if)\b|\bmermaid\s+[`*]*$/i.test(before)
      && !/\b(not|until|before|once|after|when|if|never|will)\b|n['’]t\b/i.test(between))
    .map(([, , version]) => ({ name: PACKAGE_NAME, version }));
}

const LINKED_PAGES = ["README.md", PACKAGE_README, "docs/agent-skills-install.md", "app/public/llms.txt",
  "app/public/browser-cdn-example.html", "app/src/pages/PluginInstallation.tsx", ...walk("docs/guide")];

/** Every result of `find` in the pages, with the page it is on. */
function fromPages(find, pages = LINKED_PAGES) {
  return pages.flatMap((page) => {
    try {
      return find(read(page)).map((found) => ({ ...found, page }));
    } catch (error) {
      throw new Error(`${page}: ${error.message}`);
    }
  });
}

function pagesWithClaims() {
  return [...readdirSync(ROOT).filter((file) => file.endsWith(".md")), PACKAGE_README, "scripts/generate-manifest.mjs",
    ...["docs", "app/docs", "app/src"].flatMap((folder) => walk(folder, /\.(md|tsx?)$/))]
    .filter((file) => !/__tests__|archive/.test(file));
}

export const sourceVersion = () => JSON.parse(read("lib/bpmn-plugin/package.json")).version;

const pageLinks = () => fromPages((text) => writtenLinks(text).map((url) => ({ url })))
  .filter(({ url, page }) => page !== PACKAGE_README || !url.startsWith(`${CDN}/${PACKAGE_NAME}@${sourceVersion()}`));

export function linkedFiles() {
  return [...new Set([
    SKILLS_ARCHIVE_URL,
    ...skillFiles().map((file) => `${GITHUB_RAW_BASE}/${file}`),
    ...pageLinks().map(({ url }) => url),
  ])];
}

/** `version` is what the registry has to answer, or null for a tag or a range. */
function packageItem({ name, version: wanted, ...rest }, version = /^\d+\.\d+\.\d+/.test(wanted) ? wanted : null) {
  const range = version === null && wanted !== "latest" ? wanted : undefined;
  return { ...rest, name, version, range, url: range ? `${REGISTRY}/${name}#${range}` : `${REGISTRY}/${name}/${wanted}` };
}

function packageItems() {
  const next = sourceVersion();
  const release = { group: "release", name: PACKAGE_NAME, page: "lib/bpmn-plugin/package.json" };
  return [
    packageItem({ ...release, version: next }),
    packageItem({ ...release, version: "latest" }, next),
    { group: "release", page: release.page, url: `${CDN}/${PACKAGE_NAME}@${next}` },
    ...[...fromPages(namedPackages), ...fromPages(versionsSaidToBeOnNpm, pagesWithClaims())]
      .filter(({ name, version, page }) => page !== PACKAGE_README || name !== PACKAGE_NAME || version !== next)
      .map((found) => packageItem({ group: "npm", ...found })),
  ];
}

const REPOSITORY_LINK = /https:\/\/(?:github\.com\/OKHP3\/mermaid-diagram-bpmn\/(?:blob|tree|raw)|raw\.githubusercontent\.com\/OKHP3\/mermaid-diagram-bpmn)\/(?:main|HEAD)\/([^\s"'`<>()\\#?*|\]]*)/gi;

/** Links from public pages to files and folders that are not in this repository. Offline. */
export function deadRepositoryLinks(texts = ["README.md", PACKAGE_README, "docs/agent-skills-install.md", "app/public/llms.txt",
  ...walk("docs/guide"), ...walk("app/src", /\.tsx?$/).filter((file) => !file.includes("__tests__"))].map((file) => [file, read(file)]),
) {
  return texts.flatMap(([file, text]) => {
    // `skills/${id}/SKILL.md` can only be followed up to the constant.
    const absolute = [...text.matchAll(REPOSITORY_LINK)].map(([, path]) => path.split("${")[0].replace(/[.,;:!]+$/, ""));
    const relativeLinks = file.endsWith(".md")
      ? [...text.matchAll(/\]\((?![a-z][a-z+.-]*:|[#/])([^)\s#?]+)/gi)].map(([, path]) => join(dirname(file), path))
      : [];
    return [...absolute, ...relativeLinks]
      .filter((path) => !existsSync(join(ROOT, path)) && !existsSync(join(ROOT, path.replaceAll("%20", " "))))
      .map((path) => `${file}: links to ${path}, which is not in the repository`);
  });
}

/** `built` is a record written with --write. Without it the site list has no hashes. */
export function listDownloads({ only = GROUPS, built } = {}) {
  const site = built ?? siteFiles().map((path) => ({ path }));
  const pageOf = Object.fromEntries(pageLinks().toReversed().map(({ url, page }) => [url, page]));
  const links = linkedFiles().map((url) => ({ group: url.startsWith(CDN) ? "npm" : "github", url, page: pageOf[url] }));
  const items = [
    ...site.map(({ path, sha256 }) => ({ group: "site", url: new URL(path, SITE_BASE).href, sha256 })),
    ...PAGES.map(({ route }) => ({ group: "site", url: new URL(route, SITE_BASE).href })),
    ...links,
    ...packageItems(),
  ].filter(({ group }) => only.includes(group));
  // Reversed twice: the first item with an address wins, and the order stays.
  return [...new Map(items.toReversed().map((item) => [item.url, item])).values()].reverse();
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** What is wrong with a file, or null. `type` is null for a file on disk. */
export function contentProblem(url, type, bytes) {
  if (!bytes.length) return "empty file";
  const { hostname, pathname } = new URL(url);
  // An address on the site without an extension is a page.
  const wantsHtml = pathname.endsWith(".html") || (url.startsWith(SITE_BASE) && !/\.\w+$/.test(pathname));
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

async function checkPackage({ group, name, version, range, url }, options) {
  const { bytes } = await open(url, options);
  let manifest;
  try { manifest = JSON.parse(bytes.toString("utf8")); } catch { throw new Broken("the registry answer is not JSON"); }
  if (manifest.name !== name) throw new Broken("the registry describes another package");
  if (range) {
    if (!Object.keys(manifest.versions ?? {}).some((one) => one.startsWith(`${range}.`))) throw new Broken(`no version ${range}`);
    return;
  }
  if (version && manifest.version !== version) throw new Broken(`npm gives version ${manifest.version}, expected ${version}`);
  if (group !== "release") return;
  const { tarball, integrity } = manifest.dist ?? {};
  if (!tarball || !integrity?.startsWith("sha512-")) throw new Broken("the registry gives no archive with a sha512 hash");
  const archive = await open(tarball, options);
  if (`sha512-${createHash("sha512").update(archive.bytes).digest("base64")}` !== integrity) {
    throw new Broken("the archive does not match its published hash");
  }
}

async function checkOnce(item, options) {
  try {
    if (item.name) await checkPackage(item, options);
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
  const pages = PAGES.map(({ route }) => pageFile(route));
  const others = files.filter((file) => !pages.includes(file) && !/^assets\/|^(index|404)\.html$|\.(svg|png|jpg|ico)$|^\.vite\/|^\.nojekyll$/.test(file));
  const problems = [
    ...[...expected, ...pages].filter((file) => !files.includes(file)).map((file) => `${file}: missing from the build`),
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
      built: { type: "string" }, attempts: { type: "string", default: "1" },
    },
  });
  if (values.write && !values.dist) throw new Error("--write needs --dist");
  if (values.dist) {
    if (values.only || values.built) throw new Error("--dist is offline and takes only --write");
    const { problems, record } = inspectBuild(resolve(values.dist));
    problems.push(...deadRepositoryLinks());
    problems.forEach((problem) => log(`BROKEN: ${problem}`));
    if (values.write && !problems.length) writeFileSync(values.write, JSON.stringify(record));
    log(problems.length ? "FAIL" : `OK. All ${record.length} site downloads are in the build.`);
    process.exitCode = problems.length ? 1 : 0;
    return;
  }
  const only = values.only?.split(",") ?? GROUPS;
  const unknown = only.filter((group) => !GROUPS.includes(group));
  if (unknown.length) throw new Error(`Unknown group: ${unknown.join(", ")}. Use ${GROUPS.join(", ")}.`);
  const attempts = Number(values.attempts);
  if (!Number.isInteger(attempts) || attempts < 1) throw new Error("--attempts must be a whole number from 1");
  const built = values.built ? JSON.parse(readFileSync(values.built, "utf8")) : undefined;
  if (built && !built.length) throw new Error("The build record is empty");

  const results = await checkDownloads(listDownloads({ only, built }), { attempts });
  for (const { status, url, reason, page } of results) {
    log(`${status.toUpperCase()}: ${url}${reason ? `: ${reason}${page ? ` (named in ${page})` : ""}` : ""}`);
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
