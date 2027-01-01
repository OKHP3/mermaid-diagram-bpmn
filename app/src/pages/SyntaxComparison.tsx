import { ExternalLink } from "lucide-react";
import { Link } from "wouter";
import sourceBaseline from "../../../docs/dfki-7699-source-baseline.json";
import { usePageTitle } from "@/hooks/usePageTitle";

// ── Syntax examples ──────────────────────────────────────────────────────────

// The shared process: a purchase-request approval workflow with two roles and
// a split path. Concrete enough to exercise events, tasks, gateways, and flows.

const BPMN_BETA = `process-map
accTitle: Purchase Request Approval
accDescr: A manager reviews a purchase request and either approves or rejects it.

start s1 "Request Raised"
task:user t1 "Submit Request"
task:user t2 "Review Request"
xor g1 "Approved?"
task:service t3 "Create Purchase Order"
task:user t4 "Notify: Rejected"
end e1 "PO Issued"
end e2 "Rejected"

s1 --> t1
t1 --> t2
t2 --> g1
g1 --> t3: "yes"
g1 ==> t4: "no"
t3 --> e1
t4 --> e2`;

// Verbatim from Andreas Emrich's 2026-05-24 comment on mermaid-js/mermaid#7699.
// This is the author's later proposed simple/default layer, shown exactly as published.
// Rechecked against the primary issue on the baseline date; nothing added or paraphrased.
const DFKI_7699 = `bpmn
  start --> review[Review Request] --> approved{Approved?}
  approved -- Yes --> accepted[Approved]
  approved -- No --> rejected[Rejected]`;

// Representative syntax transcribed from @derari's live editor example.
// The editor supports indentation and optional IDs, so each block keeps the
// explicit IDs here to make the four comparisons easy to read side by side.
const DERARI_SYNTAX = `# linear flow
bpmn LR
start s1 "Request Raised"
user task t1 "Submit Request"
end e1 "Complete"
s1 --> t1
t1 --> e1

# gateway split
exclusive gate g1 "Approved?"
task accepted "Approved"
task rejected "Rejected"
g1 --> accepted "Yes"
g1 --> rejected "No"

# pool / lane structure
pool Buyer
  lane Requester
    start s2 "Request"
    user task t2 "Submit"

# message flow
pool Supplier
  lane Operations
    message start s3 "Order Received"
Buyer --> s3 "Message Flow"`;

const PLANTUML = `@startuml
!theme plain
|Requester|
start
:Submit Request;
|Manager|
:Review Request;
if (Approved?) then (yes)
  :Create Purchase Order;
  |Requester|
  stop
else (no)
  :Notify: Rejected;
  stop
endif
@enduml`;

const MERMAID_FLOWCHART = `flowchart TD
  s1([Request Raised])
  t1[Submit Request]
  t2[Review Request]
  g1{Approved?}
  t3[Create Purchase Order]
  t4[Notify: Rejected]
  e1([PO Issued])
  e2([Rejected])

  s1 --> t1
  t1 --> t2
  t2 --> g1
  g1 -->|yes| t3
  g1 -->|no| t4
  t3 --> e1
  t4 --> e2`;

// ── Comparison data ──────────────────────────────────────────────────────────

const SYNTAXES = [
  {
    id: "process-map",
    label: "process-map",
    tag: "This project",
    tagClass: "bg-primary/10 text-primary border-primary/20",
    code: BPMN_BETA,
    lineCount: BPMN_BETA.trim().split("\n").length,
    charCount: BPMN_BETA.trim().length,
    strengths: [
      "Mermaid-idiomatic — concise, defaults-first",
      "BPMN-native shapes rendered in browser (events, gateways, pools)",
      "No bpmn-js dependency, no XML",
      "Task subtypes via colon notation (task:user, task:service, …)",
      "Pool/lane blocks mirror BPMN collaboration diagrams",
    ],
    tradeoffs: [
      "External plugin — not a core Mermaid diagram type yet",
      "Hand-written parser; the language may change before 1.0",
      "Left-to-right layout only",
    ],
  },
  {
    id: "dfki-7699",
      label: "DFKI #7699 — current proposal",
      tag: "Proposed — author update, verbatim",
    tagClass: "bg-amber-500/10 text-amber-800 dark:text-amber-400 border-amber-500/20",
    code: DFKI_7699,
    lineCount: DFKI_7699.trim().split("\n").length,
    charCount: DFKI_7699.trim().length,
    strengths: [
        "Later author update proposes a concise Mermaid-like default layer",
        "Optional detailed syntax is proposed for precise BPMN semantics",
        "Original issue targets a full BPMN 2.0 element set including subtypes",
      "Would be MIT-licensed core Mermaid if accepted",
    ],
    tradeoffs: [
        "Separate community work includes @derari's prototype and @filipsajdak's draft BPMN PR series",
        "The tiered syntax and its normalization rules are still proposed, not specified",
        "The original detailed form remains attribute-heavy for advanced elements",
        `Issue #7699 is ${sourceBaseline.issue.state}. The automated source check ${sourceBaseline.reviewedAt} found the labels ${sourceBaseline.issue.labels.map(label => `“${label}”`).join(" and ")}.`,
    ],
  },
  {
    id: "derari",
    label: "@derari mermaid-bpmn",
    tag: "Live prototype — checked 2026-08-21",
    tagClass: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
    code: DERARI_SYNTAX,
    lineCount: DERARI_SYNTAX.trim().split("\n").length,
    charCount: DERARI_SYNTAX.trim().length,
    strengths: [
      "Live Mermaid external-diagram prototype with a broad BPMN vocabulary",
      "Entity-first declarations with optional IDs and readable indentation",
      "Supports pool/lane blocks, message events, data objects, and associations",
      "BPMN XML import and SVG/PNG/BPMN download paths in the editor",
    ],
    tradeoffs: [
      "Regex-based parser and prototype implementation",
      "Uses auto layout (ELK by default) rather than process-map's deterministic handwritten layout",
      "PR intent was signalled on 2026-07-31; no Mermaid PR existed as of 2026-08-21",
    ],
  },
  {
    id: "plantuml",
    label: "PlantUML activity-beta",
    tag: "Mature — different ecosystem",
    tagClass: "bg-muted text-muted-foreground border-border",
    code: PLANTUML,
    lineCount: PLANTUML.trim().split("\n").length,
    charCount: PLANTUML.trim().length,
    strengths: [
      "Mature toolchain with broad UML coverage",
      "Swimlane partitions approximate pool/lane BPMN",
      "Self-contained — no additional plugin required",
      "Native in GitLab, Confluence, and many wiki tools",
    ],
    tradeoffs: [
      "Not Mermaid-native — no GitHub/Notion/Obsidian rendering without a server",
      "BPMN support is \u201cfrozen\u201d per maintainers; rendered as activity diagrams",
      "No BPMN-shaped shapes (event circles, gateway diamonds with markers)",
      "Requires Graphviz for layout; server-side rendering story only",
    ],
  },
  {
    id: "mermaid-flowchart",
    label: "Mermaid flowchart",
    tag: "Available now — not semantic BPMN",
    tagClass: "bg-muted text-muted-foreground border-border",
    code: MERMAID_FLOWCHART,
    lineCount: MERMAID_FLOWCHART.trim().split("\n").length,
    charCount: MERMAID_FLOWCHART.trim().length,
    strengths: [
      "Native Mermaid — renders everywhere Mermaid renders (GitHub, Notion, Obsidian, …)",
      "Familiar syntax for anyone already using Mermaid",
      "No setup — just write a fenced code block",
      "Well suited to LLM-based modeling: highest average across six criteria, 4.00 of 5 (arXiv 2507.11356). Third of nine formats on generation accuracy",
    ],
    tradeoffs: [
      "Not semantically BPMN — no event subtypes, gateway markers, message flows, or pools/lanes",
      "Round nodes are not event circles; {braces} are not proper gateway diamonds",
      "Cannot represent BPMN collaboration diagrams or cross-pool message flows",
      "Semantically ambiguous for process readers trained on BPMN",
    ],
  },
] as const;

const CAPABILITY_MATRIX = [
  {
    capability: "Renders in GitHub / Notion / Obsidian natively",
    notes: {
      "process-map": "only where the host loads the plugin",
      "dfki-7699": "no implementation yet",
      "derari": "via live external prototype",
      "plantuml": "GitLab / Confluence (not GitHub/Notion)",
      "mermaid-flowchart": "✓ native",
    },
  },
  {
    capability: "BPMN event circles (start / end / intermediate)",
    notes: {
      "process-map": "✓ start, intermediate, throw, boundary and end, with triggers",
      "dfki-7699": "proposed — original issue targets all subtypes",
      "derari": "✓ broad event vocabulary",
      "plantuml": "approximate via activity shapes",
      "mermaid-flowchart": "round node only (([…]))",
    },
  },
  {
    capability: "Gateway diamonds with BPMN markers (XOR / AND / OR)",
    notes: {
      "process-map": "✓ xor, and, or, event-based, complex",
      "dfki-7699": "proposed",
      "derari": "✓ exclusive / parallel gates",
      "plantuml": "if/else branching only",
      "mermaid-flowchart": "generic {diamond} — no markers",
    },
  },
  {
    capability: "Task subtypes (user, service, script, send, receive)",
    notes: {
      "process-map": "✓ user, service, script, send, receive, manual, business rule",
      "dfki-7699": "proposed via optional detailed syntax",
      "derari": "✓ user, service, send, receive, and more",
      "plantuml": "not natively differentiated",
      "mermaid-flowchart": "label convention only",
    },
  },
  {
    capability: "Pools and swim lanes",
    notes: {
      "process-map": "✓ pool { lane { } } blocks",
      "dfki-7699": "proposed via detailed syntax; original issue shows pool attributes",
      "derari": "✓ indented pool / lane blocks",
      "plantuml": "| Swimlane | partitions",
      "mermaid-flowchart": "subgraph only — not BPMN pools",
    },
  },
  {
    capability: "Message flows between pools",
    notes: {
      "process-map": "✓ ~~> operator",
      "dfki-7699": "proposed",
      "derari": "✓ pool-to-event links",
      "plantuml": "not native BPMN message flow",
      "mermaid-flowchart": "not representable",
    },
  },
  {
    capability: "No XML authoring",
    notes: {
      "process-map": "✓",
      "dfki-7699": "✓ (proposed text DSL)",
      "derari": "✓ (XML import/export available)",
      "plantuml": "✓",
      "mermaid-flowchart": "✓",
    },
  },
  {
    capability: "No bpmn-js / server-side dependency",
    notes: {
      "process-map": "✓ pure-JS SVG renderer",
      "dfki-7699": "✓ (proposed)",
      "derari": "✓ client-side Mermaid plugin",
      "plantuml": "✗ requires PlantUML server or JAR",
      "mermaid-flowchart": "✓ client-side Mermaid only",
    },
  },
  {
    capability: "Working implementation today",
    notes: {
      "process-map": "✓ prototype — try in Playground",
      "dfki-7699": "community prototype linked; DFKI author’s work not public",
      "derari": "✓ live editor",
      "plantuml": "✓ mature",
      "mermaid-flowchart": "✓ native Mermaid",
    },
  },
  {
    capability: "Conciseness for simple processes",
    notes: {
      "process-map": "high — keyword + id + label per element",
      "dfki-7699": "not settled — concise default layer; detailed tier is more verbose",
      "derari": "high — entity-first, IDs optional",
      "plantuml": "medium — @startuml wrapper + swimlane syntax",
      "mermaid-flowchart": "high — but loses BPMN semantics",
    },
  },
] as const;

// ── Sub-components ────────────────────────────────────────────────────────────

function CodeBlock({ label, tag, tagClass, code, lineCount, charCount }: {
  label: string;
  tag: string;
  tagClass: string;
  code: string;
  lineCount: number;
  charCount: number;
}) {
  return (
    <div className="rounded-lg border border-border overflow-hidden flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-muted/50">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex gap-1.5 shrink-0">
            <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/30" />
            <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/30" />
            <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/30" />
          </div>
          <span className="text-xs font-semibold text-foreground">{label}</span>
        </div>
        <span className={`text-xs px-1.5 py-0.5 rounded border font-mono ${tagClass}`}>{tag}</span>
      </div>
      <pre tabIndex={0} role="group" aria-label={`Code: ${label}`} className="p-4 text-xs font-mono text-foreground bg-card overflow-x-auto leading-relaxed whitespace-pre flex-1">
        {code}
      </pre>
      <div className="flex gap-4 px-4 py-2 border-t border-border bg-muted/30 text-xs text-muted-foreground font-mono">
        <span>{lineCount} lines</span>
        <span>{charCount} chars</span>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function SyntaxComparison() {
  usePageTitle("Syntax comparison");
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">

      {/* Header */}
      <div className="mb-10">
        <h1 className="text-2xl font-bold text-foreground" data-testid="heading-comparison">
          Syntax Comparison
        </h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed max-w-2xl">
           A purchase-request approval process compared across five syntax approaches —{" "}
          <strong className="text-foreground">process-map</strong> (this project),{" "}
          <strong className="text-foreground">PlantUML activity-beta</strong>, and{" "}
          <strong className="text-foreground">Mermaid flowchart</strong> — plus the{" "}
          <strong className="text-foreground">verbatim syntax snippet</strong> from{" "}
          <a href="https://github.com/mermaid-js/mermaid/issues/7699" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground transition-colors">
            DFKI issue #7699
          </a>{" "}
          (the author's later proposed simple/default layer; five elements, not the full process).
           The live @derari prototype is shown separately because its editor uses a broader,
           entity-first syntax than the compact shared example. Each notation has genuine
           strengths — this page is a factual reference, not a sales pitch.
        </p>
        <p className="mt-3 max-w-2xl rounded-md border border-amber-300/60 bg-amber-50/60 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/20 dark:text-amber-200">
          The Workbench includes more example processes beyond purchase
          approval. They exercise this documented descriptive subset; authored examples are not evidence of full BPMN
          conformance or universal process coverage.
        </p>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground">
          <a
            href="https://github.com/mermaid-js/mermaid/issues/7699"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            Mermaid issue #7699 <ExternalLink size={11} />
          </a>
          <span>·</span>
          <a
            href="https://plantuml.com/activity-diagram-beta"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            PlantUML activity-beta docs <ExternalLink size={11} />
          </a>
          <span>·</span>
          <a
            href="https://mermaid.js.org/syntax/flowchart.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            Mermaid flowchart docs <ExternalLink size={11} />
          </a>
        </div>
      </div>

      {/* The process being compared */}
      <section className="mb-12">
        <h2 className="text-base font-semibold text-foreground mb-1" data-testid="heading-process">
          The process
        </h2>
        <p className="text-xs text-muted-foreground mb-6 max-w-2xl leading-relaxed">
           A requester raises a purchase request; a manager reviews it and either approves (creating
          a purchase order) or rejects it (notifying the requester). The process-map, PlantUML, and
          Mermaid flowchart columns each render this full process: one start event, two end events,
          four tasks, one exclusive gateway, and seven sequence flows. The DFKI #7699 column shows
          the author's later, verbatim simple/default snippet from the issue — five elements covering
           a simplified approval/rejection branch. The @derari column is a representative
           transcription from the live editor and covers the four syntax categories independently:
           linear flow, gateway split, pool/lane structure, and message flow.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {SYNTAXES.map(s => (
            <CodeBlock
              key={s.id}
              label={s.label}
              tag={s.tag}
              tagClass={s.tagClass}
              code={s.code}
              lineCount={s.lineCount}
              charCount={s.charCount}
            />
          ))}
        </div>
      </section>

      {/* Strengths and trade-offs */}
      <section className="mb-12">
        <h2 className="text-base font-semibold text-foreground mb-1" data-testid="heading-strengths">
          Strengths and trade-offs
        </h2>
        <p className="text-xs text-muted-foreground mb-6 max-w-2xl leading-relaxed">
          Each notation occupies a different point in the trade-off space. Choose the one whose
          strengths match your documentation workflow.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SYNTAXES.map(s => (
            <div key={s.id} className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-2 mb-3">
                <span className="text-sm font-semibold text-foreground">{s.label}</span>
                <span className={`text-xs px-1.5 py-0.5 rounded border font-mono ${s.tagClass}`}>{s.tag}</span>
              </div>
              <div className="mb-3">
                <p className="text-xs font-semibold text-foreground mb-1.5 uppercase tracking-wide">Strengths</p>
                <ul className="flex flex-col gap-1">
                  {s.strengths.map((pt, i) => (
                    <li key={i} className="text-xs text-muted-foreground leading-relaxed flex gap-2">
                      <span className="text-primary shrink-0 mt-0.5">+</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground mb-1.5 uppercase tracking-wide">Trade-offs</p>
                <ul className="flex flex-col gap-1">
                  {s.tradeoffs.map((pt, i) => (
                    <li key={i} className="text-xs text-muted-foreground leading-relaxed flex gap-2">
                      <span className="text-muted-foreground shrink-0 mt-0.5">–</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Capability matrix */}
      <section className="mb-12">
        <h2 className="text-base font-semibold text-foreground mb-1" id="capability-matrix" data-testid="heading-matrix">
          Capability matrix
        </h2>
        <p className="text-xs text-muted-foreground mb-6 max-w-2xl leading-relaxed">
          Feature-by-feature comparison across all five notations.
          ✓ = supported. ✗ = not supported. All other cells describe the level or caveat.
        </p>
        <div className="rounded-lg border border-border overflow-hidden">
          <div tabIndex={0} role="group" aria-label="Scrolling table" className="overflow-x-auto">
            <table aria-labelledby="capability-matrix" className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide min-w-[180px]">Capability</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide min-w-[140px]">process-map</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide min-w-[140px]">DFKI #7699</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide min-w-[140px]">@derari</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide min-w-[140px]">PlantUML</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide min-w-[140px]">Mermaid flowchart</th>
                </tr>
              </thead>
              <tbody>
                {CAPABILITY_MATRIX.map((row, i) => (
                  <tr key={i} className={`border-b border-border last:border-0 ${i % 2 === 0 ? "bg-card" : "bg-muted/10"}`}>
                    <th scope="row" className="px-4 py-3 text-left font-semibold text-foreground align-top leading-relaxed">{row.capability}</th>
                    <td className="px-4 py-3 text-muted-foreground align-top leading-relaxed">{row.notes["process-map"]}</td>
                    <td className="px-4 py-3 text-muted-foreground align-top leading-relaxed">{row.notes["dfki-7699"]}</td>
                    <td className="px-4 py-3 text-muted-foreground align-top leading-relaxed">{row.notes["derari"]}</td>
                    <td className="px-4 py-3 text-muted-foreground align-top leading-relaxed">{row.notes["plantuml"]}</td>
                    <td className="px-4 py-3 text-muted-foreground align-top leading-relaxed">{row.notes["mermaid-flowchart"]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Context and methodology */}
      <section className="mb-12">
        <h2 className="text-base font-semibold text-foreground mb-1" data-testid="heading-context">
          Context and methodology
        </h2>
        <p className="text-xs text-muted-foreground mb-4 max-w-2xl leading-relaxed">
          This comparison is maintained by the BPMN for Mermaid project. The process-map, PlantUML, and
          Mermaid flowchart examples are hand-written for the same notional process and verified to
          be syntactically valid in their respective parsers. The DFKI #7699 column reproduces one
          complete, later author-authored fenced example from the issue exactly — no elements were
           added, combined, or paraphrased. The @derari examples are representative snippets
           transcribed from the live editor's bundled example, not a single shared process. The
           prototype uses a regex parser, supports BPMN XML import, and defaults to ELK auto layout.
           @derari signalled PR intent on 2026-07-31; no PR existed as of 2026-08-21. This remains
           a live external prototype, not a released Mermaid core parser.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
          <div className="p-4 rounded-lg border border-border bg-card">
            <p className="text-xs font-semibold text-foreground mb-1.5">DFKI #7699 example source</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              The DFKI column is the <strong className="text-foreground">complete verbatim simple/default example</strong> from{" "}
              <a href="https://github.com/mermaid-js/mermaid/issues/7699" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 inline-flex items-center gap-1">
                Mermaid issue #7699 <ExternalLink size={10} />
              </a>{" "}
              — the later 2026-05-24 author update by Andreas Emrich. It is reproduced exactly, with
              nothing added, combined, or paraphrased. The issue also includes earlier detailed and
              pool examples. The cited Emrich &amp; Hollax 2025 paper remains described there as in
              preparation. The automated source recheck on {sourceBaseline.reviewedAt} found no newer
              DOI or preprint link in the issue material reviewed. Publication status remains
              unverified; the check cannot prove that no DOI or preprint exists.
            </p>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              A separate contributor, @filipsajdak, linked a native BPMN PR series on September 10.
              The series is tracked in{" "}
              <a href="https://github.com/mermaid-js/mermaid/issues/8160" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                Mermaid issue #8160
              </a>. The tracking issue closed on December 12, 2026. The diagram and syntax
              documentation pull requests (#8166 and #8167) remained open on December 22.
              The contributor's acknowledgment of this project does not establish maintainer endorsement. The same contributor later opened{" "}
              <a href="https://github.com/mermaid-js/mermaid/issues/9252" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                issue #9252
              </a>, which proposes a first-party Mermaid 13 BPMN diagram with the <code>bpmn-beta</code> keyword. It
              was open and undecided on December 31, 2026. This project moved to <code>process-map</code> in
              version 0.4.0 to leave that keyword free. Another contributor, @akdkara, has shared a{" "}
              <a href="https://github.com/akdkara/mermaid-bpmn/tree/feature/7699_bpmn-diagram" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                working branch
              </a>{" "}
              there that follows the proposed syntax. It is not a Mermaid release, and this page does not test it. This project's parser also reads that spelling.
            </p>
          </div>
          <div className="p-4 rounded-lg border border-border bg-card">
            <p className="text-xs font-semibold text-foreground mb-1.5">@derari live prototype</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              The @derari syntax column is based on the{" "}
              <a href="https://derari.github.io/mermaid-bpmn/editor.html" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 inline-flex items-center gap-1">
                live editor <ExternalLink size={10} />
              </a>
              {" "}checked 2026-08-21. Its technical approach is a regex parser with BPMN XML import
              and ELK-based auto layout. The author signalled PR intent on 2026-07-31; no PR against
              Mermaid existed at the review date.
            </p>
          </div>
          <div className="p-4 rounded-lg border border-border bg-card">
            <p className="text-xs font-semibold text-foreground mb-1.5">LLM-friendliness research</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
                Brissard, Cuppens, and Zouaq (Polytechnique Montréal,{" "}
                <a
                  href="https://arxiv.org/abs/2507.11356"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline underline-offset-2"
                >
                  arXiv 2507.11356
                </a>
                ) empirically
              compared nine Process Model Representations for LLM-based process modeling. Mermaid
              scored highest across six criteria (token compactness, expressivity, human readability,
              visualization, usability, extensibility). process-map is designed to preserve that
              LLM-readability advantage while adding BPMN semantic precision.
            </p>
          </div>
        </div>
      </section>

      {/* CTAs */}
      <section>
        <h2 className="text-base font-semibold text-foreground mb-4" data-testid="heading-next">
          Try it or contribute
        </h2>
        <div className="flex flex-wrap gap-3">
          <Link href="/playground" className="forge-btn-primary inline-flex items-center gap-2 text-xs">
            Try process-map in the Playground
          </Link>
          <a
            href="https://github.com/mermaid-js/mermaid/issues/7699"
            target="_blank"
            rel="noopener noreferrer"
            className="forge-btn-secondary inline-flex items-center gap-2 text-xs"
          >
            View Mermaid issue #7699 <ExternalLink size={11} />
          </a>
          <Link href="/dsl" className="forge-btn-secondary inline-flex items-center gap-2 text-xs">
            process-map DSL Reference
          </Link>
        </div>
      </section>
    </div>
  );
}
