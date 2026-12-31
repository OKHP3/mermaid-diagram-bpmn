import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  PACKAGE_NAME, SITE_BASE, checkDownloads, contentProblem, exitCode, deadRepositoryLinks,
  inspectBuild, linkedFiles, listDownloads, namedPackages, siteFiles, sourceVersion,
  versionsSaidToBeOnNpm, writtenLinks,
} from "./check-public-downloads.mjs";
import { PAGES, pageFile } from "../app/scripts/page-previews.mjs";

const answer = (body, type = "text/plain", status = 200) => new Response(body, { status, headers: { "content-type": type } });
const one = async (item, fetchImpl, options) => (await checkDownloads([item], { fetchImpl, waitMs: 0, ...options }))[0];
const page = { group: "site", url: `${SITE_BASE}pns-template.yaml` };

test("lists what the download buttons and install commands use", () => {
  const files = siteFiles();
  assert.equal(files.filter((file) => file.endsWith("/SKILL.md")).length, 15);
  assert.equal(files.filter((file) => file.includes("/references/")).length, 4);
  assert.equal(files.filter((file) => file.startsWith("context/")).length, 9);
  assert.equal(new Set(files).size, files.length);
  const links = linkedFiles();
  assert.ok(links.includes("https://codeload.github.com/OKHP3/mermaid-diagram-bpmn/tar.gz/refs/heads/main"));
  assert.ok(links.some((url) => url.endsWith("/docs/guide/agent-tasks.json")));
  assert.ok(links.some((url) => url.startsWith(`https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@`)));
  assert.ok(links.every((url) => URL.canParse(url) && !/[${}]/.test(url)));
});

test("fills in versions, and refuses an address it cannot complete", () => {
  assert.deepEqual(
    writtenLinks('const V = "1.2.3";\n`https://cdn.jsdelivr.net/npm/a@${V}/x.js`'),
    ["https://cdn.jsdelivr.net/npm/a@1.2.3/x.js"],
  );
  assert.throws(() => writtenLinks("`https://cdn.jsdelivr.net/npm/b@${OTHER}/x.js`"), /b@\$\{OTHER\}\/x\.js/);
});

test("finds the packages in install commands", () => {
  const found = (text) => namedPackages(text).map(({ name, version }) => `${name} ${version}`);
  assert.deepEqual(found("npm install mermaid@13 @okhp3/mermaid-diagram-bpmn"), ["mermaid 13", `${PACKAGE_NAME} latest`]);
  assert.deepEqual(found('const A = "0.1.1";\nconst ALL = `@okhp3/mermaid-diagram-bpmn@${A} mermaid@12.4.1`;\n`npm install ${ALL}`')
    .slice(-2), [`${PACKAGE_NAME} 0.1.1`, "mermaid 12.4.1"]);
  assert.deepEqual(found("<code>mermaid@13.0.0</code>. Or @mermaid-js/language-server"), ["mermaid 13.0.0", "@mermaid-js/language-server latest"]);
  assert.deepEqual(found("https://x.test/mermaid-js/mermaid okhp3-mermaid-diagram-bpmn-0.4.0.tgz"), []);
  assert.deepEqual(found(`https://www.npmjs.com/package/${PACKAGE_NAME}/v/0.4.0) https://unpkg.com/${PACKAGE_NAME}@0.3.0/dist/x.js`),
    [`${PACKAGE_NAME} 0.4.0`, `${PACKAGE_NAME} 0.3.0`]);
  for (const version of ["^0.9.0", "~0.9.0", "v0.9.0", "next", ">=0.9", "<version>", "${SOMEWHERE_ELSE}"]) {
    assert.throws(() => namedPackages(`npm install ${PACKAGE_NAME}@${version}`), /which version/, version);
  }
});

test("reads claims that a version is on npm", () => {
  const versions = (text) => versionsSaidToBeOnNpm(text).map(({ version }) => version);
  assert.deepEqual(versions("Version 0.2.0 is on\nnpm. From npm: 9.9.9. Get v0.3.0 from npm."), ["0.2.0", "0.3.0"]);
  assert.deepEqual(versions("0.5.0 is not on npm. Wait until 0.5.0, once it is on npm. 1.0.0 and 0.4.0 are on npm"), ["0.4.0"]);
  assert.deepEqual(versions(`\`${PACKAGE_NAME}@0.5.0\` is on npm. The plugin **0.6.0** is on npm.`), ["0.5.0", "0.6.0"]);
  for (const word of ["Until", "Once", "After", "When", "If", "Do not merge before"]) {
    assert.deepEqual(versions(`${word} 0.5.0 is on npm, use the tarball`), [], word);
    assert.deepEqual(versions(`${word} version 0.5.0 is on npm, use the tarball`), [], word);
  }
  assert.deepEqual(versions("0.5.0 isn't on npm yet. 0.6.0 will be on npm. Mermaid 13.1.0 is on npm"), []);
});

test("the version to be released is checked only as a release", () => {
  const release = listDownloads({ only: ["release"] });
  assert.deepEqual(release.map(({ version }) => version), [sourceVersion(), sourceVersion(), undefined]);
  assert.ok(release.some(({ url }) => url.endsWith("/latest")));
  assert.ok(release.some(({ url }) => url === `https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${sourceVersion()}`));
  const all = listDownloads();
  assert.equal(new Set(all.map(({ url }) => url)).size, all.length);
  assert.deepEqual([...new Set(listDownloads({ only: ["site", "github"] }).map(({ group }) => group))].sort(), ["github", "site"]);
});

test("finds links to files that are not in the repository", () => {
  assert.deepEqual(deadRepositoryLinks(), []);
  const base = "https://github.com/OKHP3/mermaid-diagram-bpmn";
  const problems = deadRepositoryLinks([["page.tsx", [
    `${base}/blob/main/README.md#use.`, `${base}/tree/main/skills/\${id}`, `${base}/blob/main/docs/gone.md`,
    "https://raw.githubusercontent.com/OKHP3/mermaid-diagram-bpmn/main/lost.md",
  ].join(" ")]]);
  assert.equal(problems.length, 2);
  assert.match(problems.join(), /docs\/gone\.md.*lost\.md/);
  assert.deepEqual(
    deadRepositoryLinks([["docs/guide/README.md", "[a](agents.md#rules) [b](../../skills) [c](none.md) [d](#here) [e](https://x.test/a) [f](mailto:a@x.test)"]]),
    ["docs/guide/README.md: links to docs/guide/none.md, which is not in the repository"],
  );
});

test("opens the pages that people share, and expects a page there", async () => {
  const items = listDownloads({ only: ["site"], built: [] });
  for (const { route } of PAGES) assert.ok(items.some(({ url }) => url === SITE_BASE + route), route);
  const playground = items.find(({ url }) => url === `${SITE_BASE}playground`);
  assert.equal((await one(playground, async () => answer("<!doctype html>", "text/html; charset=utf-8"))).status, "ok");
  assert.equal((await one(playground, async () => answer("<!doctype html>", "text/html; charset=utf-8", 404))).status, "broken");
  assert.match((await one(playground, async () => answer("x"))).reason, /expected a page/);
});

test("a missing file is broken, and a server or network failure is not verified", async () => {
  assert.equal((await one(page, async () => answer("", "text/html", 404))).status, "broken");
  for (const status of [403, 429, 500]) {
    assert.equal((await one(page, async () => answer("x", "text/plain", status))).status, "unverified");
  }
  assert.equal((await one(page, async () => { throw new Error("offline"); })).status, "unverified");
});

test("a page served with status 200 in place of a file is broken", async () => {
  const result = await one(page, async () => answer("<!doctype html>", "text/html; charset=utf-8"));
  assert.equal(result.status, "broken");
  assert.match(result.reason, /not a page/);
});

test("checks the kind of file", () => {
  const problem = (path, type, body) => contentProblem(SITE_BASE + path, type, Buffer.from(body));
  assert.equal(problem("a.md", "text/markdown", ""), "empty file");
  assert.equal(problem("a.pdf", "application/pdf", "%PDF-1.7"), null);
  assert.equal(problem("a.pdf", "application/pdf", "hello"), "not a PDF file");
  assert.equal(problem("a.json", "application/json", "{"), "not valid JSON");
  assert.match(problem("a.mjs", "text/plain", "export {}"), /expected JavaScript/);
  assert.equal(problem("a.mjs", "text/javascript", "export {}"), null);
  assert.equal(problem("a.html", "text/html", "<p>"), null);
});

test("the site must serve the file that was built", async () => {
  const item = { ...page, sha256: createHash("sha256").update("new").digest("hex") };
  assert.equal((await one(item, async () => answer("new"))).status, "ok");
  assert.equal((await one(item, async () => answer("old"))).status, "broken");
});

test("tries again only what failed", async () => {
  const calls = {};
  const other = { group: "site", url: `${SITE_BASE}llms.txt` };
  const results = await checkDownloads([page, other], {
    attempts: 3, waitMs: 0,
    fetchImpl: async (url) => {
      calls[url] = (calls[url] ?? 0) + 1;
      return url === page.url && calls[url] < 3 ? answer("", "text/plain", 404) : answer("x");
    },
  });
  assert.deepEqual(results.map(({ status }) => status), ["ok", "ok"]);
  assert.deepEqual(calls, { [page.url]: 3, [other.url]: 1 });
});

test("compares the version and the archive that npm gives", async () => {
  const registry = (archive, { version = "1.0.0", name = PACKAGE_NAME } = {}) => async (url) => url.endsWith(".tgz")
    ? archive()
    : answer(JSON.stringify({
      name, version, versions: { "13.0.0": {}, "1.0.0": {} },
      dist: { tarball: "https://registry.npmjs.org/x.tgz", integrity: `sha512-${createHash("sha512").update("good").digest("base64")}` },
    }), "application/json");
  const good = () => answer("good");
  const item = { group: "release", name: PACKAGE_NAME, version: "1.0.0", url: "https://registry.npmjs.org/x/1.0.0" };
  assert.equal((await one(item, registry(good))).status, "ok");
  assert.match((await one(item, registry(() => answer("bad")))).reason, /published hash/);
  assert.equal((await one(item, registry(() => answer("", "", 404)))).status, "broken");
  assert.match((await one(item, registry(good, { version: "0.9.0" }))).reason, /gives version 0\.9\.0, expected 1\.0\.0/);
  assert.equal((await one(item, registry(good, { name: "other" }))).status, "broken");

  const named = { ...item, group: "npm" };
  assert.equal((await one(named, registry(() => { throw new Error("not opened"); }))).status, "ok");
  assert.equal((await one({ ...named, version: null, range: "13" }, registry(good))).status, "ok");
  assert.match((await one({ ...named, version: null, range: "1.1" }, registry(good))).reason, /no version 1\.1/);
});

test("exit codes: broken wins over not verified, and nothing checked is a failure", () => {
  const code = (...statuses) => exitCode(statuses.map((status) => ({ status })));
  assert.equal(code("ok"), 0);
  assert.equal(code("ok", "unverified"), 2);
  assert.equal(code("unverified", "broken"), 1);
  assert.equal(code(), 1);
});

test("the build check finds missing, unlisted and unreadable files", () => {
  const folder = mkdtempSync(join(tmpdir(), "downloads-"));
  const put = (file, body = "x") => {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), body);
  };
  try {
    for (const file of siteFiles()) put(file, file.endsWith(".pdf") ? "%PDF-1.7" : file.endsWith(".json") ? "{}" : "x");
    ["index.html", "404.html", "icon.png", "assets/index-abc.js", "assets/agents-abc.md", ...PAGES.map(({ route }) => pageFile(route))].forEach((file) => put(file));
    const good = inspectBuild(folder);
    assert.deepEqual(good.problems, []);
    assert.equal(good.record.length, siteFiles().length + 1);
    assert.ok(good.record.some(({ path }) => path === "assets/agents-abc.md"));

    rmSync(join(folder, "llms.txt"));
    rmSync(join(folder, "playground.html"));
    put("extra.zip");
    put("process-worksheets.pdf", "<html>");
    const { problems } = inspectBuild(folder);
    assert.equal(problems.length, 4);
    assert.match(problems.join("\n"), /llms\.txt: missing[\s\S]*playground\.html: missing[\s\S]*extra\.zip: published[\s\S]*process-worksheets\.pdf: not a PDF/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
