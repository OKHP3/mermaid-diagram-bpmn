/**
 * The skill-outputs eval's check: it calls a skill's own script the way the skill does, on a small input.
 *
 * An input is one of
 *   "path.yaml"                          the parsed file
 *   { file, pick, set }                  the parsed file, or the part under `pick`, with some fields replaced
 *   { text: "path" }                     the file as text
 *   { options: { name: input } }         an object of inputs
 *   { folder: { name: "path" } }         a new folder with these files. "validated" stands for a validation report on them
 *
 * A poor input has to be answered with the finding that the fixture names. Any other complaint is not a pass.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseYaml } from './parse-yaml-minimal.mjs';
import { scoreOutput } from '../score-output-completeness.mjs';

/** Replaces the value at a path such as "decisions.0.rules". Null removes it. */
function put(target, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const parent = keys.reduce((at, key) => at?.[key], target);
  if (parent === null || typeof parent !== 'object' || !(last in parent)) {
    // A fixture that changes nothing would test nothing.
    if (!(parent && typeof parent === 'object' && value !== null && keys.length === 0)) throw new Error(`Nothing to replace at "${path}"`);
  }
  if (value === null) delete parent[last];
  else parent[last] = value;
}

export async function runSkillScript(root, fixture) {
  const folders = [];
  const text = (path) => readFileSync(join(root, path), 'utf8');
  const load = async (name) => import(pathToFileURL(join(root, 'skills', name)).href);
  const resolveInput = async (input) => {
    if (typeof input === 'string') return parseYaml(text(input));
    if (input.text) return text(input.text);
    if (input.options) {
      return Object.fromEntries(await Promise.all(Object.entries(input.options).map(async ([key, value]) => [key, await resolveInput(value)])));
    }
    if (input.folder) {
      const folder = mkdtempSync(join(tmpdir(), 'skill-eval-'));
      folders.push(folder);
      for (const [name, path] of Object.entries(input.folder)) if (path !== 'validated') writeFileSync(join(folder, name), text(path));
      if (input.folder['validation-report.yaml'] === 'validated') {
        const { fileHash } = await load('okhp3-publication-handoff-packaging/scripts/file-hash.mjs');
        const hash = (name) => fileHash(readFileSync(join(folder, name), 'utf8'));
        writeFileSync(join(folder, 'validation-report.yaml'),
          `ready_for_publication: true\ninput_hashes:\n  pir: "${hash('pir.yaml')}"\n  pns: "${hash('pns.yaml')}"\n  bpmn: "${hash('bpmn-beta.mmd')}"\n`);
      }
      return folder;
    }
    const document = parseYaml(text(input.file));
    const value = input.pick ? document[input.pick] : document;
    for (const [path, replacement] of Object.entries(input.set ?? {})) put(value, path, replacement);
    return value;
  };

  try {
    const module = await load(`${fixture.skill}/scripts/${fixture.script}`);
    const inputs = await Promise.all(fixture.inputs.map(resolveInput));
    const result = module[fixture.fn](...inputs);
    const said = (entries = []) => entries.map((entry) => (typeof entry === 'string' ? entry : `${entry.ruleId ?? ''} ${entry.message ?? JSON.stringify(entry)}`));
    const errors = said(result.errors);
    const warnings = said(result.warnings);
    if (fixture.expected === 'fail') {
      const found = [...errors, ...warnings].some((line) => line.includes(fixture.finding));
      if (!found) throw new Error(`"${fixture.finding}" was not reported. Reported: ${[...errors, ...warnings].join(' | ') || 'nothing'}`);
      return { valid: false, errors, warnings };
    }
    const { output } = fixture;
    if (output && !errors.length) {
      const raw = output.input === undefined ? result[output.from] : inputs[output.input];
      const { score, missing } = scoreOutput(output.as, output.render ? module[output.render](raw) : raw);
      if (score < output.min) errors.push(`${output.as} is ${score} complete, under ${output.min}. Missing: ${missing.join(', ')}`);
    }
    return { valid: result.valid && !errors.length, errors, warnings };
  } finally {
    for (const folder of folders) rmSync(folder, { recursive: true, force: true });
  }
}
