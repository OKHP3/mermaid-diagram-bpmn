import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  PACKAGE_NAME, SITE_BASE, checkDownloads, claimedVersions, contentProblem, exitCode, inspectBuild,
  linkedFiles, listClaims, listDownloads, packageVersions, siteFiles, writtenLinks,
} from "./check-public-downloads.mjs";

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
  assert.ok(links.some((url) => url.endsWith("/docs/guide/agent-tasks.json")));
  assert.ok(links.includes(`https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${packageVersions().at(-1)}`));
  assert.ok(links.every((url) => URL.canParse(url) && !/[${}]/.test(url)));
});

test("fills in versions and leaves addresses it cannot complete", () => {
  assert.deepEqual(
    writtenLinks('const V = "1.2.3";\n`https://cdn.jsdelivr.net/npm/a@${V}/x.js` `https://cdn.jsdelivr.net/npm/b@${OTHER}`'),
    ["https://cdn.jsdelivr.net/npm/a@1.2.3/x.js"],
  );
});

test("--only leaves out the version that is not on npm yet", () => {
  const groups = new Set(listDownloads({ only: ["site", "github"] }).map(({ group }) => group));
  assert.deepEqual([...groups].sort(), ["github", "site"]);
});

test("finds the versions a page says are on npm", () => {
  assert.deepEqual(claimedVersions("**Version 0.2.0 is on npm. It needs Mermaid 13.0.0.**"), ["0.2.0"]);
  assert.deepEqual(claimedVersions("install `@okhp3/mermaid-diagram-bpmn@0.4.0` from npm. Plugin 0.1.1 on npm"), ["0.4.0", "0.1.1"]);
  assert.deepEqual(claimedVersions('const PUBLISHED_NPM_VERSION = "0.3.0";'), ["0.3.0"]);
  assert.deepEqual(claimedVersions(`https://www.npmjs.com/package/${PACKAGE_NAME}/v/0.5.0`), ["0.5.0"]);
  assert.deepEqual(claimedVersions("Version 0.6.0 is not on npm yet, and 0.7.0 isn't on npm either. Mermaid 13.0.0."), []);
  assert.ok(listClaims().some(({ version }) => version === packageVersions().at(-1)));
});

test("a version that npm does not have is broken", async () => {
  const claim = { group: "npm", version: "9.9.9", url: `https://registry.npmjs.org/${PACKAGE_NAME}/9.9.9` };
  assert.equal((await one(claim, async () => answer('"version not found"', "application/json", 404))).status, "broken");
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

test("opens the npm archive and compares its hash", async () => {
  const item = { group: "npm", version: "1.0.0", url: "https://registry.npmjs.org/x/1.0.0" };
  const registry = (archive, version = "1.0.0") => async (url) => url.endsWith(".tgz")
    ? archive()
    : answer(JSON.stringify({
      name: PACKAGE_NAME, version,
      dist: { tarball: "https://registry.npmjs.org/x.tgz", integrity: `sha512-${createHash("sha512").update("good").digest("base64")}` },
    }), "application/json");
  assert.equal((await one(item, registry(() => answer("good")))).status, "ok");
  assert.match((await one(item, registry(() => answer("bad")))).reason, /published hash/);
  assert.equal((await one(item, registry(() => answer("", "", 404)))).status, "broken");
  assert.equal((await one(item, registry(() => answer("good"), "2.0.0"))).status, "broken");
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
    ["index.html", "404.html", "icon.png", "assets/index-abc.js", "assets/agents-abc.md"].forEach((file) => put(file));
    const good = inspectBuild(folder);
    assert.deepEqual(good.problems, []);
    assert.equal(good.record.length, siteFiles().length + 1);
    assert.ok(good.record.some(({ path }) => path === "assets/agents-abc.md"));

    rmSync(join(folder, "llms.txt"));
    put("extra.zip");
    put("process-worksheets.pdf", "<html>");
    const { problems } = inspectBuild(folder);
    assert.equal(problems.length, 3);
    assert.match(problems.join("\n"), /llms\.txt: missing[\s\S]*extra\.zip: published[\s\S]*process-worksheets\.pdf: not a PDF/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
