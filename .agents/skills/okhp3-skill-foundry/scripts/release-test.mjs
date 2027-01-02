#!/usr/bin/env node
// Prepares, blinds and scores a release test of Agent Skills. It calls no model
// and no network: the host's own agents write the answers and the grades.
import { createHash, randomBytes, randomInt } from 'node:crypto';
import {
  cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HELP = `Usage:
  release-test.mjs prepare --plan plan.json --out DIR   make one folder per request and setup
  release-test.mjs blind DIR                            copy the answers under random letters
  release-test.mjs tally DIR                            check the grades, write results.json, print tables
  release-test.mjs choice --messages FILE --answers FILE [--json FILE]
                                                        score which skills agents chose

DIR must not exist before prepare, and must be outside any Git repository. Formats: references/release-test.md.
Exit codes: 0 done, 1 the input is incomplete or wrong, 2 wrong usage.`;

const KINDS = ['quality', 'contract'];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
// Left out of the copy that agents read, because they hold the test's answers.
const WITHHELD = new Set(['evals', 'benchmarks', 'workspace', 'tests', '.git', 'node_modules']);

class InputError extends Error {}
const fail = (message) => { throw new InputError(message); };
const check = (condition, message) => { if (!condition) fail(message); };
const sha = (data) => createHash('sha256').update(data).digest('hex');
const write = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
const writeJson = (file, value) => write(file, `${JSON.stringify(value, null, 2)}\n`);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function readJson(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { fail(`Cannot read ${file}`); }
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch (error) { return fail(`${file} is not valid JSON: ${error.message}`); }
}

function listFiles(root, skip = new Set(), prefix = '') {
  const files = [];
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (!prefix && skip.has(entry.name)) continue;
    check(!entry.isSymbolicLink(), `${join(root, path)} is a symbolic link. Replace it with the file itself.`);
    if (entry.isDirectory()) files.push(...listFiles(root, skip, path));
    else files.push(path);
  }
  return files.sort();
}

const hashTree = (root, skip) => sha(listFiles(root, skip)
  .map((path) => `${path}\0${sha(readFileSync(join(root, path)))}`).join('\n'));

// One spelling per path, valid on every system, so that no file can replace the
// prompt, pose as the answer, or vanish as scratch work.
function checkFilePath(id, path) {
  const parts = path.split('/');
  const plain = parts.every((part) => part && part !== '.' && part !== '..' && !/[\\:*?"<>|\u0000-\u001f]|[. ]$/.test(part)
    && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part));
  check(plain, `${id}: ${JSON.stringify(path)} is not a plain relative path such as notes/list.txt.`);
  check(!['prompt.md', 'reply.md'].includes(path.toLowerCase()), `${id}: a file cannot be named prompt.md or reply.md.`);
  check(!['scratch', 'node_modules'].includes(parts[0].toLowerCase()), `${id}: a file cannot be in ${parts[0]}, because graders don't see that folder.`);
}

function checkCases(cases, skills) {
  check(isObject(cases), 'The cases file must map each skill name to a list of cases.');
  const seen = new Set();
  for (const skill of Object.keys(cases)) check(skills.includes(skill), `Cases name ${skill}, which the plan does not list.`);
  for (const skill of skills) {
    const list = cases[skill];
    check(Array.isArray(list) && list.length > 0, `${skill} has no cases.`);
    for (const item of list) {
      check(isObject(item), `${skill}: every case must be an object.`);
      check(ID.test(item.id ?? ''), `${skill}: case id ${JSON.stringify(item.id)} must be lowercase words joined by hyphens.`);
      check(!seen.has(item.id), `Case id ${item.id} is used twice.`);
      seen.add(item.id);
      check(typeof item.prompt === 'string' && item.prompt.trim(), `${item.id} has no prompt.`);
      check(Array.isArray(item.expectations) && item.expectations.length > 0, `${item.id} has no expectations.`);
      const ids = new Set();
      for (const expectation of item.expectations) {
        check(isObject(expectation), `${item.id}: every expectation must be an object.`);
        check(ID.test(expectation.id ?? '') && !ids.has(expectation.id), `${item.id}: expectation id ${JSON.stringify(expectation.id)} is missing, malformed or used twice.`);
        ids.add(expectation.id);
        check(typeof expectation.text === 'string' && expectation.text.trim(), `${item.id}/${expectation.id} has no text.`);
        check(KINDS.includes(expectation.kind), `${item.id}/${expectation.id}: kind must be quality or contract.`);
      }
      check(!ids.has('other'), `${item.id}: "other" is reserved and cannot be an expectation id.`);
      const files = item.files ?? {};
      check(isObject(files) && Object.values(files).every((text) => typeof text === 'string'), `${item.id}: files must map a path to its text.`);
      const paths = Object.keys(files);
      for (const path of paths) checkFilePath(item.id, path);
      const lower = paths.map((path) => path.toLowerCase());
      check(new Set(lower).size === paths.length, `${item.id}: two files differ only in upper and lower case.`);
      check(!lower.some((path) => lower.some((other) => other.startsWith(`${path}/`))), `${item.id}: a path is used as a file and as a folder.`);
    }
  }
}

function prepare(planFile, out) {
  const plan = readJson(planFile);
  const base = dirname(resolve(planFile));
  check(isObject(plan), 'The plan must be an object.');
  for (let folder = dirname(resolve(out)); ; folder = dirname(folder)) {
    check(!existsSync(join(folder, '.git')), `${out} is inside the Git repository ${folder}. Choose a folder outside it.`);
    if (folder === dirname(folder)) break;
  }
  check(!existsSync(out), `${out} already exists. Use a new folder, so that no old answer is counted.`);
  check(Array.isArray(plan.models) && plan.models.length > 0 && plan.models.every((m) => typeof m === 'string' && m), 'The plan needs at least one model name in "models".');
  check(new Set(plan.models).size === plan.models.length, 'A model is listed twice.');
  check(Number.isInteger(plan.runs) && plan.runs > 0, '"runs" must be a whole number above 0.');
  check(Array.isArray(plan.skills) && plan.skills.length > 0, 'The plan needs at least one skill path in "skills".');
  const skills = plan.skills.map((path) => {
    check(typeof path === 'string' && existsSync(join(resolve(base, path), 'SKILL.md')), `${path} has no SKILL.md.`);
    // Installed skills are often links. Copy the files, not the link.
    const root = realpathSync(resolve(base, path));
    const header = readFileSync(join(root, 'SKILL.md'), 'utf8').replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    const version = header.match(/^\s*version:\s*["']?([^"'\s]+)/m)?.[1] ?? null;
    return { name: basename(resolve(base, path)), root, version, sha256: hashTree(root, WITHHELD) };
  });
  const names = skills.map((skill) => skill.name);
  check(new Set(names).size === names.length, 'Two skills have the same folder name.');
  check(typeof plan.cases === 'string', 'The plan needs the path of the cases file in "cases".');
  const casesText = (() => { try { return readFileSync(resolve(base, plan.cases)); } catch { return fail(`Cannot read ${plan.cases}`); } })();
  const cases = readJson(resolve(base, plan.cases));
  checkCases(cases, names);

  const assets = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
  for (const skill of skills) {
    cpSync(skill.root, join(out, 'skills', skill.name), {
      recursive: true,
      filter: (source) => !(dirname(source) === skill.root && WITHHELD.has(basename(source))),
    });
  }
  const tasks = [];
  plan.models.forEach((model) => {
    for (let round = 1; round <= plan.runs; round += 1) {
      for (const withSkill of [true, false]) {
        for (const skill of names) {
          // A random name, so that a path quoted in a reply says nothing to a grader.
          const task = randomBytes(6).toString('hex');
          const folders = cases[skill].map((item) => {
            const folder = join(out, 'run', task, item.id);
            write(join(folder, 'prompt.md'), `${item.prompt.trim()}\n`);
            for (const [path, text] of Object.entries(item.files ?? {})) write(join(folder, path), text);
            return resolve(folder);
          });
          tasks.push({
            task, model, run: round, with_skill: withSkill, skill, folders,
            instructions: resolve(out, 'EXECUTOR.md'),
            skill_to_read: withSkill ? resolve(out, 'skills', skill, 'SKILL.md') : null,
          });
        }
      }
    }
  });
  // Mixed order, so that no setup always runs first.
  for (let i = tasks.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [tasks[i], tasks[j]] = [tasks[j], tasks[i]];
  }
  cpSync(join(assets, 'release-test-executor.md'), join(out, 'EXECUTOR.md'));
  write(join(out, 'private', 'cases.json'), casesText);
  writeJson(join(out, 'private', 'tasks.json'), tasks);
  writeJson(join(out, 'private', 'plan.json'), {
    prepared: new Date().toISOString(), models: plan.models, runs: plan.runs, cases_sha256: sha(casesText),
    skills: skills.map(({ name, version, sha256 }) => ({ name, version, sha256 })),
  });
  const count = Object.values(cases).flat().length;
  console.log(`${tasks.length} agent tasks for ${count} requests are in ${join(out, 'private', 'tasks.json')}.`);
  console.log(`${tasks.reduce((sum, task) => sum + task.folders.length, 0)} replies are expected.`);
}

function load(dir) {
  const plan = readJson(join(dir, 'private', 'plan.json'));
  const text = (() => { try { return readFileSync(join(dir, 'private', 'cases.json')); } catch { return fail('private/cases.json is missing.'); } })();
  check(sha(text) === plan.cases_sha256, 'private/cases.json changed after prepare. Expectations are frozen: start a new test instead.');
  for (const skill of plan.skills) {
    check(hashTree(join(dir, 'skills', skill.name), WITHHELD) === skill.sha256, `The copy of ${skill.name} changed after prepare, so the answers do not belong to one version.`);
  }
  return { plan, cases: JSON.parse(text), tasks: readJson(join(dir, 'private', 'tasks.json')) };
}

function blind(dir) {
  const { plan, cases, tasks } = load(dir);
  check(!existsSync(join(dir, 'grade')), `${join(dir, 'grade')} already exists. Delete it yourself if no grade in it counts.`);
  const answers = tasks.flatMap((task) => task.folders.map((folder) => ({ ...task, folder, case: basename(folder) })));
  const missing = answers.filter(({ folder }) => {
    const reply = join(folder, 'reply.md');
    return !existsSync(reply) || !statSync(reply).isFile() || !readFileSync(reply, 'utf8').trim();
  });
  check(missing.length === 0, `${missing.length} of ${answers.length} replies are missing or empty:\n${missing.map(({ folder }) => `  ${folder}`).join('\n')}`);
  const keep = ({ folder }) => listFiles(folder, new Set(['scratch', 'node_modules']));
  answers.forEach(keep); // Stops at a link before anything is written.
  const key = {};
  for (const { name } of plan.skills) {
    const packet = [];
    for (const item of cases[name]) {
      const replies = answers.filter((answer) => answer.case === item.id);
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
      check(replies.length <= letters.length, `${item.id} has more than 26 replies. Use fewer models or runs.`);
      const labels = replies.map((reply) => {
        const label = letters.splice(randomInt(letters.length), 1)[0];
        const target = join(dir, 'grade', name, item.id, label);
        for (const path of keep(reply)) {
          mkdirSync(dirname(join(target, path)), { recursive: true });
          cpSync(join(reply.folder, path), join(target, path));
        }
        key[`${item.id}/${label}`] = { skill: name, model: reply.model, run: reply.run, with_skill: reply.with_skill };
        return label;
      });
      for (const [path, text] of Object.entries(item.files ?? {})) write(join(dir, 'grade', name, item.id, 'given', path), text);
      packet.push({
        id: item.id, prompt: item.prompt, came_with_the_request: Object.keys(item.files ?? {}),
        ground_truth: item.ground_truth ?? null,
        labels: labels.sort(),
        // Without the kind: it would tell graders which replies had the skill.
        expectations: item.expectations.map(({ id, text }) => ({ id, text })),
      });
    }
    writeJson(join(dir, 'grade', name, 'cases.json'), packet);
  }
  const assets = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
  cpSync(join(assets, 'release-test-grader.md'), join(dir, 'grade', 'GRADER.md'));
  writeJson(join(dir, 'private', 'key.json'), key);
  console.log(`${answers.length} replies are ready to grade, one folder per skill in ${join(dir, 'grade')}.`);
  console.log('Graders must not open private/ or run/.');
}

const count = (expectations, kind) => {
  const list = expectations.filter((item) => !kind || item.kind === kind);
  return { passed: list.filter((item) => item.passed).length, total: list.length };
};
const md = (text) => String(text).replaceAll('|', '\\|');
const cell = ({ passed, total }) => (total ? `${passed} of ${total}` : 'none');

function tally(dir) {
  const { plan, cases } = load(dir);
  const key = readJson(join(dir, 'private', 'key.json'));
  const runs = [];
  const disputed = [];
  const problems = [];
  for (const { name } of plan.skills) {
    const grades = readJson(join(dir, 'grade', name, 'grades.json'));
    check(isObject(grades), `grades.json of ${name} must be an object.`);
    for (const extra of Object.keys(grades).filter((id) => id !== 'bad_expectations' && !cases[name].some((item) => item.id === id))) problems.push(`${extra}: no such case in ${name}`);
    if (!Array.isArray(grades.bad_expectations)) problems.push(`${name}: "bad_expectations" must be a list, empty if there are none`);
    for (const item of cases[name]) {
      const labels = Object.keys(key).filter((id) => id.startsWith(`${item.id}/`)).map((id) => id.split('/')[1]);
      for (const extra of Object.keys(grades[item.id] ?? {}).filter((label) => !labels.includes(label))) problems.push(`${item.id}/${extra}: no such reply`);
      for (const label of labels) {
        const row = grades[item.id]?.[label];
        if (!isObject(row)) { problems.push(`${item.id}/${label}: not graded`); continue; }
        const known = item.expectations.map((expectation) => expectation.id);
        for (const extra of Object.keys(row).filter((id) => id !== 'other' && !known.includes(id))) problems.push(`${item.id}/${label}/${extra}: no such expectation`);
        const expectations = item.expectations.map(({ id, kind }) => {
          const grade = row[id];
          if (typeof grade?.passed !== 'boolean') problems.push(`${item.id}/${label}/${id}: "passed" must be true or false`);
          if (typeof grade?.evidence !== 'string' || !grade.evidence.trim()) problems.push(`${item.id}/${label}/${id}: no evidence`);
          return { id, kind, passed: grade?.passed === true, evidence: grade?.evidence ?? '' };
        });
        if (!Array.isArray(row.other)) problems.push(`${item.id}/${label}: "other" must be a list, empty if there are none`);
        runs.push({ ...key[`${item.id}/${label}`], case: item.id, expectations, other_faults: row.other });
      }
    }
    for (const entry of Array.isArray(grades.bad_expectations) ? grades.bad_expectations : []) {
      const item = cases[name].find((candidate) => candidate.id === entry?.case);
      if (!item?.expectations.some((expectation) => expectation.id === entry.id)) problems.push(`bad_expectations: ${entry?.case}/${entry?.id} does not exist`);
      else disputed.push({ skill: name, case: entry.case, id: entry.id, why: entry.why ?? '' });
    }
  }
  check(problems.length === 0, `The grades are incomplete:\n${problems.map((line) => `  ${line}`).join('\n')}`);

  const all = (filter) => runs.filter(filter).flatMap((run) => run.expectations);
  const summary = plan.models.flatMap((model) => [true, false].map((withSkill) => {
    const mine = (run) => run.model === model && run.with_skill === withSkill;
    return {
      model, with_skill: withSkill, quality: count(all(mine), 'quality'), contract: count(all(mine), 'contract'), all: count(all(mine)),
      per_run: Array.from({ length: plan.runs }, (_, i) => count(all((run) => mine(run) && run.run === i + 1))),
      per_skill: Object.fromEntries(plan.skills.map(({ name }) => {
        const list = all((run) => mine(run) && run.skill === name);
        return [name, { quality: count(list, 'quality'), contract: count(list, 'contract') }];
      })),
    };
  }));
  // Errors that the skill may have caused matter more than the average.
  const worse = [];
  for (const model of plan.models) for (const { name } of plan.skills) for (const item of cases[name]) for (const { id, kind } of item.expectations) {
    const passes = (withSkill) => runs.filter((run) => run.model === model && run.with_skill === withSkill && run.case === item.id)
      .filter((run) => run.expectations.find((expectation) => expectation.id === id).passed).length;
    if (passes(true) < passes(false)) worse.push({ model, skill: name, case: item.id, id, kind, passed_with: passes(true), passed_without: passes(false), runs: plan.runs });
  }
  writeJson(join(dir, 'results.json'), {
    schema_version: '1.0', evaluation_status: 'live', prepared: plan.prepared, skills: plan.skills, runs_per_setup: plan.runs, summary,
    worse_with_skill: worse, disputed_expectations: disputed, runs,
  });

  const lines = ['| Setup | Quality | Contract | All | Each run |', '|---|---|---|---|---|'];
  for (const row of summary) lines.push(`| ${md(row.model)}, ${row.with_skill ? 'with' : 'without'} skill | ${cell(row.quality)} | ${cell(row.contract)} | ${cell(row.all)} | ${row.per_run.map((run) => run.passed).join(', ')} |`);
  lines.push('', 'Each skill: quality, then contract.', '', `| Skill | ${summary.map((row) => `${md(row.model)}, ${row.with_skill ? 'with' : 'without'}`).join(' | ')} |`, `|---|${summary.map(() => '---|').join('')}`);
  for (const { name } of plan.skills) lines.push(`| ${name} | ${summary.map((row) => `${cell(row.per_skill[name].quality)}, ${cell(row.per_skill[name].contract)}`).join(' | ')} |`);
  lines.push('', worse.length ? 'Passed less often with the skill. Read these replies first:' : 'No expectation passed less often with a skill.');
  for (const row of worse) lines.push(`- ${row.case} / ${row.id} (${row.kind}), ${md(row.model)}: ${row.passed_with} of ${row.runs} with, ${row.passed_without} of ${row.runs} without`);
  const faults = runs.filter((run) => run.other_faults.length);
  lines.push('', `Faults outside the expectations: ${faults.filter((run) => run.with_skill).length} replies with a skill, ${faults.filter((run) => !run.with_skill).length} without.`);
  lines.push(`Expectations that graders questioned: ${new Set(disputed.map((entry) => `${entry.case}/${entry.id}`)).size}.`);
  console.log(lines.join('\n'));
}

function choice(messagesFile, answersFile, jsonFile) {
  const messages = readJson(messagesFile);
  const answers = readJson(answersFile);
  check(Array.isArray(messages) && messages.length > 0, 'The messages file must be a list.');
  check(isObject(answers) && Object.keys(answers).length > 0, 'The answers file must map a setup name to its choices.');
  const ids = new Set();
  for (const item of messages) {
    check(isObject(item), 'Every message must be an object.');
    check(typeof item.id === 'string' && !ids.has(item.id), `Message id ${JSON.stringify(item.id)} is missing or used twice.`);
    ids.add(item.id);
    check(Array.isArray(item.primary) && Array.isArray(item.acceptable ?? []), `${item.id}: primary and acceptable must be lists.`);
  }
  const results = Object.entries(answers).map(([setup, chosen]) => {
    check(isObject(chosen), `${setup} must map message ids to lists.`);
    const unknown = Object.keys(chosen).filter((id) => !ids.has(id));
    check(unknown.length === 0, `${setup} answers unknown messages: ${unknown.join(', ')}.`);
    const absent = messages.filter((item) => !Array.isArray(chosen[item.id])).map((item) => item.id);
    check(absent.length === 0, `${setup} has no answer for ${absent.join(', ')}.`);
    const missed = messages.filter((item) => item.primary.some((skill) => !chosen[item.id].includes(skill))).map((item) => item.id);
    const needless = messages.filter((item) => chosen[item.id].some((skill) => !item.primary.includes(skill) && !(item.acceptable ?? []).includes(skill))).map((item) => item.id);
    const wrong = new Set([...missed, ...needless]);
    return { setup, right: messages.length - wrong.size, of: messages.length, missed_a_fitting_skill: missed, loaded_an_unfitting_skill: needless };
  });
  if (jsonFile) writeJson(jsonFile, results);
  console.log(['| Setup | Right | Missed a fitting skill | Loaded an unfitting skill |', '|---|---|---|---|',
    ...results.map((row) => `| ${md(row.setup)} | ${row.right} of ${row.of} | ${row.missed_a_fitting_skill.join(', ') || 'none'} | ${row.loaded_an_unfitting_skill.join(', ') || 'none'} |`)].join('\n'));
}

function options(args, names) {
  const found = {};
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i].replace(/^--/, '');
    if (!args[i].startsWith('--') || !names.includes(name) || args[i + 1] === undefined) return null;
    found[name] = args[i + 1];
  }
  return found;
}

function main([command, ...args]) {
  if (['--help', '-h', 'help'].includes(command)) { console.log(HELP); return 0; }
  if (command === 'prepare') {
    const found = options(args, ['plan', 'out']);
    if (found?.plan && found.out) { prepare(found.plan, found.out); return 0; }
  }
  if (command === 'blind' && args.length === 1) { blind(args[0]); return 0; }
  if (command === 'tally' && args.length === 1) { tally(args[0]); return 0; }
  if (command === 'choice') {
    const found = options(args, ['messages', 'answers', 'json']);
    if (found?.messages && found.answers) { choice(found.messages, found.answers, found.json); return 0; }
  }
  console.error(HELP);
  return 2;
}

// Returns the exit code, so that the tests can call it without starting a process.
export function cli(args) {
  try { return main(args); } catch (error) {
    if (!(error instanceof InputError)) throw error;
    console.error(error.message);
    return 1;
  }
}

// Installed skills are often links, so compare the real paths.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = cli(process.argv.slice(2));
}
