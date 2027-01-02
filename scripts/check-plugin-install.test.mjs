import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PLUGIN_INSTALL_COMMAND } from "../app/src/data/skills-registry.ts";
import { checkTool, difference, expectedSkills, plan } from "./check-plugin-install.mjs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const names = expectedSkills();
const [claude, copilot] = plan();

test("the commands it runs are the ones people are told to type", () => {
  const guide = read("docs/agent-skills-install.md");
  assert.equal(PLUGIN_INSTALL_COMMAND, `/${claude.install[0].join(" ")}`);
  for (const file of [guide, read("README.md")]) assert.ok(file.includes(`\n${PLUGIN_INSTALL_COMMAND}\n`));
  for (const args of copilot.install) assert.ok(guide.includes(`\ncopilot ${args.join(" ")}\n`), args.join(" "));
});

test("a list passes only when it has every skill and no other", () => {
  assert.equal(names.length, 18);
  assert.equal(difference(`Skills (18)  ${names.join(", ")}`), "");
  assert.match(difference(names.slice(1).join("\n")), new RegExp(`^missing ${names[0]}$`));
  assert.match(difference([...names, "okhp3-skill-promotion"].join("\n")), /^not expected okhp3-skill-promotion$/);
});

test("an install that says it worked and loads nothing is broken", () => {
  const calls = [];
  const reply = (output, ok = true) => (command, args) => { calls.push([command, ...args].join(" ")); return { ok, output }; };
  assert.match(checkTool(copilot, reply("Plugin installed successfully.")), /^missing /);
  assert.equal(calls.length, 3);
  assert.equal(checkTool(claude, reply(names.join(" "))), "");
  assert.match(checkTool(claude, reply("no such repository", false)), /"claude plugin install .*" failed: no such repository/);
});
