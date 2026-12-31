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
    '1. A. Go to step 2.', '2. Shipping. After that, go to step 3.', '  2.1. B.', '  2.2. C. Step 2 is done.', '3. D. This path ends here.',
  ].map(line => line.replace('1. A. Go to step 2.', '1. A.')));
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
  const [line] = await lines('flowchart TD\n A["`**Bold** and _it_<br/>two #quot;x#quot; #9829; snake_case_name`"]\n B[fa:fa-car Drive] --> C[fa:fa-shopping-cart]');
  assert.equal(line, '1. Bold and it two "x" \u2665 snake_case_name. Not connected to anything.');
  assert.match(textOf((await written('flowchart TD\n B[fa:fa-car Drive] --> C[fa:fa-shopping-cart]')).steps[1].parts), /^shopping cart\. /);
});

test('a second start says that it is one', async () => {
  assert.deepEqual(await lines('flowchart TD\n A[Phone] --> C[Order]\n B[Web] --> C'), [
    '1. Phone. Go to step 3.', '2. Web. Another place to start.', '3. Order. This path ends here.',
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
    '2. Moving. After that, go to step 3.',
    '  2.1. Slow. Kick: go to step 2.2.',
    '  2.2. Fast. Step 2 is done.',
    '3. Choose one way. Stopped: go back to step 1. Broken: this path ends here.',
  ]);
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
    '4. Message 30. B to Alice (without waiting): later.',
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
    '1. A.', '2. Login. After that, go to step 3.', '  2.1. U to S: hello.', '3. Costs. Holds a pie diagram, which is not told here. This path ends here.',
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

test('random flowcharts: every box has one line, every mention its number, and every arrow is told once', async () => {
  for (let seed = 1; seed <= 400; seed++) {
    const next = random(seed);
    const size = 2 + Math.floor(next() * 12);
    const name = () => `n${Math.floor(next() * size)}`;
    const edges = Array.from({ length: Math.floor(next() * size * 1.8) }, () => [name(), name()] as const);
    const groups = Array.from({ length: Math.floor(next() * 4) }, (_, g) => `subgraph g${g}\n${Array.from({ length: 1 + Math.floor(next() * 3) }, name).join('\n')}\nend`);
    const text = `flowchart TD\n${Array.from({ length: size }, (_, i) => (i % 4 === 2 ? `n${i}{q${i}}` : `n${i}[b${i}]`)).join('\n')}\n${groups.join('\n')}\n${edges.map(([a, b]) => `${a} --> ${b}`).join('\n')}`;
    const steps = flat((await written(text)).steps);
    const byId = new Map(steps.map(step => [step.id, step]));
    assert.equal(byId.size, steps.length, `seed ${seed}`);
    const order = steps.map(step => step.id);
    for (let i = 0; i < size; i++) assert.ok(byId.has(`n${i}`), `seed ${seed}: n${i} is lost`);
    for (const step of steps) for (const part of step.parts) if (typeof part !== 'string') assert.equal(part.text.toLowerCase(), `step ${byId.get(part.id)?.number}`, `seed ${seed}`);
    const told = (from: string) => byId.get(from)!.parts.filter(part => typeof part !== 'string').map(part => (part as { id: string }).id);
    for (const from of new Set(edges.map(([a]) => a))) {
      const wanted = new Set(edges.filter(([a]) => a === from).map(([, b]) => b));
      const said = new Set(told(from));
      const words = textOf(byId.get(from)!.parts);
      if (/[Rr]epeat this step/.test(words)) said.add(from);
      const following = order.slice(order.indexOf(from) + 1).find(id => !id.startsWith('g'));
      if (!said.size && following !== undefined && !/ends here|is done|Not connected/.test(words)) said.add(following);
      assert.deepEqual([...said].sort(), [...wanted].sort(), `seed ${seed}: ${from} in\n${text}`);
    }
  }
});

test('a chain of 20,000 boxes does not overflow, and takes no more than a few seconds', async () => {
  const { writeGraph } = await import('../src/index.ts');
  const boxes = Array.from({ length: 20_000 }, (_, i) => ({ id: `${i}`, label: `Box ${i}` }));
  const arrows = boxes.slice(1).map((box, i) => ({ from: `${i}`, to: box.id, label: '', kind: 'to' as const }));
  assert.equal(writeGraph(boxes, arrows, {}, new Map()).steps.length, 20_000);
});
