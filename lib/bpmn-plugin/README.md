# @okhp3/mermaid-diagram-bpmn

[![npm version](https://img.shields.io/npm/v/@okhp3/mermaid-diagram-bpmn.svg)](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn)
[![npm downloads](https://img.shields.io/npm/dm/@okhp3/mermaid-diagram-bpmn.svg)](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn)
[![license](https://img.shields.io/npm/l/@okhp3/mermaid-diagram-bpmn.svg)](./README.md#licence)

**bpmn-beta** — a text-first BPMN diagram type for [Mermaid](https://mermaid.js.org/).

Write readable process models as a Markdown code fence. No XML. No bpmn-js runtime.

---

## Install the source build

This guide covers the 0.2.0 candidate for Mermaid 13. The npm release 0.1.1 uses the older API. For that release, keep Mermaid at 12.4.1.

From a checkout of BPMN for Mermaid, run

```sh
pnpm install --frozen-lockfile
pnpm run plugin:build
pnpm --dir lib/bpmn-plugin pack
```

In your consuming project, replace the path below with the actual tarball path.

```sh
npm install --save-exact mermaid@13.0.0 /path/to/lib/bpmn-plugin/okhp3-mermaid-diagram-bpmn-0.2.0.tgz
```

## Usage

```typescript
import mermaid from 'mermaid';
import { bpmnPlugin } from '@okhp3/mermaid-diagram-bpmn';

mermaid.initialize({ startOnLoad: false });
await mermaid.registerPlugins([bpmnPlugin]);
await mermaid.run();
```

Or render explicitly:

```typescript
const source = `
bpmn-beta
accTitle: Purchase Approval
accDescr: A simple purchase approval flow.

start  s1  "Request Received"
task:user  t1  "Review Request"
xor    g1  "Approved?"
end    e1  "Approved"
end    e2  "Rejected"

s1 --> t1
t1 --> g1
g1 --> e1: "yes"
g1 --> e2: "no"
`;
const { svg } = await mermaid.render('my-diagram', source);
const { text } = await mermaid.render('process-review', source, { format: 'ascii' });
console.log(text);
```

The text format draws the diagram in character cells:

```text
Purchase Approval

                    ╭─ user ────────────╮    Approved?   yes
       ( )─────────▶│   Review Request  │──────▶<X>──────────────▶(●)
 Request Received   ╰───────────────────╯        │              Approved
                                                 │
                                                 │no
                                                 └───────────────▶(●)
                                                                Rejected
```

Add `ascii: { charset: 'ascii' }` to the render options for 7-bit output.

### What the layout does

- Lanes and pools share one set of columns, so every handoff reads left to right.
- Flows run on horizontal and vertical lines with rounded corners and are routed around nodes.
- Unrelated flows are kept off each other's lines. Flows that fork from one source or join into one target may run together.
- Flows that enter and leave a shape through the same edge get separate points on it.
- Labels wrap and shapes grow to fit them. No label is cut off.
- The same source always produces the same output.

The test suite checks these properties for twenty diagrams and 400 seeded random ones. A wider run of 80,000 random dense graphs found no flow through a node and one pair of flows sharing a line. The engine does not minimize crossings. Text is measured by the Mermaid host, so wrapping follows the render's font.

### Browser CDN (native ESM)

Place the built `dist/index.mjs` beside the HTML file as `bpmn-plugin.mjs`. Serve both files over HTTP. The application build supplies this module beside `browser-cdn-example.html`.

```html
<script type="module">
  const [{ default: mermaid }, { bpmnPlugin }] = await Promise.all([
    import('https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.esm.min.mjs'),
    import('./bpmn-plugin.mjs'),
  ]);
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
  await mermaid.registerPlugins([bpmnPlugin]);
  const { svg } = await mermaid.render('my-diagram', 'bpmn-beta\nstart s1 "Begin"\nend e1 "Done"\ns1 --> e1');
  document.getElementById('output').innerHTML = svg;
</script>
```

The example uses `mermaid@13.0.0` and the local plugin module under strict security. The browser tests cover CDN failure, rendering and the same-origin plugin response. Node callers can render SVG and text directly without a document or DOM shim. Choose `mermaid/slim` for a host that only needs explicitly registered diagrams.

---

## bpmn-beta syntax quick reference

| Element | Syntax | Example |
|---|---|---|
| Start event | `start <id> "<label>"` | `start s1 "Begin"` |
| End event | `end <id> "<label>"` | `end e1 "Done"` |
| Task (plain) | `task <id> "<label>"` | `task t1 "Approve"` |
| Task (typed) | `task:<type> <id> "<label>"` | `task:user t1 "Review"` |
| XOR gateway | `xor <id> "<label>"` | `xor g1 "Decision?"` |
| AND gateway | `and <id> "<label>"` | `and g2 "Split"` |
| OR gateway | `or <id> "<label>"` | `or g3 "Branch"` |
| Sequence flow | `<from> --> <to>` | `s1 --> t1` |
| Labeled flow | `<from> --> <to>: "<label>"` | `g1 --> e1: "yes"` |
| Pool | `pool <id> "<label>" { ... }` | see below |
| Lane | `lane <id> "<label>" { ... }` | inside a pool |

**Task types:** `user`, `service`, `script`, `receive`, `send`

**Pool/lane example:**

```
bpmn-beta
pool order "Order Process" {
  lane customer "Customer" {
    start s1 "Order Placed"
    task:user t1 "Review Cart"
  }
  lane warehouse "Warehouse" {
    task:service t2 "Pick Items"
    end e1 "Shipped"
  }
  s1 --> t1
  t1 --> t2
  t2 --> e1
}
```

---

## Mermaid version compatibility

| Plugin version | Mermaid target |
|---|---|
| 0.2.0 source candidate | `mermaid@13.0.0` |

The current repository build exports `MERMAID_VERSION_TARGET` for version-pin
assertions. The previously published 0.1.1 package retains its original build
target and requires the legacy host API.

```typescript
import { MERMAID_VERSION_TARGET } from '@okhp3/mermaid-diagram-bpmn';
console.log(MERMAID_VERSION_TARGET); // '13.0.0'
```

---

## Licence

MIT © OverKill Hill P³
