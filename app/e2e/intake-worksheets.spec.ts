import axe from "axe-core";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { CONTEXT_PACK_FILENAME, SKILLS, SUITE_DOWNLOAD_FILENAME } from "../src/data/skills-registry";
import type { ProcessBundle } from "../src/lib/process-bundle";

const sheets = [
  ["Interview prompt", "elicitation-interviews", "process-capture-interview-prompt.md"],
  ["Readiness checklist", "visual-process-modeling", "diagram-readiness-checklist.md"],
  ["Open questions", "elicitation-interviews", "ambiguity-open-questions-template.md"],
  ["Diagram type picker", "visual-process-modeling", "mermaid-diagram-type-picker-prompt.md"],
];

async function download(control: Locator, filename: string) {
  const pending = control.page().waitForEvent("download");
  await control.click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe(filename);
  return readFileSync(await file.path());
}

async function bundle(page: Page): Promise<ProcessBundle> {
  const bytes = await download(page.getByRole("button", { name: "Save process bundle" }), "process-bundle.json");
  return JSON.parse(bytes.toString("utf8"));
}

async function openSheets(page: Page) {
  await page.getByRole("button", { name: "Worksheets", exact: true }).click();
  return page.getByRole("region", { name: "Process worksheets" });
}

test("mobile worksheet downloads and the agent ZIP match the four canonical references", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("intake");
  const panel = await openSheets(page);
  const references = new Map<string, Buffer>();
  for (const [title, skill, file] of sheets) {
    const choice = panel.getByRole("button", { name: title, exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const path = `skills/okhp3-${skill}/references/${file}`;
    const source = readFileSync(new URL(`../../${path}`, import.meta.url));
    const markdown = await download(panel.getByRole("link", { name: "Worksheet (.md)" }), file);
    expect(markdown.equals(source), path).toBe(true);
    references.set(`.agents/${path}`, source);
  }
  const pdf = await download(panel.getByRole("link", { name: "Fillable workbook (.pdf)" }), "process-worksheets.pdf");
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.equals(readFileSync(new URL("../public/process-worksheets.pdf", import.meta.url)))).toBe(true);

  await page.getByRole("button", { name: "03 Agent handoff" }).click();
  const files = unzipSync(await download(page.getByRole("button", { name: "Download agent handoff" }), "process-handoff.zip"));
  const instructions = strFromU8(files["HANDOFF.md"]);
  for (const [path, source] of references) {
    expect(instructions).toContain(path);
    expect(source.equals(files[path]), path).toBe(true);
  }
});

test("only added interview notes and disputed questions travel with the brief", async ({ page }) => {
  await page.goto("intake");
  await page.getByRole("button", { name: "Use purchase starter" }).click();
  const original = await bundle(page);
  const panel = await openSheets(page);
  const add = panel.getByRole("button", { name: "Add to brief" });
  const account = "E1 records a request. E2 records a reply.";
  await panel.getByLabel("Case alias and interviewee role").fill("Case A / Requester");
  await panel.getByLabel("Events and evidence IDs").fill(account);
  await page.getByRole("button", { name: "02 People & steps" }).click();
  await expect(panel.getByLabel("Events and evidence IDs")).toHaveValue(account);
  expect(await bundle(page)).toEqual(original);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(account);
  await add.click();
  await expect(add).toBeDisabled();

  await panel.getByRole("button", { name: "Open questions" }).click();
  const gap = "Q1 Who monitored the request before the reply?";
  const action = "The shift lead will check the assignment log tomorrow.";
  await panel.getByLabel("Question ID and question").fill(gap);
  await panel.getByLabel("Question status").selectOption("Disputed");
  await panel.getByLabel("Evidence, impact and next check").fill(action);
  expect((await bundle(page)).pir.open_questions).toEqual(original.pir.open_questions);
  await add.click();
  const updated = await bundle(page);
  const disputed = `[Disputed] ${gap}`;
  expect(updated.pir.open_questions).toEqual([...original.pir.open_questions, disputed]);
  expect(updated.pir.steps).toEqual(original.pir.steps);
  for (const text of [original.scope.evidence, "Case A / Requester", account, disputed, action]) {
    expect(updated.scope.evidence).toContain(text);
  }

  await panel.getByLabel("Question ID and question").fill("Q2 Unsubmitted question");
  await page.getByRole("button", { name: "Start a new brief" }).click();
  const fresh = await openSheets(page);
  await fresh.getByRole("button", { name: "Open questions" }).click();
  await expect(fresh.getByLabel("Question ID and question")).toHaveValue("");
  const empty = await bundle(page);
  expect(empty.pir.open_questions).toEqual([]);
  expect(empty.scope.evidence).toBe("");
});

test("a checked message view can be recorded without replacing imported BPMN or granting approval", async ({ page }) => {
  await page.goto("intake");
  await page.getByRole("button", { name: "Use purchase starter" }).click();
  const input = await bundle(page);
  input.diagram = {
    source: 'process-map\nstart s "Received"\ntask:user a "Review"\nend e "Reply"\ns --> a --> e',
    provenance: "Earlier drawing",
  };
  input.scope.evidence = "E1 Request log. E2 Reply log.";
  input.pir.validation = { completeness_score: 80, ready_for_narrative: true };
  input.review = { status: "review-recorded", reviewer: "Reviewer", notes: "Earlier review" };
  await page.getByRole("button", { name: "04 Review result" }).click();
  await page.getByLabel("Import process result").setInputFiles({
    name: "process-bundle.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(input)),
  });
  await page.getByRole("button", { name: "Apply imported copy" }).click();
  const panel = await openSheets(page);
  await panel.getByRole("button", { name: "Readiness checklist" }).click();
  const question = "Which messages passed between the requester and reviewer?";
  await panel.getByLabel(/question and scope/).fill(question);
  await expect(panel.getByText("Hold", { exact: true })).toBeVisible();
  const view = panel.getByLabel("What should the reader see?");
  await view.selectOption({ label: "Messages in order" });
  const results = panel.locator("fieldset").getByRole("combobox");
  const refs = panel.getByRole("textbox", { name: /^Reference for / });
  await expect(results).toHaveCount(10);
  for (let i = 0; i < 10; i++) {
    await results.nth(i).selectOption("Yes");
    if (i !== 9) await refs.nth(i).fill("E1, E2");
  }
  await expect(panel.getByText("Hold", { exact: true })).toBeVisible();
  await refs.last().fill("E1, E2");
  const confirm = panel.getByRole("checkbox", { name: /I checked these answers/ });
  await confirm.check();
  await panel.getByRole("button", { name: "Continue to diagram type picker" }).click();
  await expect(panel.getByLabel(/question and scope/)).toHaveValue(question);
  await expect(panel.getByText("Draft for review · Sequence diagram")).toBeVisible();
  await view.selectOption({ label: "An unresolved claim" });
  await expect(panel.getByText("Hold · Evidence table")).toBeVisible();
  await panel.getByRole("button", {name: "Review readiness checks"}).click();
  await expect(panel.getByText("Hold", { exact: true })).toBeVisible();
  await expect(confirm).toBeDisabled();
  await view.selectOption({ label: "Messages in order" });
  await expect(confirm).not.toBeChecked();
  await confirm.check();
  await panel.getByLabel(/question and scope/).fill(question + " Revised");
  await expect(confirm).not.toBeChecked();
  await panel.getByLabel(/question and scope/).fill(question);
  await confirm.check();
  await panel.getByRole("button", { name: "Continue to diagram type picker" }).click();
  await expect(panel.getByText("Draft for review · Sequence diagram")).toBeVisible();
  expect(await bundle(page)).toEqual(input);
  await panel.getByRole("button", { name: "Add to brief" }).click();
  await panel.getByRole("button", {name: "Review readiness checks"}).click();
  await expect(confirm).not.toBeChecked();
  await expect(confirm).toBeDisabled();
  await expect(panel.getByLabel(/question and scope/)).toHaveValue("");
  await expect(panel.getByRole("button", {name: "Add to brief"})).toBeDisabled();
  const updated = await bundle(page);
  expect(updated.scope.evidence).toContain(question);
  expect(updated.scope.evidence).toContain("Sequence diagram");
  expect(updated.diagram).toEqual(input.diagram);
  expect(updated.review.status).toBe("not-reviewed");
  expect(updated.pir.validation).toEqual({ completeness_score: null, ready_for_narrative: null });
});

test("light and dark worksheet controls have accessible labels and contrast", async ({ page }) => {
  await page.goto("intake");
  const panel = await openSheets(page);
  await page.addScriptTag({ content: axe.source });
  await page.addStyleTag({ content: "* { transition: none !important; }" });
  for (const dark of [false, true]) {
    await page.evaluate(dark => document.documentElement.classList.toggle("dark", dark), dark);
    for (const [title] of sheets) {
      await panel.getByRole("button", { name: title, exact: true }).click();
      const problems = await panel.evaluate(async node => {
        const result = await (window as any).axe.run(node, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        });
        return result.violations.map((v: any) => [v.id, v.nodes.map((n: any) => n.target)]);
      });
      expect(problems, title).toEqual([]);
    }
  }
});

test("the suite and context ZIPs hold every canonical file, unchanged", async ({ page }) => {
  const sources = (paths: string[]) => paths.map((path): [string, Buffer] => [path, readFileSync(new URL(`../../${path}`, import.meta.url))]);
  const context = readdirSync(new URL("../../context", import.meta.url)).filter((file) => file.endsWith(".md")).map((file) => `context/${file}`);
  const skills = SKILLS.map(({ id }) => `skills/${id}/SKILL.md`);
  const references = sheets.map(([, skill, file]) => `skills/okhp3-${skill}/references/${file}`);
  expect([skills.length, context.length]).toEqual([15, 9]);

  await page.goto("skills");
  const suite = unzipSync(await download(page.getByRole("button", { name: "Download the Suite", exact: true }), SUITE_DOWNLOAD_FILENAME));
  expect(Object.keys(suite).sort()).toEqual(["README.md", "pns-template.yaml", ...skills, ...references, ...context].sort());
  for (const [path, source] of sources([...skills, ...references, ...context])) expect(source.equals(suite[path]), path).toBe(true);
  expect(strFromU8(suite["pns-template.yaml"])).toContain("process_id");

  const pack = unzipSync(await download(page.getByRole("button", { name: "Download context/ Template Pack" }), CONTEXT_PACK_FILENAME));
  expect(Object.keys(pack).sort()).toEqual(["README.md", ...context.map((path) => path.slice("context/".length))].sort());
  for (const [path, source] of sources(context)) expect(source.equals(pack[path.slice("context/".length)]), path).toBe(true);
});

test("the skill suite includes real worksheet files and refuses a missing worksheet", async ({ page }) => {
  await page.goto("skills");
  const suite = page.getByRole("button", { name: "Download the Suite", exact: true });
  const starter = unzipSync(await download(page.getByRole("button", { name: "Download Starter Pack" }), "bp-skill-starter-pack.zip"));
  const archive = unzipSync(await download(suite, "bp-skill-suite-v0.4.zip"));
  for (const [, skill, file] of sheets) {
    const path = `skills/okhp3-${skill}/references/${file}`;
    expect(readFileSync(new URL(`../../${path}`, import.meta.url)).equals(archive[path])).toBe(true);
    expect(starter[`worksheets/${file}`]).toEqual(archive[path]);
  }
  await page.route("**/references/diagram-readiness-checklist.md", route => route.fulfill({ status: 404 }));
  const downloads: string[] = [];
  page.on("download", item => downloads.push(item.suggestedFilename()));
  await suite.click();
  await expect(page.getByRole("alert")).toContainText("required file");
  expect(downloads).toEqual([]);
  await page.unroute("**/references/diagram-readiness-checklist.md");
  await page.route("**/okhp3-elicitation-interviews/SKILL.md", route => route.fulfill({ status: 404 }));
  await suite.click();
  await expect(suite).toBeEnabled();
  await expect(page.getByRole("alert")).toContainText("required file");
  expect(downloads).toEqual([]);
});

test("an oversized interview entry remains editable and leaves the brief intact", async ({page}) => {
  await page.goto("intake");
  await page.getByRole("button", { name: "Use purchase starter" }).click();
  const previous = await bundle(page);
  const panel = await openSheets(page);
  await panel.getByLabel("Case alias and interviewee role").fill("Case B / Operator");
  const notes = panel.getByLabel("Events and evidence IDs");
  await notes.fill("x".repeat(10_000));
  await panel.getByRole("button", {name:"Add to brief"}).click();
  await expect(panel.getByRole("status")).toContainText("entries are still here");
  await expect(notes).toHaveValue("x".repeat(10_000));
  expect(await bundle(page)).toEqual(previous);
});

test("a pending source preview cannot replace later worksheet notes", async ({ page }) => {
  await page.goto("intake");
  await page.getByRole("button", { name: "04 Review result" }).click();
  const source = { name: "view.mmd", mimeType: "text/plain", buffer: Buffer.from('process-map\nstart s\nend e\ns --> e') };
  const picker = page.getByLabel("Import process result");
  await picker.setInputFiles(source);
  const apply = page.getByRole("button", {name: "Apply imported copy"});
  await expect(apply).toBeVisible();
  const panel = await openSheets(page);
  await panel.getByLabel("Case alias and interviewee role").fill("Case C / Reporter");
  await panel.getByLabel("Events and evidence IDs").fill("E3 Added after preview");
  await panel.getByRole("button", {name: "Add to brief"}).click();
  await expect(apply).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText("Select the file again");
  await picker.setInputFiles(source);
  await apply.click();
  const updated = await bundle(page);
  expect(updated.diagram.source).toBe(source.buffer.toString());
  expect(updated.scope.evidence).toContain("E3 Added after preview");
});

test("a status update keeps the original evidence and blocks a conflicting ID", async ({page}) => {
  await page.goto("intake");
  const panel = await openSheets(page);
  await panel.getByRole("button", { name: "Open questions" }).click();
  const field = panel.getByLabel("Question ID and question");
  const add = panel.getByRole("button", { name: "Add to brief" });
  const question = "Q7 Who monitors the ticket?";
  for (const status of ["Open", "Disputed", "Disputed"]) {
    await field.fill(question);
    await panel.getByLabel("Question status").selectOption(status);
    await panel.getByLabel("Evidence, impact and next check").fill("Evidence for " + status);
    await add.click();
    await expect(field).toHaveValue("");
  }
  const saved = await bundle(page);
  expect(saved.pir.open_questions).toEqual(["[Disputed] " + question]);
  expect(saved.scope.evidence).toContain("Evidence for Open");
  expect(saved.scope.evidence).toContain("Evidence for Disputed");
  await field.fill("Q7 Who closes it?");
  await add.click();
  await expect(panel.getByRole("status")).toContainText("Check the existing question");
  await expect(field).toHaveValue("Q7 Who closes it?");
  expect(await bundle(page)).toEqual(saved);
});

test("a reviewer must enter a new review after worksheet evidence changes", async ({page}) => {
  await page.goto("intake");
  await page.getByRole("button", { name: "Use purchase starter" }).click();
  await page.getByRole("button", { name: "04 Review result" }).click();
  await page.getByLabel("Import process result").setInputFiles({
    name: "diagram.mmd",
    mimeType: "text/plain",
    buffer: Buffer.from('process-map\nstart s "Received"\ntask:user t "Review"\nend e "Done"\ns --> t --> e'),
  });
  await page.getByRole("button", { name: "Apply imported copy" }).click();
  await page.getByText("Record a stakeholder review", { exact: true }).click();
  const reviewer = page.getByLabel("Reviewer (role or name)");
  const notes = page.getByLabel("Review notes and evidence");
  const record = page.getByRole("button", { name: "Record review", exact: true });
  await reviewer.fill("Intake lead");
  await notes.fill("Reviewed E1.");
  await record.click();
  expect((await bundle(page)).review.notes).toBe("Reviewed E1.");
  const panel = await openSheets(page);
  await panel.getByLabel("Case alias and interviewee role").fill("A / Desk");
  await panel.getByLabel("Events and evidence IDs").fill("E2 shows a second handoff.");
  await panel.getByRole("button", { name: "Add to brief" }).click();
  const changed = await bundle(page);
  expect(changed.scope.evidence).toContain("E2 shows a second handoff.");
  expect(changed.review.status).toBe("not-reviewed");
  await expect(reviewer).toHaveValue("");
  await expect(notes).toHaveValue("");
  await expect(record).toBeDisabled();
});

test("the starter pack and individual skill refuse app HTML and can retry", async ({ page }) => {
  const downloads: string[] = [];
  page.on("download", (file) => downloads.push(file.suggestedFilename()));
  for (const [path, label, broken, filename] of [
    ["skills", "Download Starter Pack", "**/context/organization-profile.md", "bp-skill-starter-pack.zip"],
    ["skills/okhp3-elicitation-interviews", "Download SKILL.md", "**/okhp3-elicitation-interviews/SKILL.md", "SKILL.md"],
  ]) {
    await page.goto(path);
    const button = page.getByRole("button", { name: label, exact: true });
    await page.route(broken, route => route.fulfill({status: 200, contentType: "text/html", body: "<html>App shell</html>"}));
    const count = downloads.length;
    await button.click();
    await expect(page.getByRole("alert")).toContainText("could not be downloaded");
    expect(downloads).toHaveLength(count);
    await page.unroute(broken);
    const file = await download(button, filename);
    const content = filename === "SKILL.md" ? file : unzipSync(file)["skills/okhp3-process-intake-and-scope/SKILL.md"];
    expect(strFromU8(content)).toContain("name: okhp3-");
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
});

test("individual worksheets match their sources and use the handoff installation paths", async ({page}) => {
  for (const [title, skill, file] of sheets) {
    const id = "okhp3-" + skill;
    await page.goto("skills/" + id);
    const link = page.getByRole("region", { name: "Process worksheets" }).getByRole("link", {name:title+" (.md)"});
    const source = readFileSync(new URL(`../../skills/${id}/references/${file}`, import.meta.url));
    expect(source.equals(await download(link, file))).toBe(true);
    // The command copies the whole skill folder, so the worksheet lands in dir/id/references/.
    for (const [label, dir] of [["OpenAI Codex",".agents/skills"],["Claude Code",".claude/skills"],["GitHub Copilot",".github/skills"]]) {
      await page.getByRole("button", { name: label, exact: true }).click();
      const code = page.locator("pre").filter({hasText:"curl -fsSL"});
      await expect(code).toContainText("tar -xz -C " + dir + " --strip-components=2 mermaid-diagram-bpmn-main/skills/" + id);
    }
  }
});
