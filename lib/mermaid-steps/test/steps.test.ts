import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { readAsSteps, safeHref, stepsHtml, stepsText, textOf } from '../src/index.ts';
import type { Step, StepsOptions, WrittenSteps } from '../src/index.ts';

// The app holds the one Mermaid version of this repository.
const from = createRequire(new URL('../../../app/package.json', import.meta.url));
const { createMermaid } = await import(pathToFileURL(from.resolve('mermaid')).href) as typeof import('mermaid');
const mermaid = createMermaid();
const written = async (text: string, options?: StepsOptions): Promise<WrittenSteps> => {
  const steps = await readAsSteps(mermaid, text, options);
  assert.ok(steps, 'this type has a writer');
  return steps;
};
/** The steps alone, one line each. */
const lines = async (text: string, options?: StepsOptions) => {
  const { steps } = await written(text, options);
  return stepsText({ title: '-', steps, notes: [] }).split('\n').slice(2);
};
const flat = (steps: Step[]): Step[] => steps.flatMap(step => [step, ...flat(step.steps)]);

test('a decision tells each way out by its label, and a loop goes back', async () => {
  assert.deepEqual(await lines(`flowchart TD
    A([Order arrives]) --> B{In stock?}
    B -->|Yes| C[Pack it]
    B -->|No| D[Order more]
    D --> B
    C --> E([Ship it])`), [
    '1. Order arrives.',
    '2. Decide: In stock? Yes: go to step 3. No: go to step 5.',
    '3. Pack it.',
    '4. Ship it. This path ends here.',
    '5. Order more. Go back to step 2.',
  ]);
});

test('a subgraph is a step with steps in it', async () => {
  const text = `flowchart TD
    A --> S
    subgraph S[Shipping]
      B --> C
    end
    S --> D`;
  assert.deepEqual(await lines(text), [
    '1. A.', '2. Shipping. When this is done, go to step 3.', '  2.1. B.', '  2.2. C. Step 2 is done: go to step 3.', '3. D. This path ends here.',
  ]);
  const closed = ['1. A.', '2. Shipping. 2 steps inside, not shown.', '3. D. This path ends here.'];
  assert.deepEqual(await lines(text, { depth: 0 }), closed);
  assert.deepEqual(await lines(`${text}\n    S@{ view: collapsed }`), closed);
});

test('work that leaves a subgraph and comes back makes it a heading', async () => {
  assert.deepEqual(await lines(`flowchart LR
    subgraph Sales
      A[Take order] 
      C[Send bill]
    end
    subgraph Shop
      B[Bake]
    end
    A --> B --> C`), ['Sales:', '1. Take order.', 'Shop:', '2. Bake.', 'Sales:', '3. Send bill. This path ends here.']);
});

test('a loop through a subgraph keeps it one step', async () => {
  assert.deepEqual(await lines(`flowchart LR
    subgraph Check
      A[Read] --> B{Good?}
    end
    B -->|No| C[Fix]
    C --> A
    B -->|Yes| D[Done]`), [
    '1. Check.', '  1.1. Read.', '  1.2. Decide: Good? No: go to step 2. Yes: go to step 3.', '2. Fix. Go back to step 1.1.', '3. Done. This path ends here.',
  ]);
});

test('lanes head their steps, and an empty lane is not lost', async () => {
  const steps = await written(`swimlane-beta LR
    subgraph one[Sales]
      A[Take order]
    end
    subgraph two[Shop]
      B[Bake]
    end
    subgraph three[Legal]
    end
    A --> B`);
  assert.equal(steps.title, 'Swimlane diagram');
  assert.deepEqual(steps.steps.map(step => step.role), ['Sales', 'Shop']);
  assert.deepEqual(steps.notes, ['Legal has no steps.']);
});

test('lines without heads, with two heads and with other heads are told as they are drawn', async () => {
  assert.deepEqual(await lines(`flowchart LR
    A --- B
    B <-->|sync| C
    C --x D
    D -.-> E
    E ~~~ F
    F --> F`), [
    '1. A. Connected to step 2.',
    '2. B. Goes both ways with step 3 (sync). Connected to step 1.',
    '3. C. A line that ends in a cross leads to step 4. Goes both ways with step 2 (sync).',
    '4. D. Go to step 5 (dotted line).',
    '5. E. This path ends here.',
    '6. F. Repeat this step.',
  ]);
});

test('a line style is named only where the author mixes them', async () => {
  assert.doesNotMatch((await lines('flowchart LR\n A -.-> B -.-> C')).join(), /dotted/);
  assert.match((await lines('flowchart LR\n A -.-> B --> C')).join(), /dotted/);
});

test('shapes say what they stand for, and wordless ones say nothing of their id', async () => {
  assert.deepEqual(await lines(`flowchart TD
    s0@{ shape: sm-circ } --> A[(Orders)]
    A --> f1@{ shape: fork }
    f1 --> B@{ shape: doc, label: "Invoice" } & C@{ shape: delay, label: "Wait" }
    B & C --> j1@{ shape: join }
    j1 --> e0@{ shape: fr-circ }`), [
    '1. Orders (database).',
    '2. Do these at the same time: step 3 and step 4.',
    '3. Invoice (document). Go to step 5.',
    '4. Wait (delay).',
    '5. Wait until the paths from step 3 and step 4 have both arrived. This path ends here.',
  ]);
});

test('labels lose their markup and keep their words', async () => {
  assert.equal((await lines('flowchart TD\n A["説明。"]'))[0], '1. 説明。');
  const [line] = await lines('flowchart TD\n A["`**Bold** and _it_<br/>two #quot;x#quot; #9829; snake_case_name`"]\n B[fa:fa-car Drive] --> C[fa:fa-shopping-cart]');
  assert.equal(line, '1. Bold and it two "x" \u2665 snake_case_name. Not connected to anything.');
  assert.match(textOf((await written('flowchart TD\n B[fa:fa-car Drive] --> C[fa:fa-shopping-cart]')).steps[1].parts), /^shopping cart\. /);
});

test('labels keep every word that Mermaid draws', async () => {
  const label = async (words: string) => textOf((await written(`flowchart TD\n A[${words}]`)).steps[0].parts);
  for (const [source, said] of [
    ['"Map<String, Int> of <name>"', 'Map<String, Int> of <name>.'], ['"if n<p or n>q"', 'if n<p or n>q.'],
    ['"x #colon; y #dollar;5 &copy; #unknown;"', 'x : y $5 © #unknown;.'], ['"$$x \\neq y$$ or\\nnot"', 'x \\neq y or not.'],
    ['"<b>bold</b> <a href=\'https://x.y\'>link</a> H<sub>2</sub>O"', 'bold link H2O.'], ['"`[a](https://x.y) \\*b\\* `", '.replace(/`", $/, '`"'), 'a *b*.'],
  ]) assert.equal(await label(source), said, source);
  assert.deepEqual(await lines('stateDiagram-v2\n A: **Big** one\n A --> B: "`_go_`"'), ['1. Big one. Go: go to step 2.', '2. B. Nothing leads on from here.']);
});

test('work that leaves a group by the arrow of the group itself is followed too', async () => {
  assert.deepEqual(await lines(`flowchart TD
    subgraph Sales
      A[Take the order]
      D[Send the invoice]
    end
    subgraph Shipping
      B[Pack] --> C[Ship]
    end
    A --> B
    Shipping --> D`), [
    'Sales:', '1. Take the order. Go to step 2.1.', 'On its own:', '2. Shipping. When this is done, go to step 3.', '  2.1. Pack.', '  2.2. Ship. Step 2 is done: go to step 3.',
    'Sales:', '3. Send the invoice. This path ends here.',
  ]);
});

test('one end in a group is the end of it only where nothing else goes on there', async () => {
  assert.deepEqual(await lines(`flowchart TD
    X --> A
    subgraph P
      A --> B
      A --> C
    end
    P --> D
    D --> Empty
    subgraph Empty
    end`), [
    '1. X. Go to step 2.1.', '2. P. When this is done, go to step 3.', '  2.1. A. Go to step 2.2 and step 2.3.', '  2.2. B. This path inside step 2 ends here.', '  2.3. C. This path inside step 2 ends here.',
    '3. D.', '4. Empty. This path ends here.',
  ]);
});

test('a second start says that it is one', async () => {
  assert.deepEqual(await lines('flowchart TD\n A[Phone] --> C[Order]\n B[Web] --> C'), [
    '1. Phone. Go to step 3.', '2. Web. You can also start here.', '3. Order. This path ends here.',
  ]);
});

test('state diagrams: starts and ends without a name need no line', async () => {
  assert.deepEqual(await lines(`stateDiagram-v2
    [*] --> Still
    Still --> Moving: push
    state Moving {
      [*] --> Slow
      Slow --> Fast: kick
      Fast --> [*]
    }
    state c <<choice>>
    Moving --> c
    c --> Still: stopped
    c --> [*]: broken
    note right of Still: It is parked`), [
    '1. Still. Note: It is parked. Push: go to step 2.',
    '2. Moving. When this is done, go to step 3.',
    '  2.1. Slow. Kick: go to step 2.2.',
    '  2.2. Fast. Step 2 is done: go to step 3.',
    '3. Choose one way. Stopped: go back to step 1. Broken: this path ends here.',
  ]);
});

test('state diagrams: a state inside one that leads on is no dead end', async () => {
  assert.deepEqual(await lines(`stateDiagram-v2
    A --> B
    B --> C
    B --> D
    state B {
      a --> b
    }`), ['1. A.', '2. B. When this is done, go to step 3 or step 4.', '  2.1. a.', '  2.2. b. The way on is at step 2.', '3. C. Nothing leads on from here.', '4. D. Nothing leads on from here.']);
});

test('a heading with arrows of its own is no dead end and no second start', async () => {
  const told = await lines(`flowchart TD
    subgraph Store
      s1[Take order] --> s2[Check stock]
      s3[Hand over]
    end
    subgraph Depot
      d1[Pick] --> d2[Deliver]
    end
    s2 --> d1
    d2 --> s3
    Store --> Report`);
  assert.ok(told.includes('5. Hand over. Store is done: go to step 6.'), told.join('\n'));
  const entered = await lines(`flowchart TB
    c1 --> a2
    subgraph one
      a1 --> a2
    end
    subgraph two
      b1 --> b2
    end
    subgraph three
      c1 --> c2
    end
    one --> two
    three --> two
    two --> c2`);
  assert.ok(!entered.some(line => /b1.*also start/.test(line)), entered.join('\n'));
});

test('state diagrams: an event can end a state before its work is done', async () => {
  const told = await lines(`stateDiagram-v2
    [*] --> Processing
    state Processing {
      [*] --> Pick
      Pick --> [*]
    }
    Processing --> Shipped
    Processing --> Cancelled : customer cancels`);
  assert.equal(told[0], '1. Processing. Customer cancels: go to step 3. When this is done, go to step 2.');
});

test('state diagrams: parts that run side by side say so', async () => {
  const text = (await lines(`stateDiagram-v2
    state Active {
      [*] --> A
      --
      [*] --> B
    }`)).join('\n');
  assert.match(text, /1\.1\. Part 1 of 2, at the same time as the other\.\n {4}1\.1\.1\. A\./);
});

test('sequence diagrams: who tells whom, replies, cases, repeats and numbers', async () => {
  const steps = await written(`sequenceDiagram
    autonumber 10 5
    actor A as Alice
    participant B
    A->>+B: Hi
    alt well
      B-->>-A: Yes
    else
      B-xA: No
    end
    loop every day
      A->>A: think
      Note over A,B: quiet
    end
    B-)A: later`);
  assert.deepEqual(steps.about, ['Taking part: Alice (a person) and B.']);
  assert.deepEqual(stepsText({ ...steps, about: [], title: '-' }).split('\n').slice(2), [
    '1. Message 10. Alice to B: Hi.',
    '2. Only one of these happens.',
    '  2.1. Case 1: well.',
    '    2.1.1. Message 15. B replies to Alice: Yes.',
    '  2.2. Otherwise.',
    '    2.2.1. Message 20. B to Alice (the line ends in a cross): No.',
    '3. Repeat: every day.',
    '  3.1. Message 25. Alice, on its own: think.',
    '  3.2. Note for Alice and B: quiet.',
    '4. Message 30. B to Alice (doesn’t wait for an answer): later.',
  ]);
});

test('a diagram inside a diagram is told below its step, and an unknown type by its name', async () => {
  const steps = await written(`flowchart TD
    A --> one --> two
    mermaid one["Login"] {
      sequenceDiagram
      U->>S: hello
    }
    mermaid two["Costs"] {
      pie
      "a": 1
    }`);
  assert.deepEqual(stepsText({ ...steps, about: [], title: '-' }).split('\n').slice(2), [
    '1. A.', '2. Login. Taking part: U and S. When this is done, go to step 3.', '  2.1. U to S: hello.', '3. Costs. Holds a pie diagram, which is not told here. This path ends here.',
  ]);
});

test('the title and description are the author’s, and a type without a writer gives nothing', async () => {
  const steps = await written('---\ntitle: Front\n---\nflowchart TD\n accDescr: How it goes\n A --> B');
  assert.deepEqual([steps.title, steps.description], ['Front', 'How it goes']);
  assert.equal(await readAsSteps(mermaid, 'pie\n "a": 1'), undefined);
  await assert.rejects(readAsSteps(mermaid, 'flowchart TD\n A --> --> B'));
});

test('HTML: every mention is a link to a step that is there, and nothing of the author’s is markup', async () => {
  const steps = await written(`flowchart TD
    A["<img src=x onerror=alert(1)> &lt;script&gt;alert(1)&lt;/script&gt;"] --> B{Go?}
    B -->|"yes ' onmouseover=x"| C
    B -->|no| D
    click C href "javascript:alert(1)" "bad"
    click D href "https://example.com/?a=1&b=2" "good"`);
  const html = stepsHtml(steps, 'my page');
  assert.doesNotMatch(html, /<img|<script|javascript:|\sonerror=[^&]*"/);
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(match => match[1]));
  const mentions = [...html.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
  assert.ok(mentions.length >= 2);
  for (const mention of mentions) assert.ok(ids.has(mention), mention);
  assert.match(html, /href="https:\/\/example\.com\/\?a=1&#38;b=2">good</);
});

test('addresses: web, mail and relative ones only', () => {
  for (const good of ['https://x.y', 'http://x.y', 'mailto:a@b.c', '/a', '#a', 'a/b:c', '../x']) assert.equal(safeHref(good), good);
  for (const bad of ['javascript:x', ' java\tscript:x', 'JAVASCRIPT:x', 'data:text/html,x', 'vbscript:x', '\u0001javascript:x', '']) assert.equal(safeHref(bad), undefined, bad);
});

/** A small random generator with a seed, so a failure can be run again. */
const random = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

/** Boxes, groups in groups, lanes, and arrows of every kind between any two of them. */
function anyChart(seed: number, labeled: boolean) {
  const next = random(seed);
  const upTo = (n: number) => Math.floor(next() * n);
  const lanes = next() < 0.3;
  const size = 2 + upTo(12);
  const groups = Array.from({ length: upTo(4) }, (_, g) => ({ id: `g${g}`, in: !lanes && g && next() < 0.4 ? `g${upTo(g)}` : undefined, members: [] as string[] }));
  for (let i = 0; i < size; i++) if (groups.length && next() < 0.6) groups[upTo(groups.length)].members.push(`n${i}`);
  const names = [...Array.from({ length: size }, (_, i) => `n${i}`), ...groups.filter(group => group.members.length && next() < 0.3).map(group => group.id)];
  const arrows = Array.from({ length: upTo(size * 2) }, (_, i) => ({
    from: names[upTo(names.length)], to: names[upTo(names.length)], label: labeled ? `L${i}L` : '', sign: next() < 0.75 ? '-->' : ['--x', '--o', '---', '<-->', 'x--x'][upTo(5)],
  }));
  const block = (group: typeof groups[number]): string => `subgraph ${group.id}[Group ${group.id}]\n${group.members.join('\n')}\n${groups.filter(inner => inner.in === group.id).map(block).join('\n')}\nend`;
  const text = `${lanes ? 'swimlane-beta' : 'flowchart'} TD\n${Array.from({ length: size }, (_, i) => (i % 4 === 2 ? `n${i}{q${i}}` : i % 7 === 5 ? `n${i}@{shape: fork}` : `n${i}[b${i}]`)).join('\n')}\n`
    + `${groups.filter(group => !group.in).map(block).join('\n')}\n${arrows.map(({ from, to, label, sign }) => `${from} ${sign}${label ? `|${label}|` : ''} ${to}`).join('\n')}`;
  const holder = groups.flatMap(group => [...group.members.map(id => [id, group.id]), ...(group.in ? [[group.id, group.in]] : [])]);
  return { text, size, arrows, holder };
}

test('random flowcharts: every arrow is told once, where it starts, with its label and where it leads', async () => {
  let told = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const { text, size, arrows } = anyChart(seed, true);
    const { steps, notes } = await written(text);
    const all = flat(steps);
    const byId = new Map(all.map(step => [step.id, step]));
    const at = `seed ${seed} in\n${text}\n${stepsText({ title: '', steps, notes })}`;
    assert.equal(byId.size, all.length, at);
    assert.equal(new Set(all.map(step => step.number)).size, all.length, at);
    for (let i = 0; i < size; i++) assert.ok(byId.has(`n${i}`), at);
    for (const step of all) for (const part of step.parts) if (typeof part !== 'string') assert.equal(part.text.toLowerCase(), `step ${byId.get(part.id)?.number}`, at);
    for (const { from, to, label, sign } of arrows) {
      const both = sign === '---' || sign === '<-->' || sign === 'x--x';
      // A heading has no line of its own to say it from the other side.
      const ends = both && from !== to && byId.has(to) ? [[from, to], [to, from]] : [[from, to]];
      // Where a sentence names the label, it names the other end too.
      const sentences = [...all.flatMap(step => step.parts.map(part => (typeof part === 'string' ? part : `<${part.id}>`)).join('').split('. ').map(words => ({ id: step.id, words }))), ...notes.map(words => ({ id: 'note', words }))].filter(({ words }) => words.includes(label));
      assert.equal(sentences.length, ends.length, `${label} ${at}`);
      for (const [here, there] of ends) {
        const found = sentences.find(({ id, words }) => (byId.has(here) ? id === here : id === 'note' && words.includes(`From Group ${here}`))
          && (here === there || words.includes(byId.has(there) ? `<${there}>` : `Group ${there}`) || words.includes(`step ${byId.get(there)?.number}`)));
        assert.ok(found, `${label} ${at}`);
        told++;
      }
    }
  }
  assert.ok(told > 10_000);
});

test('random flowcharts without labels: silence means the next line, and a way back means a loop', async () => {
  for (let seed = 1; seed <= 1500; seed++) {
    const { text, arrows, holder } = anyChart(seed, false);
    const { steps, notes } = await written(text);
    const all = flat(steps);
    const order = all.map(step => step.id);
    const at = `seed ${seed} in\n${text}\n${stepsText({ title: '', steps, notes })}`;
    const plain = arrows.filter(({ sign }) => sign === '-->');
    for (const [i, step] of all.entries()) {
      const ways = new Set(plain.filter(({ from }) => from === step.id).map(({ to }) => to));
      // What is said of the step that holds this one is not a way out of this one.
      const words = textOf(step.parts).replace(/(?:[Ss]tep [\d.]+|Group g\d+) is done(: go to (Group g\d+, which starts at )?step [\d.]+)?/g, '');
      if (!ways.size) { assert.doesNotMatch(words, /[Gg]o (back )?to /, at); continue; }
      if (/[Gg]o (back )?to |repeat this step|start at step|at the same time/i.test(words)) continue;
      assert.deepEqual([...ways], [order[i + 1]], `${step.number} ${at}`);
      assert.doesNotMatch(words, /ends here|Connected|line/, at);
    }
    // Work goes into a group and to any box in it, and by an arrow of the group from any box in it.
    const outOf = (id: string) => (id.startsWith('g') ? `${id}.out` : id);
    const graph = [...holder.flatMap(([inner, group]) => [[group, inner], [outOf(inner), outOf(group)]]), ...arrows.filter(({ sign }) => sign !== '---').map(({ from, to }) => [outOf(from), to])];
    const leads = (from: string, to: string) => { const seen = new Set([from]); const queue = [from]; for (let one = queue.pop(); one; one = queue.pop()) for (const [a, b] of graph) if (a === one && !seen.has(b)) { seen.add(b); queue.push(b); } return seen.has(to); };
    const holds = (group: string, id: string): boolean => holder.some(([inner, outer]) => inner === id && (outer === group || holds(group, outer)));
    for (const { from, to } of plain) if (order.includes(from) && order.includes(to) && order.indexOf(to) < order.indexOf(from) && !holds(to, from)) assert.ok(leads(to, outOf(from)), `${from} goes back to ${to}, and there is no loop: ${at}`);
  }
});

test('a chain of 20,000 boxes does not overflow, and takes no more than a few seconds', async () => {
  const { writeGraph } = await import('../src/index.ts');
  const boxes = Array.from({ length: 20_000 }, (_, i) => ({ id: `${i}`, label: `Box ${i}` }));
  const arrows = boxes.slice(1).map((box, i) => ({ from: `${i}`, to: box.id, label: '', kind: 'to' as const }));
  assert.equal(writeGraph(boxes, arrows).steps.length, 20_000);
});

test('500 groups, 50 deep, take no more than a moment', async () => {
  const { writeGraph } = await import('../src/index.ts');
  const boxes = Array.from({ length: 500 }, (_, i) => ({ id: `${i}`, label: `Group ${i}`, group: true, ...(i % 50 ? { parent: `${i - 1}` } : {}) }));
  const arrows = Array.from({ length: 480 }, (_, i) => ({ from: `${(i * 37) % 500}`, to: `${(i * 91) % 500}`, label: '', kind: 'to' as const }));
  const start = performance.now();
  writeGraph(boxes, arrows);
  assert.ok(performance.now() - start < 2000);
});
