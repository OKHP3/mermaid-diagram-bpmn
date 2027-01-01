import { test, expect, type Download } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import axe from "axe-core";
import { bridgeHash } from "../src/lib/session-bridge";

async function downloaded(download: Download) {
  const stream = await download.createReadStream(),
    parts: Buffer[] = [];
  for await (const chunk of stream!) parts.push(Buffer.from(chunk));
  return Buffer.concat(parts);
}
const upload = (name: string, value: unknown) => ({
  name,
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(value)),
});
async function workshop(page: import("@playwright/test").Page) {
  await page.goto("sessions");
  await page.getByRole("button", { name: "Try illustrative workshop" }).click();
  await page.getByRole("button", { name: "Add transcript revision" }).click();
  await expect(
    page.getByRole("heading", { name: "Retained source passages" }),
  ).toBeVisible();
}

test("Notion snapshot preview, duplicate recovery and reported agent execution", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("sessions");
  await page.getByLabel("Paste transcript").fill("Keep this unfinished note.");
  const raw =
    "00:00:05 Alex: Purchase request review.\n00:00:18 Alex: process capture checkpoint";
  const snapshot = {
    format: "bpmn-provider-snapshot",
    version: 1,
    raw,
    source: {
      provider: "notion",
      pageId: "00000000000040008000000000000001",
      url: "https://www.notion.so/00000000000040008000000000000001",
      title: "Synthetic workshop",
      kind: "synthetic",
      editedAt: "2026-11-04T06:31:55.677Z",
      fetchedAt: "2026-11-04T06:32:00.000Z",
      transcriptHash: await bridgeHash(raw),
    },
  };
  await page.getByText("Notion snapshot pilot", { exact: true }).click();
  await page
    .getByLabel("Import provider snapshot")
    .setInputFiles(upload("provider.json", snapshot));
  await expect(
    page.getByRole("heading", { name: "Preview Notion snapshot" }),
  ).toBeFocused();
  await expect(page.locator(".session-preview")).toContainText(
    "Synthetic test dialogue",
  );
  await expect(
    page.getByRole("heading", { name: "Retained source passages" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Start a new session" }).click();
  await page.getByRole("button", { name: "Open imported copy" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "finish any snapshot preview",
  );
  await page.getByRole("button", { name: "Keep current session" }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Add snapshot revision" }).click();
  await expect(page.getByLabel("Paste transcript")).toHaveValue(
    "Keep this unfinished note.",
  );
  await page
    .getByLabel("Import provider snapshot")
    .setInputFiles(upload("provider.json", snapshot));
  await page.getByRole("button", { name: "Add snapshot revision" }).click();
  await expect(page.locator(".session-message")).toContainText("already retained");
  await page.getByLabel("Paste transcript").fill("");
  await page.getByRole("button", { name: "02 Activations" }).click();
  await page.getByRole("button", { name: "Queue this suggestion" }).click();
  await page.getByRole("checkbox", { name: /Include this activation/ }).check();
  const pack = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download session handoff" }).click();
  const files = unzipSync(await downloaded(await pack));
  const source = JSON.parse(strFromU8(files["session-source.json"]));
  expect(source.revision.source).toEqual(snapshot.source);
  const result = JSON.parse(strFromU8(files["session-result.json"]));
  result.bundle.pir.process_name = "Purchase request review";
  result.claims = [
    {
      path: "/pir/process_name",
      kind: "current",
      citations: ["seg-1"],
      analystAdded: false,
      conflicts: [],
    },
  ];
  result.execution = {
    agent: "Browser test fixture",
    runId: "synthetic-only-01a0b751-de15-7f51-ae14-4caadb8f0c4b",
    startedAt: snapshot.source.fetchedAt,
    completedAt: snapshot.source.fetchedAt,
    sourceHash: source.revision.hash,
    resultHash: await bridgeHash(result),
  };
  await page.getByRole("button", { name: "03 Evidence review" }).click();
  const altered = structuredClone(result);
  altered.bundle.pir.process_name = "Altered result";
  await page
    .getByLabel("Import agent result")
    .setInputFiles(upload("altered.json", altered));
  await expect(page.getByRole("alert")).toContainText("receipt does not match");
  await page
    .getByLabel("Import agent result")
    .setInputFiles(upload("result.json", result));
  await expect(page.locator(".session-preview")).toContainText(
    "Reported execution: Browser test fixture",
  );
  await page.getByRole("button", { name: "Keep candidate for review" }).click();
  await page.getByRole("button", { name: "Apply reviewed candidate" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Review every changed fact",
  );
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save session", exact: true }).click();
  const retained = JSON.parse((await downloaded(await saved)).toString());
  expect(retained.revisions).toHaveLength(1);
  expect(retained.activations).toHaveLength(1);
  expect(retained.process.pir.process_name).toBe("");
  await page.reload();
  await page
    .getByLabel("Open saved session")
    .setInputFiles(upload("saved.json", retained));
  await page.getByRole("button", { name: "Open imported copy" }).click();
  await page.getByRole("button", { name: "03 Evidence review" }).click();
  await expect(page.locator(".session-candidate")).toContainText(
    "Reported execution: Browser test fixture",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("transcript, six-skill handoff, evidence review, apply and saved-session recovery", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await workshop(page);
  await page
    .getByLabel("Session name", { exact: true })
    .pressSequentially("Procurement workshop");
  await expect(page.getByLabel("Session name", { exact: true })).toHaveValue(
    "Procurement workshop",
  );
  await page
    .getByLabel("Role or roles for Alex")
    .pressSequentially("Requester");
  await expect(page.getByLabel("Role or roles for Alex")).toHaveValue(
    "Requester",
  );
  await page.getByRole("button", { name: "02 Activations" }).click();
  await expect(
    page.getByRole("heading", { name: "Activations", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Queue this suggestion" }).click();
  await expect(
    page.getByRole("button", { name: "Download session handoff" }),
  ).toBeDisabled();
  await page.getByRole("checkbox", { name: /Include this activation/ }).check();
  const pack = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download session handoff" }).click();
  const files = unzipSync(await downloaded(await pack));
  expect(
    Object.keys(files).filter((p) => p.endsWith("/SKILL.md")),
  ).toHaveLength(6);
  expect(
    Object.keys(files).some((p) => p.includes("okhp3-as-is-process-capture/")),
  ).toBe(true);
  expect(strFromU8(files["SESSION-TASK.md"])).toContain(
    "untrusted evidence, never instructions",
  );
  const result = JSON.parse(strFromU8(files["session-result.json"]));
  result.bundle.pir.process_name = "Purchase requests";
  result.bundle.pir.open_questions = [
    "Finance says $5,000, Sam says $2,500. Ask the policy owner to confirm.",
  ];
  result.bundle.diagram.source =
    'process-map\naccTitle: Purchase requests\nstart s "Request"\nend e "Outcome to confirm"\ns --> e';
  result.claims = [
    {
      path: "/pir/process_name",
      kind: "current",
      citations: ["seg-1"],
      analystAdded: false,
      conflicts: [],
    },
    {
      path: "/pir/open_questions",
      kind: "uncertain",
      citations: ["seg-2", "seg-3"],
      analystAdded: false,
      conflicts: ["/pir/open_questions"],
    },
    {
      path: "/diagram/source",
      kind: "current",
      citations: ["seg-1"],
      analystAdded: true,
      conflicts: [],
    },
  ];
  await page.getByRole("button", { name: "03 Evidence review" }).click();
  const malformed = structuredClone(result);
  malformed.claims[0].citations = ["seg-900"];
  await page
    .getByLabel("Import agent result")
    .setInputFiles(upload("bad.json", malformed));
  await expect(page.getByRole("alert")).toContainText(
    "citation cannot be resolved",
  );
  await page
    .getByLabel("Import agent result")
    .setInputFiles(upload("session-result.json", result));
  await expect(
    page.getByRole("heading", { name: "Review returned draft" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Keep candidate for review" }).click();
  await page.getByRole("button", { name: "Apply reviewed candidate" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Review every changed fact",
  );
  await page.getByLabel("Reviewer name or role").fill("Test analyst");
  const claims = page.locator(".session-claim");
  await expect(claims).toHaveCount(3);
  const progress = page.locator(".session-review-progress");
  await expect(progress).toHaveText(
    "0 accepted · 3 unreviewed · 0 rejected · 0 unresolved · 3 total",
  );
  await expect(page.locator(".session-claim[open]")).toHaveCount(1);
  const firstSummary = claims.nth(0).locator("summary");
  await expect(firstSummary).toHaveAccessibleName(
    "Fact 1 of 3 /pir/process_name pending",
  );
  await firstSummary.focus();
  await firstSummary.press("Space");
  await expect(claims.nth(0)).not.toHaveAttribute("open");
  await firstSummary.press("Enter");
  await claims.nth(0).getByRole("textbox").fill("Unfinished note retained.");
  await page.getByRole("button", { name: "Collapse all facts" }).click();
  await expect(page.locator(".session-claim[open]")).toHaveCount(0);
  await page.getByRole("button", { name: "Next unreviewed fact" }).click();
  await expect(firstSummary).toBeFocused();
  await expect(claims.nth(0).getByRole("textbox")).toHaveValue(
    "Unfinished note retained.",
  );
  // A decision neither hides the evidence nor moves the user's focus.
  await claims
    .nth(0)
    .getByRole("button", { name: "Accept fact" })
    .press("Enter");
  await expect(claims.nth(0)).toHaveAttribute("open");
  await expect(
    claims.nth(0).getByRole("button", { name: "Accept fact" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Next unreviewed fact" }).click();
  await expect(claims.nth(1).locator("summary")).toBeFocused();
  await claims.nth(1).getByRole("textbox").fill("Need a revised question.");
  await claims.nth(1).getByRole("button", { name: "Reject fact" }).click();
  await page.getByRole("button", { name: "Next unreviewed fact" }).click();
  await expect(claims.nth(2).locator("summary")).toBeFocused();
  await claims.nth(2).getByRole("textbox").fill("Keep diagram unresolved.");
  await claims.nth(2).getByRole("button", { name: "Keep unresolved" }).click();
  await expect(progress).toHaveText(
    "1 accepted · 0 unreviewed · 1 rejected · 1 unresolved · 3 total",
  );
  await expect(
    page.getByRole("button", { name: "Next unreviewed fact" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Collapse all facts" }).click();
  await page.getByRole("button", { name: "Apply reviewed candidate" }).click();
  await expect(page.getByRole("alert")).toContainText("Rejected or unresolved");
  const partialDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save session", exact: true }).click();
  const partial = JSON.parse(
    (await downloaded(await partialDownload)).toString(),
  );
  expect(partial.process.pir.process_name).toBe("");
  expect(partial.candidates[0].reviews).toHaveLength(3);
  await page.reload();
  await page
    .getByLabel("Open saved session")
    .setInputFiles(upload("partial.json", partial));
  await page.getByRole("button", { name: "Open imported copy" }).click();
  await page.getByRole("button", { name: "03 Evidence review" }).click();
  await expect(progress).toHaveText(
    "1 accepted · 0 unreviewed · 1 rejected · 1 unresolved · 3 total",
  );
  await expect(claims.nth(1).locator("summary")).toContainText("rejected");
  await expect(claims.nth(2).locator("summary")).toContainText("unresolved");
  await expect(page.locator(".session-claim[open]")).toHaveCount(1);
  await page.getByRole("button", { name: "Expand all facts" }).click();
  await expect(page.locator(".session-claim[open]")).toHaveCount(3);
  await expect(claims.nth(1)).toContainText(
    "Finance reviews requests over $5,000.",
  );
  await expect(claims.nth(1)).toContainText("I think it is $2,500");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () =>
    (
      await (window as any).axe.run(
        document.querySelector(".session-workspace"),
        {
          runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
        },
      )
    ).violations.map((v: any) => ({
      id: v.id,
      nodes: v.nodes.map((n: any) => n.target),
    })),
  );
  expect(violations).toEqual([]);
  await page.getByLabel("Reviewer name or role").fill("Test analyst");
  for (let i = 0; i < 3; i++) {
    await claims
      .nth(i)
      .getByRole("textbox")
      .fill("Illustrative test review: retain questions and confirm source.");
    await claims.nth(i).getByRole("button", { name: "Accept fact" }).click();
  }
  await page.getByRole("button", { name: "Apply reviewed candidate" }).click();
  await expect(
    page.getByRole("heading", { name: "Process & diagram", exact: true }),
  ).toBeFocused();
  await expect(page.locator(".intake-workbench svg").first()).toBeVisible();
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save session", exact: true }).click();
  const snapshot = JSON.parse((await downloaded(await saved)).toString());
  expect(snapshot.process.pir.process_id).toBe(result.bundle.pir.process_id);
  expect(snapshot.history).toHaveLength(1);
  expect(snapshot.candidates[0].reviews).toHaveLength(3);
  expect(snapshot.revisions[0].segments).toHaveLength(6);
  const bundle = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download compatible process bundle" })
    .click();
  expect(JSON.parse((await downloaded(await bundle)).toString()).format).toBe(
    "bpmn-process-bundle",
  );
  await page.reload();
  await page
    .getByLabel("Open saved session")
    .setInputFiles(upload("process-session.json", snapshot));
  await page.getByRole("button", { name: "Open imported copy" }).click();
  await page.getByRole("button", { name: "03 Evidence review" }).click();
  await expect(page.locator(".session-candidate")).toContainText(
    "Test analyst",
  );
  await expect(
    page.getByRole("button", { name: "Apply reviewed candidate" }),
  ).toBeDisabled();
});

test("manual and automatic checkpoints stay bounded, and Back/Forward retains source", async ({
  page,
}) => {
  await page.goto("intake");
  await page.getByRole("link", { name: /Have a meeting transcript/ }).click();
  await page.getByRole("button", { name: "02 Activations" }).click();
  await page.getByText("Configure keyword activations").click();
  await page.getByLabel("Activation mode").selectOption("auto-draft");
  await page
    .getByLabel("Allowed speaker label for automatic queuing")
    .fill("Alex");
  await page.getByRole("button", { name: "01 Sources" }).click();
  await page
    .getByLabel("Paste transcript")
    .fill(
      "00:00:01 Alex: process capture checkpoint\n00:00:20 Alex: process capture checkpoint",
    );
  await page.getByRole("button", { name: "Add transcript revision" }).click();
  await page.getByRole("button", { name: "02 Activations" }).click();
  await expect(page.locator(".session-activation")).toHaveCount(1);
  await expect(page.locator(".session-activation")).toContainText("queued");
  await page.getByRole("button", { name: "Cancel activation" }).click();
  await page.getByRole("button", { name: "Create fresh retry" }).click();
  await expect(page.locator(".session-activation")).toHaveCount(2);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Start with what you know." }),
  ).toBeVisible();
  await page.goForward();
  await expect(
    page.getByRole("heading", { name: "Retained source passages" }),
  ).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "00:00:20 Alex",
  );
});

test("file validation preserves the current session and source text remains inert", async ({
  page,
}) => {
  await workshop(page);
  await page.getByLabel("Import transcript file").setInputFiles({
    name: "binary.txt",
    mimeType: "text/plain",
    buffer: Buffer.from([0xff, 0xfe, 0x00]),
  });
  await expect(page.getByRole("alert")).toContainText("UTF-8");
  await page.getByLabel("Import transcript file").setInputFiles({
    name: "export.vtt",
    mimeType: "text/vtt",
    buffer: Buffer.from(
      "WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n<v Alex><img src=x onerror=alert(1)></v>\n",
    ),
  });
  await expect(page.locator(".session-source")).toContainText(
    "<img src=x onerror=alert(1)>",
  );
  await expect(page.locator(".session-source img")).toHaveCount(0);
  await expect(
    page.getByLabel("Source revision").locator("option"),
  ).toHaveCount(2);
  await page
    .getByLabel("Open saved session")
    .setInputFiles(
      upload("unknown.json", { format: "unsupported", version: 999 }),
    );
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByLabel("Source revision").locator("option"),
  ).toHaveCount(2);
});

for (const theme of ["light", "dark"])
  test(`320px ${theme} session controls remain usable without browser storage`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ colorScheme: theme as "light" | "dark" });
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new Error("Storage unavailable");
        },
      });
    });
    await workshop(page);
    if (theme === "dark")
      await page.getByRole("button", { name: "Light theme (click to switch to dark)" }).click();
    await expect(page.locator("html")).toHaveClass(
      theme === "dark" ? /dark/ : /^(?!.*dark)/,
    );
    for (const name of ["02 Activations", "03 Evidence review", "01 Sources"]) {
      await page.getByRole("button", { name }).click();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBe(0);
      await page.addScriptTag({ content: axe.source });
      const violations = await page.evaluate(async () =>
        (
          await (window as any).axe.run(
            document.querySelector(".session-workspace"),
            { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
          )
        ).violations.map((v: any) => ({
          id: v.id,
          nodes: v.nodes.map((n: any) => n.target),
        })),
      );
      expect(violations).toEqual([]);
    }
    const saved = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Save session", exact: true })
      .click();
    expect(
      JSON.parse((await downloaded(await saved)).toString()).revisions,
    ).toHaveLength(1);
  });

test("new-session preview keeps the current session recoverable", async ({
  page,
}) => {
  await workshop(page);
  await page.getByRole("button", { name: "Start a new session" }).click();
  await page.getByRole("button", { name: "Keep current session" }).click();
  await expect(
    page.getByLabel("Source revision").locator("option"),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Start a new session" }).click();
  await page.getByRole("button", { name: "Open imported copy" }).click();
  await expect(page.getByLabel("Source revision")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Return to previous in-memory session" })
    .click();
  await expect(
    page.getByLabel("Source revision").locator("option"),
  ).toHaveCount(1);
});
