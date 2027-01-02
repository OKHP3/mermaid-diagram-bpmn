#!/usr/bin/env node
/**
 * Install the process skills from GitHub the way the install guide says, and check which skills arrive.
 *
 * It runs Claude Code and GitHub Copilot CLI with an empty settings folder each, so nothing on this computer changes.
 * Neither needs an account for this. It uses the newest release of both, because that is what people have: an update
 * of theirs can break the command without a change here. "Installed successfully" is not enough, since Copilot CLI
 * says so even when it loads no skill.
 *
 *   node scripts/check-plugin-install.mjs [--attempts N]
 *
 * Exit codes: 0 both tools list exactly the expected skills, 1 one does not.
 * Needs Git, npm and a network connection.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const json = (file) => JSON.parse(readFileSync(join(ROOT, file), "utf8"));
const REPOSITORY = "OKHP3/mermaid-diagram-bpmn";

/** Each tool: its npm package, the documented commands, and the command that lists what was loaded. */
export function plan() {
  const { name: marketplace, plugins: [{ name: plugin }] } = json(".claude-plugin/marketplace.json");
  return [
    {
      tool: "Claude Code", npm: "@anthropic-ai/claude-code", bin: "claude", home: "CLAUDE_CONFIG_DIR",
      install: [["plugin", "install", plugin, "--marketplace", REPOSITORY]],
      list: ["plugin", "details", plugin],
    },
    {
      tool: "Copilot CLI", npm: "@github/copilot", bin: "copilot", home: "COPILOT_HOME",
      install: [["plugin", "marketplace", "add", REPOSITORY], ["plugin", "install", `${plugin}@${marketplace}`]],
      list: ["skill", "list"],
    },
  ];
}

export const expectedSkills = () => json("skills/.claude-plugin/plugin.json").skills.map((path) => path.replace("./", "")).sort();

/** What is missing or extra in a tool's list, or an empty string. */
export function difference(output, expected = expectedSkills()) {
  const found = new Set(output.match(/\bokhp3-[a-z0-9-]+/g) ?? []);
  const missing = expected.filter((name) => !found.has(name));
  const extra = [...found].filter((name) => !expected.includes(name));
  return [missing.length && `missing ${missing.join(", ")}`, extra.length && `not expected ${extra.join(", ")}`].filter(Boolean).join("; ");
}

/** Runs a command in an empty folder, without the tokens of the person or job that runs this check. */
function run(command, args, { cwd, env = {} }) {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/TOKEN|API_KEY|SECRET/i.test(key)));
  const { status, stdout, stderr, error } = spawnSync(command, args, { cwd, env: { ...clean, ...env }, encoding: "utf8", timeout: 300_000, shell: process.platform === "win32" });
  return { ok: status === 0, output: `${stdout ?? ""}${stderr ?? ""}${error ? error.message : ""}`.trim() };
}

/** One tool, from nothing. Returns what went wrong, or an empty string. */
export function checkTool({ npm, bin, home, install, list }, execute = run) {
  const folder = mkdtempSync(join(tmpdir(), "plugin-install-"));
  try {
    const options = { cwd: folder, env: { [home]: join(folder, "home"), CLAUDE_CODE_PLUGIN_PREFER_HTTPS: "1" } };
    const tool = (args) => execute("npx", ["--yes", "--package", `${npm}@latest`, "--", bin, ...args], options);
    for (const args of install) {
      const { ok, output } = tool(args);
      if (!ok) return `"${bin} ${args.join(" ")}" failed: ${output.slice(-500)}`;
    }
    const { ok, output } = tool(list);
    if (!ok) return `"${bin} ${list.join(" ")}" failed: ${output.slice(-500)}`;
    return difference(output);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { attempts: { type: "string", default: "1" } } });
  const attempts = Number(values.attempts);
  if (!Number.isInteger(attempts) || attempts < 1) throw new Error("--attempts needs a whole number of 1 or more");
  let failed = false;
  for (const entry of plan()) {
    let problem;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      problem = checkTool(entry);
      if (!problem) break;
      if (attempt < attempts) await new Promise((done) => setTimeout(done, 15_000));
    }
    if (problem) failed = true;
    console.log(problem ? `BROKEN ${entry.tool}: ${problem}` : `ok ${entry.tool}: ${expectedSkills().length} skills installed from ${REPOSITORY}`);
  }
  process.exitCode = failed ? 1 : 0;
}
