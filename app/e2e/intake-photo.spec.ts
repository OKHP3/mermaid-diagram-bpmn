import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { expect, test, type Page } from "@playwright/test";
import type { ProcessBundle } from "../src/lib/process-bundle";

async function sketch(page: Page) {
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 100;
    const pen = canvas.getContext("2d")!;
    pen.font = "24px sans-serif";
    pen.fillText("Request → Review → ?", 30, 55);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return {
    name: "private-workshop.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  };
}

async function downloadBundle(page: Page): Promise<ProcessBundle> {
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save process bundle" }).click();
  return JSON.parse(readFileSync(await (await file).path(), "utf8"));
}

test("only explicitly added notes and open questions enter the brief", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("intake");
  await page.getByRole("button", { name: "Use purchase starter" }).click();
  const original = await downloadBundle(page);
  const stored = () => page.evaluate(() => JSON.stringify(localStorage));
  const before = await stored();
  await page.getByText("Use a photo or sketch", { exact: true }).click();
  const file = await sketch(page);
  await page.getByLabel("Photo or sketch", { exact: true }).setInputFiles(file);
  const preview = page.getByAltText("Local process reference");
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("naturalWidth", 720);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const label = "Board A";
  const notes = "A line connects Request to Review.";
  const questions = ["Where does the last arrow lead?", "Who checks the request?"];
  await page.getByLabel("Source label").fill(label);
  await page.getByLabel("Visible steps and connections").fill(notes);
  await page.getByLabel("Questions to resolve").fill(questions.join("\n"));
  expect(await downloadBundle(page)).toEqual(original);
  expect(await stored()).toBe(before);

  await page.getByRole("button", { name: "Add notes to brief" }).click();
  const updated = await downloadBundle(page);
  expect(updated.scope.evidence).toContain(original.scope.evidence);
  expect(updated.scope.evidence).toContain(label);
  expect(updated.scope.evidence).toContain(notes);
  expect(updated.pir.steps).toEqual(original.pir.steps);
  expect(updated.pir.open_questions).toEqual([
    ...original.pir.open_questions,
    ...questions.map((question) => expect.stringContaining(question)),
  ]);
  for (const question of updated.pir.open_questions.slice(-2)) {
    expect(question).toContain(label);
  }
  for (const text of [await stored(), JSON.stringify(updated)]) {
    expect(text).toContain(notes);
    expect(text).not.toContain(file.name);
    expect(text).not.toContain(file.buffer.toString("base64"));
    expect(text).not.toMatch(/data:image\/|blob:/);
  }
});

test("invalid input, preview removal and a new brief leave no stale image", async ({ page }) => {
  await page.goto("intake");
  await page.getByText("Use a photo or sketch", { exact: true }).click();
  const input = page.getByLabel("Photo or sketch", { exact: true });
  const preview = page.getByAltText("Local process reference");
  await input.setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("Invalid PNG"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(preview).toHaveCount(0);
  const file = await sketch(page);
  await input.setInputFiles(file);
  await expect(preview).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Remove preview" }).click();
  await expect(preview).toHaveCount(0);
  await input.setInputFiles(file);
  await expect(preview).toBeVisible();
  await page.getByRole("button", { name: "Start a new brief" }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByLabel("What is this brief based on?")).toHaveValue("");
});

test("a role interview from the downloaded ZIP keeps the sketch question and its source", async ({
  page, browserName,
}, testInfo) => {
  await page.goto("intake");
  await page.getByRole("button", { name: "Use purchase starter" }).click();
  await page.getByText("Use a photo or sketch", { exact: true }).click();
  const file = await sketch(page);
  await page.getByLabel("Photo or sketch", { exact: true }).setInputFiles(file);
  await expect(page.getByAltText("Local process reference")).toBeVisible();
  await page.getByLabel("Source label").fill("Board B");
  await page.getByLabel("Visible steps and connections").fill("Request points to Review.");
  await page.getByLabel("Questions to resolve").fill("Who handles a return?");
  await page.getByRole("button", { name: "Add notes to brief" }).click();
  await page.getByRole("navigation", { name: "Guided intake steps" })
    .getByRole("button", { name: /Agent handoff/ }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download agent handoff" }).click();
  const files = unzipSync(readFileSync(await (await pending).path()));
  const skill = ".agents/skills/okhp3-elicitation-interviews";
  expect(strFromU8(files["scope-statement.md"])).toContain("Request points to Review.");
  expect(files[".agents/skills/okhp3-process-intake-and-scope/references/visual-intake.md"]).toBeTruthy();
  for (const [name, bytes] of Object.entries(files)) {
    expect(name).not.toMatch(/(^\/|\.\.|:|\\)/);
    expect(name).not.toContain(file.name);
    expect(Buffer.from(bytes).includes(file.buffer)).toBe(false);
    expect(strFromU8(bytes)).not.toContain(file.name);
    if (browserName === "chromium") {
      const target = join(testInfo.outputPath("role-plan"), name);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    }
  }
  if (browserName === "chromium") {
    const plan = spawnSync(process.execPath, [
      `${skill}/scripts/generate-question-plan.mjs`, "pir.yaml", "--role", "role-manager",
    ], { cwd: testInfo.outputPath("role-plan"), encoding: "utf8" });
    expect(plan.status, plan.stderr).toBe(0);
    expect(plan.stdout).toMatch(/Optional follow-up: .*authority at the time/);
    expect(plan.stdout).toContain("step-review");
    expect(plan.stdout).not.toContain("step-submit");
    expect(plan.stdout).toContain("[Board B] Who handles a return?");
  }
});

test("an oversized transcription stays editable and leaves the whole brief unchanged", async ({ page }) => {
  await page.goto("intake");
  await page.getByRole("button", { name: "Use purchase starter" }).click();
  const before = await downloadBundle(page);
  await page.getByText("Use a photo or sketch", { exact: true }).click();
  await page.getByLabel("Source label").fill("Notes C");
  const notes = page.getByLabel("Visible steps and connections");
  await notes.fill("x".repeat(10000));
  await page.getByLabel("Questions to resolve").fill("What is the missing label?");
  await page.getByRole("button", { name: "Add notes to brief" }).click();
  await expect(page.getByRole("alert")).toContainText("Your previous version is unchanged");
  await expect(notes).toHaveValue("x".repeat(10000));
  expect(await downloadBundle(page)).toEqual(before);
  await notes.fill("A line ends at the edge.");
  await page.getByRole("button", { name: "Add notes to brief" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  const after = await downloadBundle(page);
  expect(after.pir.open_questions.at(-1)).toBe("[Notes C] What is the missing label?");
});
