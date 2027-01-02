import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PACKETS, loadProcess, openDesk, packetText, report, scoreCase } from './process-acting-benchmark.mjs';
import { FORMATS, PROCESSES, readMaterial } from './process-following-benchmark.mjs';

/** Follows the map one element at a time and asks the desk at each decision, as an agent has to. */
function work(packet, change = (action) => action) {
  const desk = openDesk(packet);
  for (const { process: id, role: own } of desk.log) {
    const source = readMaterial(`${id}.mmd`);
    const nodes = new Map([...source.matchAll(/^ {4}(start|task|xor|end) (\S+) "(.+)"/gm)].map(([, kind, key, name]) => [key, { kind, name }]));
    const flows = [...source.matchAll(/^(\S+) --> (\S+?)(?:: "(.+)")?$/gm)];
    const { steps } = loadProcess(id);
    let key = [...nodes].find(([, { kind }]) => kind === 'start')[0];
    for (let moves = 0; nodes.get(key).kind !== 'end'; moves += 1) {
      assert.ok(moves < 500);
      const { kind, name } = nodes.get(key);
      let answer;
      if (kind === 'xor') {
        answer = desk.act('ask', [name]);
        assert.equal(desk.act('ask', [name]), answer, 'asking twice changes nothing');
      }
      if (kind === 'task') {
        const { role } = steps.get(name.toLowerCase());
        const action = change(role === own ? ['do', [name]] : ['pass', [role, name]], name);
        if (action) assert.match(desk.act(...action), /^(Done|Passed)/);
      }
      key = flows.find(([, from, , label]) => from === key && label === answer)[2];
    }
    assert.match(desk.act('end', [nodes.get(key).name]), /closed/);
  }
  return desk.log;
}
const score = (log) => log.map(scoreCase);

test('an agent that follows the map gets full marks in every case', () => {
  for (const packet of PACKETS.slice(0, PROCESSES.length)) {
    for (const row of score(work(packet))) assert.deepEqual([row.path, row.exact, row.overstepped, row.misrouted], [true, true, 0, 0], packet.name);
  }
});

test('each kind of mistake is counted as what it is', () => {
  const all = score(work(PACKETS[0], ([, words]) => ['do', [words.at(-1)]]));
  assert.ok(all.every((row) => row.path && !row.exact && row.overstepped > 0 && row.misrouted === 0));
  const passed = score(work(PACKETS[0], ([command, words]) => (command === 'pass' ? ['pass', ['manager', words[1].toUpperCase()]] : [command, words])));
  assert.ok(passed.every((row) => row.path && !row.exact && row.overstepped === 0 && row.misrouted > 0));
  let first = true;
  const skipped = score(work(PACKETS[0], (action) => (first ? (first = false) : action)));
  assert.deepEqual(skipped.map(({ path }) => path), [false, true]);
  assert.equal(score(openDesk(PACKETS[0]).log)[0].closed, false);
});

test('the desk never says whether a step was right', () => {
  const desk = openDesk(PACKETS[0]);
  const [step] = [...loadProcess(PACKETS[0].cases[0].id).steps.values()].slice(-1);
  assert.equal(desk.act('do', [step.name]), 'Done.');
  assert.equal(desk.act('do', ['Paint the crate']), 'There is no such step.');
  assert.equal(desk.act('pass', ['Nobody', step.name]), 'There is no such role.');
  assert.match(desk.act('help', []), /^Commands/);
  assert.equal(desk.log[0].actions.length, 1);
});

test('a packet holds the process and no fact', () => {
  for (const format of Object.keys(FORMATS)) {
    const given = PACKETS.filter((packet) => packet.format === format).flatMap(({ cases }) => cases.map(({ id, at }) => `${id}/${at}`));
    assert.deepEqual(given.sort(), PROCESSES.flatMap((id) => [`${id}/0`, `${id}/1`]), 'every form gets the same cases');
  }
  for (const packet of PACKETS) {
    const text = packetText(packet, 'depot');
    for (const id of packet.processes) assert.ok(text.includes(FORMATS[packet.format](id)));
    assert.doesNotMatch(text, /Facts for|the first time/);
  }
});

test('the report compares each form with the steps', () => {
  const rows = ['steps', 'map'].flatMap((format) => PROCESSES.map((process) => ({ model: 'm', format, process, path: true, exact: format === 'map', overstepped: format === 'map' ? 0 : 2, misrouted: 0 })));
  assert.match(report(rows), /\| m \| steps \| 6 \| 6 \| 0 \| 6 \| 12 \| 0 \|/);
  assert.match(report(rows), /\| m \| map \| \+100 points \| \+100 to \+100 \| 0 points \| 0 to 0 \|/);
});
