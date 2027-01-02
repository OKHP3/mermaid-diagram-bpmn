import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { generateStoryPage } from '../scripts/generate-story-page.mjs';
import { loadDocument } from '../scripts/parse-yaml-minimal.mjs';

const story = (over = {}) => ({ id: 's1', activity_id: 'b', story: 'We lost two orders', told_by_role_id: 'lead', told_on: '2026-05-08', permission: 'quote', ...over });
const record = (over = {}) => ({
  process_name: 'Orders', status: 'validated',
  activity_sequence: { activities: [
    { id: 'a', description: 'Check order', actor_role_id: 'clerk' },
    { id: 'b', description: 'Approve order', actor_role_id: 'lead' },
    { id: 'c', description: 'Ship order', actor_role_id: 'clerk' },
  ] },
  roles_and_raci: { roles: [{ role_id: 'clerk', role_name: 'Clerk' }, { role_id: 'lead', role_name: 'Team lead' }] },
  decision_points: [{ id: 'd', activity_id: 'b', description: 'Within the limit?', outcomes: [{ label: 'yes', next_activity: 'c' }, { label: 'no', next_activity: 'end' }] }],
  step_stories: [story()],
  ...over,
});
const page = (over, options) => generateStoryPage(record(over), options).page;
const sectionOf = (md, id) => md.split('<a id="' + id + '"></a>')[1].split('<a id=')[0].split('\n## ')[0];

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const examplePns = file('../../okhp3-process-narrative-authoring/assets/fixtures/pns-example.yaml');
// Skipped where the skill is installed without the one that holds the record.
test('the example page is what the script writes', { skip: !existsSync(examplePns) }, async () => {
  const { page: written } = generateStoryPage(await loadDocument(examplePns));
  assert.equal(readFileSync(file('../assets/fixtures/process-story-example.md'), 'utf8'), written);
});

test('a story stands with its step, its role and its date, and every link has a target', () => {
  const md = page();
  assert.match(sectionOf(md, 'b'), /> “We lost two orders”\n>\n> Told by: Team lead, 2026-05-08, in their own words/);
  assert.match(sectionOf(md, 'a'), /Nobody has told this story yet\./);
  assert.match(sectionOf(md, 'b'), /\*\*Decide:\*\* Within the limit\? yes: go to \[step 3\]\(#c\)\. no: the process ends\./);
  for (const [, id] of md.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(md.includes('<a id="' + id + '"></a>'), id);
});

test('a step keeps its address when another is put before it', () => {
  const activities = [{ id: 'new', description: 'Log order', actor_role_id: 'clerk' }, ...record().activity_sequence.activities];
  const md = page({ activity_sequence: { activities } });
  assert.match(sectionOf(md, 'b'), /### Step 3: Approve order[^]*We lost two orders/);
});

test('a summary is never shown as a quote', () => {
  const own = sectionOf(page({ step_stories: [story({ permission: 'summary' })] }), 'b');
  assert.match(own, /> We lost two orders\.\n>\n> Told by: Team lead, 2026-05-08, summarized/);
  assert.doesNotMatch(own, /“|own words/);
});

test('a story without permission, text or a step is left out, and the warning does not repeat it', () => {
  for (const over of [{ permission: undefined }, { permission: 'no' }, { permission: 'Quote me' }, { activity_id: 'zz' }, { story: ' ' }]) {
    const result = generateStoryPage(record({ step_stories: [story(over)] }));
    assert.doesNotMatch(result.page, /We lost/, JSON.stringify(over));
    assert.ok(result.warnings.some((w) => w.startsWith('Story "s1"')), JSON.stringify(over));
    assert.ok(!result.warnings.join().includes('We lost'));
  }
});

test('nothing in the record is read as Markdown or HTML', () => {
  const nasty = '# <img src=x onerror=alert(1)> [a](javascript:b) **c** `d` &lt;';
  const md = page({ process_name: nasty, step_stories: [story({ story: nasty + '\n\n# next', permission: 'summary' })] });
  assert.doesNotMatch(md, /(^|[^\\])<img|(^|[^\\])\[a|(^|[^\\*])\*\*c|(^|[^\\])&lt;|^> #/m);
  assert.match(sectionOf(page({ step_stories: [story({ story: '1. first', permission: 'summary' })] }), 'b'), /> 1\\\. first/);
});

test('ids with odd characters still link', () => {
  const activities = [{ id: 'a) "x"', description: 'One' }, { id: 'b', description: 'Two' }];
  const md = page({ activity_sequence: { activities }, decision_points: [] });
  assert.match(md, /\[One\]\(#a%29%20%22x%22\)/);
  assert.match(md, /<a id="a%29%20%22x%22"><\/a>/);
});

test('rules, checks and exceptions stand with their step, and the rest with the whole process', () => {
  const md = page({
    business_rules: [{ id: 'r1', description: 'Over $10 needs a second look', source: 'policy', applies_to: 'b', rationale: 'P-1' }, { id: 'r2', description: 'Keep receipts', source: 'law', applies_to: 'all' }],
    controls_and_compliance: [{ id: 'c1', description: 'Two people', activities_covered: ['a', 'b'] }],
    exception_paths: [{ id: 'e1', trigger: 'No receipt', handling: 'Send it back', activity_id: 'a' }, { id: 'e2', trigger: 'System down', handling: 'Wait' }],
    open_questions: [{ id: 'q1', question: 'Who covers holidays?' }, { id: 'q2', question: 'Done?', resolved: true }, { id: 'q3', question: 'Settled?', resolved: 'yes' }],
  });
  assert.match(sectionOf(md, 'b'), /Rule:\*\* Over \$10 needs a second look\. Basis: P-1\. Source: policy\./);
  assert.match(sectionOf(md, 'a'), /Two people[^]*No receipt\. Send it back\./);
  const whole = md.split('## For the whole process')[1];
  assert.match(whole, /Keep receipts[^]*System down\. Wait\./);
  assert.match(whole, /## Still open\n\n- Who covers holidays\?\n$/);
});

test('the picture is optional, and an unconfirmed record says so', () => {
  assert.doesNotMatch(page(), /!\[|Not yet confirmed/);
  assert.match(page({ status: 'modeled' }, { picture: 'my process (1).svg' }), /Not yet confirmed\.\*\* The status of this record is “modeled”[^]*!\[[^\]]+\]\(my%20process%20%281%29\.svg\)/);
});

test('a record without steps gives no page', () => {
  for (const input of [null, [], {}, { activity_sequence: { activities: [] } }]) {
    const result = generateStoryPage(input);
    assert.equal(result.valid, false);
    assert.equal(result.page, '');
  }
});
