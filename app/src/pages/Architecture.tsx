import { DependencyFlowDiagram } from "@/components/skills/DependencyFlowDiagram";
import { usePageTitle } from "@/hooks/usePageTitle";

type Status = "planned" | "prototype" | "in-progress";

interface Module {
  name: string;
  file: string;
  responsibility: string;
  status: Status;
  notes: string;
}

const MODULES: Module[] = [
  {
    name: "Detector",
    file: "bpmn-detector.ts",
    responsibility: "Recognize the process-map header and route the diagram to this plugin.",
    status: "in-progress",
    notes: "DETECTOR_KEY = 'process-map'. Skips front matter, directives and comments."
  },
  {
    name: "Grammar / Parser",
    file: "bpmn-parser.ts",
    responsibility: "Turn text into a typed model. Read or report every line.",
    status: "in-progress",
    notes: "Hand-written. parseSource returns the model and all issues with line and column. Reads the spelling proposed for Mermaid too."
  },
  {
    name: "DiagramDB",
    file: "bpmn-db.ts",
    responsibility: "Hold the BPMN graph: nodes, flows, pools, lanes, groups and titles.",
    status: "in-progress",
    notes: "BpmnDb class with typed add and get methods."
  },
  {
    name: "Validation",
    file: "bpmn-validate.ts",
    responsibility: "Warn about flows that break BPMN rules.",
    status: "in-progress",
    notes: "For example a sequence flow between pools or a message on a gateway."
  },
  {
    name: "Layout Engine",
    file: "bpmn-layout.ts",
    responsibility: "Place elements and route connectors.",
    status: "in-progress",
    notes: "One column grid across pools and lanes. bpmn-router.ts routes orthogonal connectors. bpmn-text.ts wraps labels."
  },
  {
    name: "Scene",
    file: "bpmn-scene.ts",
    responsibility: "Decide what every element looks like.",
    status: "in-progress",
    notes: "One list of drawing primitives for both outputs. The PAINT table names the CSS classes."
  },
  {
    name: "Renderer",
    file: "bpmn-renderer.tsx",
    responsibility: "Draw the scene as SVG in the playground.",
    status: "in-progress",
    notes: "React component with accessible, focusable nodes."
  },
  {
    name: "Text Drawing",
    file: "bpmn-ascii.ts",
    responsibility: "Draw the process in characters, for terminals, code comments and pull requests.",
    status: "in-progress",
    notes: "Keeps the arrangement of the layout and finds new distances in character cells. The plugin and the playground share it."
  },
  {
    name: "Shape Library",
    file: "bpmn-shapes.ts",
    responsibility: "Shared dimensions for shapes.",
    status: "in-progress",
    notes: "Used by layout and scene."
  },
  {
    name: "Mermaid Plugin",
    file: "bpmn-plugin.ts",
    responsibility: "Connect the pipeline to Mermaid 13.",
    status: "in-progress",
    notes: "DiagramPlugin with SVG and text output, registered with mermaid.registerPlugins()."
  },
  {
    name: "Editor Support",
    file: "bpmn-language.ts",
    responsibility: "Give editors errors, hover, completion, rename, outline and highlighting.",
    status: "in-progress",
    notes: "A facet for Mermaid's language service. bpmn-analyze.ts holds the diagnosis it shares with the plugin."
  },
  {
    name: "Styles",
    file: "bpmn-styles.ts",
    responsibility: "Build the playground stylesheet. In Mermaid, colors come from the host theme.",
    status: "in-progress",
    notes: "getStyles(BpmnThemeOptions) generates CSS from the PAINT table."
  },
  {
    name: "Accessibility",
    file: "bpmn-plugin.ts",
    responsibility: "Support accTitle and accDescr. Name the diagram and its elements.",
    status: "in-progress",
    notes: "SVG title and desc, aria-labelledby, and a label on each item. Colors, names and text spacing are measured in every theme. No screen reader study yet."
  },
  {
    name: "Examples",
    file: "examples/",
    responsibility: "Canonical .mmd files for docs, tests and the playground.",
    status: "in-progress",
    notes: "16 examples in app/examples, imported with Vite ?raw."
  },
  {
    name: "Tests",
    file: "src/lib/__tests__/",
    responsibility: "Parser, layout, renderer and Mermaid host tests.",
    status: "in-progress",
    notes: "Run pnpm test in app/. Browser tests are in app/e2e. No pixel comparison in this folder."
  },
  {
    name: "Docs",
    file: "src/pages/",
    responsibility: "Syntax reference, coverage table, roadmap and contributor guidance.",
    status: "in-progress",
    notes: "This site is the living documentation."
  },
];

const STATUS_COLORS: Record<Status, string> = {
  planned: "text-muted-foreground bg-muted border-border",
  prototype: "text-accent-foreground bg-accent border-accent-border",
  "in-progress": "text-primary bg-primary/10 border-primary/30",
};

const STATUS_LABELS: Record<Status, string> = {
  planned: "Planned",
  prototype: "Prototype",
  "in-progress": "In Progress",
};

const REPO_SHAPE = `mermaid-diagram-bpmn/          (selected files)
  app/
    src/
      lib/
        bpmn-detector.ts     ← detect()
        bpmn-parser.ts       ← parseSource(source), parse(source)
        bpmn-db.ts           ← BpmnDb
        bpmn-validate.ts     ← validate(db)
        bpmn-layout.ts       ← layoutGraph(db)
        bpmn-router.ts       ← connector routing
        bpmn-text.ts         ← label wrapping
        bpmn-scene.ts        ← drawing primitives, PAINT
        bpmn-ascii.ts        ← drawInCells(db, layout)
        bpmn-analyze.ts      ← shared diagnosis
        bpmn-plugin.ts       ← Mermaid 13 DiagramPlugin
        bpmn-language.ts     ← editor support
        bpmn-renderer.tsx    ← <BpmnRenderer source={...} />
        bpmn-styles.ts       ← getStyles(BpmnThemeOptions)
        __tests__/
      pages/                 ← site pages
    examples/                ← canonical .mmd files
    docs/                    ← DSL spec, decisions, coverage
  lib/bpmn-plugin/           ← npm package source
  skills/                    ← BP-SKILL packages`;

export default function Architecture() {
  usePageTitle("Architecture");
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="mb-10">
        <h1 className="text-2xl font-bold text-foreground" data-testid="heading-architecture">
          Architecture & Workstreams
        </h1>
        <p className="mt-2 text-sm text-muted-foreground max-w-2xl leading-relaxed">
          A proper Mermaid diagram type requires a defined set of modules working together.
          This map shows the target architecture for <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded">mermaid-diagram-bpmn</code> and
          the current development status of each layer.
        </p>
      </div>

      {/* Status legend */}
      <div className="flex flex-wrap gap-3 mb-8">
        {(Object.keys(STATUS_LABELS) as Status[]).map(s => (
          <span key={s} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${STATUS_COLORS[s]}`}>
            {STATUS_LABELS[s]}
          </span>
        ))}
      </div>

      {/* Module table */}
      <div className="rounded-lg border border-border overflow-hidden mb-12">
        <div tabIndex={0} role="group" aria-label="Scrolling table" className="overflow-x-auto">
          <table aria-label="Modules" className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide w-36">Module</th>
                <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Responsibility</th>
                <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide w-28 hidden lg:table-cell">Target file</th>
                <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide w-28">Status</th>
              </tr>
            </thead>
            <tbody>
              {MODULES.map((mod, i) => (
                <tr
                  key={mod.name}
                  className={`border-b border-border last:border-0 ${i % 2 === 0 ? "bg-card" : "bg-muted/10"}`}
                  data-testid={`row-module-${mod.name.toLowerCase().replace(/\s+/g, '-')}`}
                >
                  <th scope="row" className="px-4 py-3 text-left font-semibold text-foreground text-sm align-top">{mod.name}</th>
                  <td className="px-4 py-3 align-top">
                    <p className="text-xs text-foreground leading-relaxed">{mod.responsibility}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{mod.notes}</p>
                  </td>
                  <td className="px-4 py-3 align-top hidden lg:table-cell">
                    <code className="text-xs font-mono text-muted-foreground">{mod.file}</code>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${STATUS_COLORS[mod.status]}`}>
                      {STATUS_LABELS[mod.status]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Repo shape */}
      <div>
        <h2 className="text-base font-semibold text-foreground mb-4" data-testid="heading-repo-shape">
          Current repository shape
        </h2>
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border bg-muted/50">
            <span className="text-xs font-mono text-muted-foreground">mermaid-diagram-bpmn / directory structure</span>
          </div>
          <pre tabIndex={0} role="group" aria-label="Code: directory structure" className="p-4 text-xs font-mono text-foreground bg-card overflow-x-auto leading-relaxed whitespace-pre" data-testid="code-repo-shape">
            {REPO_SHAPE}
          </pre>
        </div>
      </div>

      {/* Skill dependencies */}
      <section className="mt-12" aria-labelledby="skill-dependencies">
        <h2 id="skill-dependencies" className="text-base font-semibold text-foreground mb-2">
          How the 15 process skills depend on each other
        </h2>
        <p className="text-xs text-muted-foreground mb-4 max-w-2xl leading-relaxed">
          The skill suite is separate from the diagram code. An arrow runs from a skill to one that needs its result, as
          the <code className="font-mono bg-muted px-1 py-0.5 rounded">depends_on</code> field of each SKILL.md says.
          Select a skill to open its page.
        </p>
        <DependencyFlowDiagram />
      </section>

      {/* Integration note */}
      <div className="mt-8 p-5 rounded-lg border border-border bg-card">
        <p className="text-sm font-medium text-foreground mb-2">How it plugs into Mermaid</p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Mermaid 13 loads third-party diagrams registered with <code className="font-mono bg-muted px-1 py-0.5 rounded">mermaid.registerPlugins()</code>.
          The <code className="font-mono bg-muted px-1 py-0.5 rounded">process-map</code> plugin
          uses a separate model for each render. Mermaid 13 supplies the SVG writer and theme. The same drawing can also be made in plain characters, for places that show text only.
          It stays a plugin of its own, and version 1.0 will freeze the syntax.
        </p>
        <div className="flex flex-wrap gap-2 mt-3 text-[10px] font-mono">
          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
            npm 0.4.1 · Mermaid 13
          </span>
          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
            Legacy npm 0.1.1 · Mermaid 12.4.1
          </span>
        </div>
      </div>

      {/* System combination thesis */}
      <div className="mt-6 p-5 rounded-lg border border-border bg-card">
        <p className="text-sm font-medium text-foreground mb-3">The defensible system combination</p>
        <p className="text-xs text-muted-foreground leading-relaxed mb-4">
          The value of this project is not in any single layer — BPMN is a public standard, Mermaid already exists, SVG rendering is well-understood.
          The value is in the <strong className="text-foreground">specific combination and pipeline</strong>:
        </p>
        <ol className="flex flex-col gap-2">
          {[
            ["DSL", "A readable, Mermaid-native process-map syntax — human-readable, Markdown-compatible, AI-generatable, and semantically richer than a generic flowchart."],
            ["Parser", "Converts DSL text into a structured BPMN data model. Reports every line it cannot read, and warns about flows that break BPMN rules."],
            ["BpmnDb", "Parser-independent representation of nodes, flows, pools, lanes, and metadata. Renderer-independent — supports future parser and layout backends without rewriting downstream layers."],
            ["Layout engine", "Deterministic placement on one column grid across pools and lanes, with routed connectors. Vertical layout is not supported."],
            ["SVG output", "Draws BPMN-style shapes for the documented subset from one scene, with no bpmn-js runtime dependency. Accessible SVG with role, title, and desc."],
            ["Playground", "Analysts can edit examples, inspect errors, pan, zoom and recover drafts. User testing is still needed."],
            ["Docs & contribution framework", "Roadmap, DSL reference, architecture docs, and a progressive contribution path with a Mermaid 13 plugin."],
          ].map(([name, desc], i) => (
            <li key={name} className="flex gap-3 text-xs">
              <span className="font-mono text-primary font-bold shrink-0 w-4">{i + 1}.</span>
              <span><strong className="text-foreground">{name}</strong> — <span className="text-muted-foreground">{desc}</span></span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
