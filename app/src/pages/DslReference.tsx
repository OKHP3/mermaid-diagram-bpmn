import { ExternalLinkAnchor } from "@/components/ExternalLinkAnchor";
import { ACTIVITY_MARKERS, DATA_ROLES, EVENT_TRIGGERS, GLOBAL_TASK_TYPES, KEYWORDS, TASK_TYPES } from "@/lib/bpmn-parser";
import { usePageTitle } from "@/hooks/usePageTitle";

interface Row {
  syntax: string;
  description: string;
  example?: string;
}

// The word lists and the trigger table come from the parser, so this page cannot
// fall behind it. The spec of record is app/docs/dsl-spec.md.

/** Words of the other spelling. They are listed in their own section. */
const ALIASES = new Set(["data-input", "data-output", "data-collection", "data-store"]);

const KEYWORD_NOTES: Record<string, { description: string; example: string }> = {
  pool: { description: "A participant. Stands at the top level. Without a block, its process is not shown.", example: 'pool courier "Courier"' },
  lane: { description: "A role inside a pool, sub-process or call. One level deep.", example: 'lane sales "Sales" {' },
  group: { description: "Dash-dot frame around the elements in its block. No effect on the flow.", example: 'group g1 "Billing" {' },
  start: { description: "Start event: one thin ring.", example: 'start s1 "Order Placed"' },
  end: { description: "End event: one thick ring.", example: 'end e1 "Order Complete"' },
  intermediate: { description: "Waits for something: two thin rings.", example: 'intermediate:timer i1 "One Day"' },
  throw: { description: "Makes something happen: two thin rings, filled marker.", example: 'throw:message i2 "Notify"' },
  boundary: { description: "On the border of an activity. Name the activity after on.", example: 'boundary:error b1 "Declined" on t1' },
  task: { description: "Task. Add a type after a colon for a marker.", example: 'task:user t1 "Review Request"' },
  subprocess: { description: "Sub-process: collapsed, or expanded when it has a block.", example: 'subprocess sp1 "Fulfill Order"' },
  call: { description: "Call activity: thick border, runs a process defined elsewhere. Takes a block too.", example: 'call c1 "Run Credit Check"' },
  xor: { description: "Exclusive gateway: one path.", example: 'xor g1 "Approved?"' },
  and: { description: "Parallel gateway: all paths.", example: 'and g2 "Split Work"' },
  or: { description: "Inclusive gateway: one or more paths.", example: 'or g3 "Which Channels?"' },
  "event-gateway": { description: "Event-based gateway: the first event decides.", example: 'event-gateway g4 "Wait for Reply"' },
  complex: { description: "Complex gateway.", example: 'complex g5 "Quorum?"' },
  note: { description: "Text annotation.", example: 'note n1 "See the refund policy"' },
  data: { description: "Data object. Takes the roles listed below.", example: 'data d1 "Claim File"' },
  store: { description: "Data store.", example: 'store db1 "Policy Records"' },
};

const NODE_TYPES: Row[] = Object.keys(KEYWORDS)
  .filter((word) => !ALIASES.has(word))
  .map((word) => ({ syntax: word, description: KEYWORD_NOTES[word]?.description ?? "", example: KEYWORD_NOTES[word]?.example }));

const TASK_NOTES: Record<string, string> = {
  user: "Person marker.",
  service: "Gear marker.",
  script: "Script marker.",
  send: "Filled envelope.",
  receive: "Open envelope.",
  manual: "Hand marker.",
  rule: "Table marker (business rule).",
};

const MARKER_NOTES: Record<string, string> = {
  loop: "Repeats until it is done. A line that curls back.",
  parallel: "Once for each item, all at the same time. Three upright lines.",
  sequential: "Once for each item, one after the other. Three level lines.",
  compensation: "Undoes another activity. Two triangles that point left.",
};

const MARKER_ROWS: Row[] = ACTIVITY_MARKERS.map((word) => ({ syntax: `task t1 "..." ${word}`, description: MARKER_NOTES[word] ?? "" }));

const TYPE_ROWS: Row[] = [
  ...TASK_TYPES.map((type) => ({ syntax: `task:${type}`, description: TASK_NOTES[type] ?? "", example: undefined })),
  ...GLOBAL_TASK_TYPES.map((type) => ({
    syntax: `call:${type}`,
    description: type === "task" ? "Runs a task without a type that is defined elsewhere." : `Runs a ${type === "rule" ? "business rule" : type} task that is defined elsewhere.`,
    example: undefined,
  })),
  ...DATA_ROLES.map((role) => ({
    syntax: `data:${role}`,
    description: role === "collection" ? "Data object with three bars." : `Data ${role}, marked with an arrow.`,
    example: undefined,
  })),
];

const POSITIONS = ["start", "intermediate", "throw", "boundary", "end"] as const;

const FLOW_OPERATORS: Row[] = [
  { syntax: "<from> --> <to>", description: "Sequence flow: solid line, filled arrowhead.", example: "s1 --> t1" },
  { syntax: '<from> --> <to>: "<label>"', description: "Conditional flow. From an activity it starts with a small diamond.", example: 'g1 --> t2: "yes"' },
  { syntax: "<from> ==> <to>", description: "Default flow: a slash at the start. Use it on a gateway's fallback path.", example: "g1 ==> t3" },
  { syntax: "<from> ~~> <to>", description: "Message flow: dashed line, open arrowhead. Top level only. Either end can be a pool.", example: "t1 ~~> courier" },
  { syntax: "<from> --- <to>", description: "Association: dotted line.", example: "n1 --- t1" },
  { syntax: "<from> ..> <to>", description: "Association with a direction, for data.", example: "d1 ..> t1" },
  { syntax: "<a> --> <b> --> <c>", description: "A chain. A label belongs to the last flow.", example: "s1 --> t1 --> e1" },
  { syntax: "-->|yes|  or  -- yes -->", description: "A label on the arrow, as in Mermaid flowcharts.", example: "g1 -->|yes| t2" },
];

const DIRECTIVES: Row[] = [
  { syntax: "title <text>", description: "Drawn above the diagram. A title in front matter wins.", example: "title Purchase approval" },
  { syntax: "accTitle: <text>", description: "Accessible name, emitted as <title> in the SVG.", example: "accTitle: Purchase Order Approval" },
  { syntax: "accDescr: <text>", description: "Accessible description, emitted as <desc> in the SVG.", example: "accDescr: A manager approves or rejects." },
  { syntax: "accDescr { <text> }", description: "The same, over several lines." },
  { syntax: "%% <comment>", description: "Comment, on its own line or after a statement." },
];

const LEVEL_ROWS: Row[] = [
  { syntax: "credit@{ view: collapsed }", description: "Draws the sub-process or call credit closed, with a plus. view: expanded opens one that an option folds.", example: undefined },
  { syntax: 'click t1 href "process-story.md#act-001" "Why this step"', description: "Links an event, activity or gateway to a page. The second text is the tooltip, and is optional. Needs plugin 0.3.0 or later.", example: undefined },
];

const OTHER_SPELLING: [string, string][] = [
  ['start:message s1 "..."', 'start message s1 "..."'],
  ['task:user t1 "..."', 'user task t1 "..."'],
  ["data:input d1", "data-input d1"],
  ['pool p "P" { ... }', 'pool p "P" with indented contents'],
  ['boundary:timer b1 "..." on t1', "boundary timer b1 indented under the activity"],
  ["a ~~> b", "a -.-> b"],
  ["a --- b", "a ... b"],
];

const OPTIONS: Row[] = [
  { syntax: "fontSize", description: "Size of element labels in pixels. Shapes scale with it. Default: from the theme." },
  { syntax: "rankSpacing", description: "Least space between columns. Default: 36." },
  { syntax: "nodeSpacing", description: "Least space between rows. Default: 22." },
  { syntax: "useMaxWidth", description: "Scale down to the width of the page. Default: true." },
  { syntax: "depth", description: "How many levels of sub-process to draw open. 0 folds them all. Default: all." },
  { syntax: "focus", description: "Id of a sub-process or call to draw as a page of its own." },
];

const ERRORS: Row[] = [
  { syntax: "Error", description: "Stops the drawing. Unknown words, unterminated labels, undeclared or duplicate ids, unmatched braces and blocks in the wrong place. Each has a code, a line, a column and a message." },
  { syntax: "Warning", description: "Comes with a drawing. The text is readable but a BPMN reader would object, for example to a sequence flow between pools or a message on a gateway." },
];

const NOT_HERE: string[] = [
  "Event sub-processes", "Transactions", "Ad-hoc sub-processes", "Nested lanes",
  "Vertical layout", "Choreography diagrams", "Conversation diagrams", "BPMN XML", "Execution semantics",
];

const FULL_EXAMPLE = `process-map
title Purchase approval
accTitle: Purchase Request Approval
accDescr: A manager reviews a request and either approves or rejects it.

start s1 "Request Raised"
task:user t1 "Review Request"
xor g1 "Approved?"
end e1 "Approved"
end e2 "Rejected"

s1 --> t1 --> g1
g1 --> e1: "yes"
g1 ==> e2: "no"`;

const BOUNDARY_EXAMPLE = `process-map
start s1 "Order Received"
task:service t1 "Charge Card"
boundary:error b1 "Card declined" on t1
boundary:timer b2 "30 seconds" on t1 non-interrupting
task:user t2 "Ask for Another Card"
task:send t3 "Send Progress Notice"
end e1 "Paid"
end e2 "Waiting for Customer"
end e3 "Notice Sent"

s1 --> t1 --> e1
b1 --> t2 --> e2
b2 --> t3 --> e3`;

const SUBPROCESS_EXAMPLE = `process-map
start s1 "Claim Received"
subprocess sp1 "Assess Damage" {
  start a1
  task:user a2 "Inspect Photos"
  end a3
  a1 --> a2 --> a3
}
end e1 "Assessed"
s1 --> sp1 --> e1`;

const POOL_EXAMPLE = `process-map
pool shop "Web Shop" {
  lane sales "Sales" {
    start s1 "Order Received"
    task:user t1 "Check Order"
  }
  lane stock "Warehouse" {
    task:send t2 "Book Courier"
    end e1 "Shipped"
  }
  s1 --> t1 --> t2 --> e1
}

pool courier "Courier"

t2 ~~> courier: "pickup request"`;

function RefTable({ label, rows }: { label: string; rows: Row[] }) {
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div tabIndex={0} role="group" aria-label="Scrolling table" className="overflow-x-auto">
        <table aria-label={label} className="w-full text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th scope="col" className="text-left px-4 py-2.5 font-semibold text-muted-foreground uppercase tracking-wide">Syntax</th>
              <th scope="col" className="text-left px-4 py-2.5 font-semibold text-muted-foreground uppercase tracking-wide">Description</th>
              <th scope="col" className="text-left px-4 py-2.5 font-semibold text-muted-foreground uppercase tracking-wide hidden md:table-cell">Example</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className={`border-b border-border last:border-0 ${i % 2 === 0 ? "bg-card" : "bg-muted/10"}`}>
                <th scope="row" className="px-4 py-2.5 text-left font-mono font-normal text-primary align-top whitespace-nowrap">{row.syntax}</th>
                <td className="px-4 py-2.5 text-foreground align-top leading-relaxed">{row.description}</td>
                {row.example && (
                  <td className="px-4 py-2.5 font-mono text-muted-foreground align-top hidden md:table-cell whitespace-nowrap">{row.example}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border bg-muted/50">
        <div className="flex gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/30" />
          <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/30" />
          <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/30" />
        </div>
        <span className="text-xs font-mono text-muted-foreground">{title}</span>
      </div>
      <pre tabIndex={0} role="group" aria-label={`Code: ${title}`} className="p-4 text-xs font-mono text-foreground bg-card overflow-x-auto leading-relaxed whitespace-pre">
        {code}
      </pre>
    </div>
  );
}

const CODE = "font-mono bg-muted px-1 py-0.5 rounded";
const NOTE = "text-xs text-muted-foreground leading-relaxed";

export default function DslReference() {
  usePageTitle("DSL reference");
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="mb-10">
        <h1 className="text-2xl font-bold text-foreground" data-testid="heading-dsl">
          DSL Reference
        </h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed max-w-2xl">
          <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded">process-map</code> describes a documented BPMN 2.0 descriptive subset
          in Mermaid-style text. Every line is either understood or reported with its line and column, all in one pass.
          The syntax may still change before version 1.0.
        </p>
      </div>

      {/* Header keyword */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-header">Diagram header</h2>
        <div className="rounded-lg border border-border overflow-hidden">
          <pre className="px-4 py-3 bg-card text-sm font-mono text-primary">process-map</pre>
        </div>
        <p className={`${NOTE} mt-2`}>
          The first statement. Front matter, <code className={CODE}>{"%%{init: ...}%%"}</code> directives and comments may come before it.
          Write one statement per line. The diagram is drawn left to right: <code className={CODE}>process-map LR</code> is accepted,
          and any other direction gives a warning. Until version 0.3.0 the first word was <code className={CODE}>bpmn-beta</code>.
          It is still read, with a warning, because Mermaid's own BPMN diagram is proposed with it.
        </p>
      </section>

      {/* Directives */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-directives">Title, accessibility and comments</h2>
        <RefTable label="Title, accessibility and comments" rows={DIRECTIVES} />
      </section>

      {/* Node types */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-nodes">Elements</h2>
        <p className={`${NOTE} mb-3`}>
          Pattern: <code className={CODE}>{"<keyword>[:<type>] <id> \"<label>\""}</code>.
          Ids are letters, digits, <code className={CODE}>_</code> and <code className={CODE}>-</code> between them, in any script.
          Labels are quoted. Long labels wrap. Use <code className={CODE}>\n</code> for a line break
          and <code className={CODE}>#quot;</code> for a double quote. Id and label are both optional.
        </p>
        <RefTable label="Elements" rows={NODE_TYPES} />
        <h3 className="text-sm font-semibold text-foreground mt-6 mb-3">Task types and data roles</h3>
        <RefTable label="Task types and data roles" rows={TYPE_ROWS} />
        <h3 className="text-sm font-semibold text-foreground mt-6 mb-3">Markers on activities</h3>
        <p className={`${NOTE} mb-3`}>
          Write them after the label of a task, sub-process or call. An activity repeats in one way at most.
        </p>
        <RefTable label="Markers on activities" rows={MARKER_ROWS} />
      </section>

      {/* Events */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-triggers">Event triggers</h2>
        <p className={`${NOTE} mb-3`}>
          Add a trigger after a colon, as in <code className={CODE}>start:timer</code>. The parser reports a trigger
          that BPMN does not draw in that position.
        </p>
        <div className="rounded-lg border border-border overflow-hidden">
          <div tabIndex={0} role="group" aria-label="Scrolling table" className="overflow-x-auto">
            <table aria-label="Event triggers" className="w-full text-xs" data-testid="table-triggers">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th scope="col" className="text-left px-4 py-2.5 font-semibold text-muted-foreground uppercase tracking-wide">Trigger</th>
                  {POSITIONS.map((position) => (
                    <th key={position} scope="col" className="text-left px-4 py-2.5 font-semibold text-muted-foreground uppercase tracking-wide">{position}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(EVENT_TRIGGERS).map(([trigger, positions]) => (
                  <tr key={trigger} className="border-b border-border last:border-0 bg-card">
                    <th scope="row" className="text-left px-4 py-2 font-mono font-normal text-primary whitespace-nowrap">{trigger}</th>
                    {POSITIONS.map((position) => (
                      <td key={position} className="px-4 py-2 text-foreground">{positions.includes(position) ? "yes" : ""}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className={`${NOTE} mt-4 mb-3`}>
          A boundary event interrupts its activity unless the line ends in <code className={CODE}>non-interrupting</code>,
          which draws dashed rings.
        </p>
        <CodeBlock title="boundary-events.process-map" code={BOUNDARY_EXAMPLE} />
        <p className={`${NOTE} mt-4 mb-3`}>
          An expanded sub-process holds its own flow. Connect the sub-process itself, not an element inside it.
        </p>
        <CodeBlock title="expanded-subprocess.process-map" code={SUBPROCESS_EXAMPLE} />
      </section>

      {/* Flow operators */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-flows">Flows</h2>
        <RefTable label="Flows" rows={FLOW_OPERATORS} />
      </section>

      {/* Pools and lanes */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-pools">Pools and lanes</h2>
        <p className={`${NOTE} mb-3`}>
          Pools stand at the top level. Lanes stand directly inside a pool, or in the block of a sub-process or call. Elements in a pool but outside its lanes
          go in a lane without a name. Sequence flows stay inside one pool. Message flows join participants and stand
          outside every block with braces.
        </p>
        <CodeBlock title="pool-lane-collaboration.process-map" code={POOL_EXAMPLE} />
      </section>

      {/* Levels and links */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-levels">Levels of detail and links</h2>
        <p className={`${NOTE} mb-3`}>
          Each is a statement on a line of its own. Folding changes what is drawn, and the whole text is still checked.
        </p>
        <RefTable label="Levels of detail and links" rows={LEVEL_ROWS} />
      </section>

      {/* Other spelling */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-other-spelling">The other spelling</h2>
        <p className={`${NOTE} mb-3`}>
          Another spelling, with the first word <code className={CODE}>bpmn-beta</code>, has been proposed for Mermaid itself (
          <ExternalLinkAnchor href="https://github.com/mermaid-js/mermaid/issues/9252" className="underline">issue #9252</ExternalLinkAnchor>
          , open and undecided as of December 23, 2026). The parser reads both and gives the same model.
          This project writes the left column.
        </p>
        <RefTable label="The other spelling" rows={OTHER_SPELLING.map(([ours, theirs]) => ({ syntax: ours, description: theirs }))} />
      </section>

      {/* Options and messages */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-options">Options</h2>
        <p className={`${NOTE} mb-3`}>
          Set them under <code className={CODE}>process-map</code> in Mermaid's configuration or front matter. Colors come from the Mermaid theme.
        </p>
        <RefTable label="Options" rows={OPTIONS} />
        <h2 className="text-base font-semibold text-foreground mt-8 mb-3" data-testid="heading-messages">Errors and warnings</h2>
        <RefTable label="Errors and warnings" rows={ERRORS} />
      </section>

      {/* DSL Principles */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-principles">DSL design principles</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            ["Short explicit ids", "Ids such as s1, t2 and g1 keep flows easy to read."],
            ["Quoted labels", "Labels go in quotes, so they can hold spaces and punctuation."],
            ["Mermaid-like operators", "Flow arrows follow Mermaid conventions so the syntax feels familiar."],
            ["Renderer owns notation", "The text says what happens. The renderer decides how each shape looks."],
            ["Nothing lost in silence", "A misspelled line is an error, not a missing step."],
            ["No micromanagement", "No pixel positions or per-element colors. The layout engine decides."],
          ].map(([title, body]) => (
            <div key={title} className="p-4 rounded-lg border border-border bg-card">
              <p className="text-xs font-semibold text-foreground mb-1">{title}</p>
              <p className={NOTE}>{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Not covered */}
      <section className="mb-10">
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-deferred">Not in the language</h2>
        <div className="flex flex-wrap gap-2">
          {NOT_HERE.map(item => (
            <code key={item} className="px-2.5 py-1 rounded-md bg-muted text-muted-foreground text-xs font-mono border border-border">
              {item}
            </code>
          ))}
        </div>
        <p className={`${NOTE} mt-3`}>
          Each needs a decision before work starts. Writing one of them today gives an error or has no special meaning.
        </p>
      </section>

      {/* Full example */}
      <section>
        <h2 className="text-base font-semibold text-foreground mb-3" data-testid="heading-full-example">Complete worked example</h2>
        <CodeBlock title="approval-process.process-map" code={FULL_EXAMPLE} />
      </section>
    </div>
  );
}
