import React from "react";
import { Link } from "wouter";
import { CheckCheck, FlaskConical, Clock, Wrench, GitBranch, Database, Puzzle, Palette, Shield, AlignVerticalJustifyStart, CircleDot } from "lucide-react";
import { ExternalLinkAnchor, ExternalLinkRow } from "@/components/ExternalLinkAnchor";
import { usePageTitle } from "@/hooks/usePageTitle";

// ─── Version Ladder ────────────────────────────────────────────────────────────

type VersionStatus = "done" | "current" | "planned";

interface VersionStep {
  version: string;
  title: string;
  status: VersionStatus;
  shippedDate?: string;
  deliverables: React.ReactNode[];
}

const VERSION_LADDER: VersionStep[] = [
  {
    version: "V0.1",
    title: "bpmn-beta prototype",
    status: "done",
    deliverables: [
      "Hand-written parser with stack-based pool/lane block parsing",
      "SVG renderer in React for the shapes of that version, with bpmn-* CSS classes",
      "getStyles() — theme-aware CSS injected into SVG <defs>",
      "layoutGraph() — flat + pool/lane-aware layout modes",
      "Playground, DSL Reference, Architecture pages",
      "5 canonical .mmd example fixtures",
      "Detector, BpmnDb, Vitest unit + corpus tests",
    ],
  },
  {
    version: "V0.2",
    title: "BP-SKILL pilot — 4 skills",
    status: "done",
    deliverables: [
      "4 okhp3-* skills with full SKILL.md content (process-discovery, process-narrative, bpmn-for-mermaid, mermaid-theme-builder), since replaced",
      "context/ variable layer — 9 context template files with YAML frontmatter",
      "GitHub repository scaffolded (OKHP3/mermaid-diagram-bpmn)",
    ],
  },
  {
    version: "V0.3",
    title: "BP-SKILL suite — 15-skill pipeline",
    status: "done",
    shippedDate: "2026-08-04",
    deliverables: [
      "15-skill full lifecycle pipeline with complete SKILL.md content",
      "Agent Skills browser (/skills) — standard, pipeline diagram, skill browser, variable layer, PNS schema",
      "Walkthrough page (/walkthrough) — end-to-end 15-skill guide",
      "SkillDetail page (/skills/:skillId) with single + suite ZIP downloads",
      "PNS.md lifecycle tracker + 13-section schema viewer",
      "Documentation rewrite: README, AGENTS, 6 docs/ files",
      "GitHub Pages deployment workflow",
      "bp_skill_version: \"0.3.0\" across all 15 source SKILL.md files",
      "The 4 V0.2 pilot skills deprecated in frontmatter, and since removed",
      "Version checklist published at docs/version-checklist.md",
    ],
  },
  {
    version: "V0.4",
    title: "Content and interactivity",
    status: "done",
    shippedDate: "2026-12-31",
    deliverables: [
      "Interactive pipeline diagram — click any skill to navigate to its detail page",
      "PNS.md lifecycle advancement shown per skill in Walkthrough table",
      "Purchase-approval worked example tracing all 15 skills end-to-end",
      "Skill dependency flow diagram on the Architecture page and the Process skills page",
      "bp_skill_version 0.4.0 across the 15 skill files",
    ],
  },
  {
    version: "V0.5",
    title: "Validation tooling",
    status: "done",
    shippedDate: "2026-12-31",
    deliverables: [
      "skill:validate CLI — conformance checks for SKILL.md frontmatter and required sections (done)",
      "validate-pns.mjs — schema-enforced PNS completeness checker (done)",
      "Eval suite with pass/fail fixtures for all 15 skills (pnpm eval:run)",
      "Completeness scoring scripts for all 15 skill output types",
    ],
  },
  {
    version: "V0.6",
    title: "Mermaid plugin packaging",
    status: "done",
    shippedDate: "2026-08-04",
    deliverables: [
      "Plugin registration, parsing, custom layout, SVG and process text (moved to Mermaid 13 on 2026-12-22)",
      "Colors follow the Mermaid host theme (FR-018)",
      "Plugin entry point exported from @okhp3/mermaid-diagram-bpmn package (npm publication tracked in V0.9)",
      "Host demo page (/mermaid-host-demo) — live Mermaid-rendered bpmn-beta output, no securityLevel:loose",
      "Deferred from V0.6; completed narrowly in V0.9 via native-ESM CDN proof for the pinned Mermaid/plugin pair. Version 0.2.0 also has a script-tag file and a lazy entry",
    ],
  },
  {
    version: "V0.7",
    title: "Parser formalization",
    status: "current",
    deliverables: [
      "Confirm syntax and distribution with the existing upstream BPMN effort before a parser migration (done: this stays a plugin of its own)",
      "Error recovery: invalid lines produce a diagnostic, not a crash (done)",
      "Parser snapshot and visual regression tests (done)",
      "LSP support: hover, completion, and diagnostics in VS Code (done, with an extension of your own)",
    ],
  },
  {
    version: "V0.8",
    title: "Quality gates",
    status: "planned",
    deliverables: [
      "Coverage of the BPMN 2.0.2 Descriptive sub-class published element by element (done)",
      "WCAG 2.1 AA accessibility audit on all rendered SVG output (automated part done; a session with a screen reader is still open)",
      "Bundle size baseline documented; dependency audit with no critical CVEs (done)",
      "LLM benchmark across ChatGPT, Claude and Gemini for process-map generation accuracy (prompts and scoring are ready; no model has been run)",
      "CONTRIBUTING.md, SECURITY.md, CODE_OF_CONDUCT.md added (done)",
    ],
  },
  {
    version: "V0.9",
    title: "Community and upstream prep",
    status: "planned",
    deliverables: [
      "3+ real-world process examples contributed (beyond purchase-approval)",
      <>
        Mermaid issues{" "}
        <ExternalLinkAnchor href="https://github.com/mermaid-js/mermaid/issues/7699" className="underline hover:text-foreground transition-colors">#7699</ExternalLinkAnchor>
        {", "}
        <ExternalLinkAnchor href="https://github.com/mermaid-js/mermaid/issues/2623" className="underline hover:text-foreground transition-colors">#2623</ExternalLinkAnchor>
        {", "}
        <ExternalLinkAnchor href="https://github.com/mermaid-js/mermaid/issues/660" className="underline hover:text-foreground transition-colors">#660</ExternalLinkAnchor>
        {" engaged with prototype link"}
      </>,
      "BP-SKILL suite listed in public Agent Skills registries",
      "Comparison matrix: bpmn-beta vs. DFKI #7699, @derari, PlantUML, Mermaid flowchart",
    ],
  },
  {
    version: "V1.0",
    title: "A stable plugin of its own",
    status: "planned",
    deliverables: [
      "DSL spec v1.0 frozen: no breaking syntax changes without a new major version",
      "Plugin 1.0.0 published to npm as a stable release",
      "BP-SKILL v1.0 published as standalone npm package (@okhp3/bp-skill)",
      "Full plugin documentation written for Mermaid maintainers (done)",
    ],
  },
];

const VERSION_STATUS_CONFIG: Record<VersionStatus, { label: string; pill: string; dot: string }> = {
  done: {
    label: "Done",
    pill: "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800",
    dot: "bg-emerald-500",
  },
  current: {
    label: "Current",
    pill: "text-primary bg-primary/10 border-primary/30",
    dot: "bg-primary ring-4 ring-primary/20",
  },
  planned: {
    label: "Planned",
    pill: "text-muted-foreground bg-muted/50 border-border",
    dot: "bg-border",
  },
};

// ─── MVP Scope / Deferred ──────────────────────────────────────────────────────

const MVP_SCOPE = [
  "Start and end events",
  "Intermediate and throwing events",
  "Boundary events",
  "Event triggers",
  "Plain and typed tasks",
  "Sub-processes (collapsed and expanded)",
  "Call activities (of a process or a task)",
  "Loop, multi-instance and compensation markers",
  "Exclusive, parallel and inclusive gateways",
  "Event-based and complex gateways",
  "Sequence, conditional and default flows",
  "Message flows",
  "Associations",
  "Data objects and data stores",
  "Text annotations and groups",
  "Pools and lanes (one level)",
  "Titles and accessibility text",
  "Errors with line and column",
  "Colors from the Mermaid theme",
  "Column layout with routed connectors",
];

const DEFERRED = [
  "Event subprocesses",
  "Transaction subprocesses",
  "Ad-hoc subprocesses",
  "Correlation keys",
  "Nested lanes",
  "Vertical layout",
  "Choreography diagrams",
  "Conversation diagrams",
  "BPMN XML in the plugin",
  "Full BPMN 2.0 execution semantics",
];

const GITHUB_ISSUE_BASE = "https://github.com/mermaid-js/mermaid/issues/";

type ContributionStatus = "done" | "pending";

const CONTRIBUTION_STEPS: { n: string; title: string; body: React.ReactNode; status: ContributionStatus }[] = [
  {
    n: "01",
    title: "Engage on existing issues",
    status: "done",
    body: (
      <>
        Read and comment on Mermaid GitHub issues{" "}
        <ExternalLinkAnchor href={`${GITHUB_ISSUE_BASE}7699`} className="text-primary hover:underline underline-offset-2 font-medium">#7699</ExternalLinkAnchor>,{" "}
        <ExternalLinkAnchor href={`${GITHUB_ISSUE_BASE}2623`} className="text-primary hover:underline underline-offset-2 font-medium">#2623</ExternalLinkAnchor>, and{" "}
        <ExternalLinkAnchor href={`${GITHUB_ISSUE_BASE}660`} className="text-primary hover:underline underline-offset-2 font-medium">#660</ExternalLinkAnchor>.{" "}
        Signal intent without prematurely locking syntax.{" "}
        <span className="text-muted-foreground">
          Evidence: the linked Mermaid issue discussions.
        </span>
      </>
    ),
  },
  {
    n: "02",
    title: "Publish DSL proposal",
    status: "pending",
    body: "Share a scoped process-map DSL proposal as a GitHub Discussions post or issue comment. Gather early syntax feedback.",
  },
  {
    n: "03",
    title: "Build the external plugin",
    status: "done",
    body: (
      <>
        Plugin 0.4.1 is on npm for Mermaid 13. Use 0.1.1 only with Mermaid 12.4.1 or earlier.{" "}
        <span className="text-muted-foreground">
          Evidence:{" "}
          <Link href="/mermaid-host-demo" className="text-primary hover:underline underline-offset-2">
            live Mermaid plugin demo
          </Link>{" "}
          and{" "}
          <ExternalLinkAnchor
            href="https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn"
            className="text-primary hover:underline underline-offset-2"
          >
            published package
          </ExternalLinkAnchor>.
        </span>
      </>
    ),
  },
  {
    n: "04",
    title: "Document supported elements",
    status: "done",
    body: (
      <>
        Publish a clear supported element matrix. Name deferred features explicitly. Avoid overclaiming
        compliance. Add CONTRIBUTING, SECURITY, and CODE_OF_CONDUCT files.{" "}
        <span className="text-muted-foreground">
          Evidence:{" "}
          <Link href="/dsl" className="text-primary hover:underline underline-offset-2">
            DSL Reference and supported element matrix
          </Link>
          .
        </span>
      </>
    ),
  },
  {
    n: "05",
    title: "Agree on the core parser path",
    status: "pending",
    body: "Keep the existing parser for the external plugin. Coordinate with Mermaid #9252 and #7699 before a core migration. Guidance recorded before Mermaid 13 pointed to Chevrotain, so confirm it again; verify corpus parity and diagnostics before replacing the parser.",
  },
  {
    n: "06",
    title: "Collect examples and feedback",
    status: "pending",
    body: "Publish real process examples. Add LLM benchmark prompts — give identical process prompts to ChatGPT, Claude, and Gemini and compare whether they produce valid process-map. Gather usage patterns and identify the 20% of features covering 80% of use cases.",
  },
  {
    n: "07",
    title: "Harden quality gates",
    status: "pending",
    body: "Parser tests, renderer snapshots, pixel comparison in CI and message-flow warnings exist. Still to do: a session with a screen reader and a review against Mermaid quality standards.",
  },
  {
    n: "08",
    title: "Polish commercial readiness",
    status: "pending",
    body: "Add a demo GIF or screenshots. Add PNG download next to SVG export. Keep the comparison page current, including the first-party proposal in Mermaid issue #9252.",
  },
  {
    n: "09",
    title: "Release a stable 1.0",
    status: "pending",
    body: "Freeze the syntax and publish 1.0 to npm as a plugin of its own. The first-party proposal in Mermaid #9252 (the earlier tracker #8160 is closed) is led by somebody else and uses another keyword, so the two can exist side by side.",
  },
];

interface ReadinessStep {
  icon: React.ElementType;
  title: string;
  current: string;
  target: string;
  status: "done" | "experimental" | "planned";
}

const READINESS_STEPS: ReadinessStep[] = [
  {
    icon: GitBranch,
    title: "Parser",
    current: "Hand-written parser. Every line is read or reported with line and column, in one pass.",
    target: "A formal parser following current maintainer direction, with corpus parity and useful diagnostics. Guidance recorded before Mermaid 13 pointed to Chevrotain.",
    status: "experimental",
  },
  {
    icon: Database,
    title: "DiagramDB",
    current: "BpmnDb class with typed add/get API: nodes, flows, pools, lanes, groups, accessibility metadata.",
    target: "Stable public API surface, frozen with version 1.0.",
    status: "experimental",
  },
  {
    icon: Puzzle,
    title: "Mermaid plugin API",
    current: "The plugin draws SVG and process text on Mermaid 13. Version 0.4.1 is on npm. Version 0.1.1 uses the legacy API and fails on Mermaid 13.",
    target: "A stable 1.0 on npm with a frozen syntax, as a plugin of its own (V1.0 target).",
    status: "done",
  },
  {
    icon: Palette,
    title: "Theme integration",
    current: "The plugin takes its colors from the Mermaid host theme. Verified in bpmn-plugin-integration.test.ts.",
    target: "Token names aligned with Mermaid's documented themeVariables API before 1.0.",
    status: "done",
  },
  {
    icon: Shield,
    title: "BPMN domain rules",
    current: "Disallowed triggers and broken references are errors. Flow rules, such as a sequence flow between pools, are warnings.",
    target: "Review of the rules by BPMN practitioners.",
    status: "experimental",
  },
  {
    icon: AlignVerticalJustifyStart,
    title: "Pool and lane layout",
    current: "One column grid across pools and lanes, connectors routed around shapes, wrapped labels.",
    target: "Evidence from larger real-world diagrams. Vertical layout is not supported.",
    status: "done",
  },
];

const STATUS_CONFIG = {
  done: {
    icon: CheckCheck,
    label: "Done",
    pill: "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800",
  },
  experimental: {
    icon: FlaskConical,
    label: "Experimental",
    pill: "text-amber-800 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800",
  },
  planned: {
    icon: Clock,
    label: "Planned",
    pill: "text-primary bg-primary/8 border-primary/25",
  },
};

export default function Roadmap() {
  usePageTitle("Roadmap");
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="mb-10">
        <h1 className="text-2xl font-bold text-foreground" data-testid="heading-roadmap">
          MVP Scope & Roadmap
        </h1>
        <p className="mt-2 text-sm text-muted-foreground max-w-2xl leading-relaxed">
          The language covers a documented BPMN 2.0 descriptive subset. Deferred features are named
          so contributors and users know what to expect. This is version 0.4.1. Version 0.1.1 covers less.
        </p>
      </div>

      {/* ─── Version Ladder ───────────────────────────────────────── */}
      <div className="mb-14">
        <div className="mb-6">
          <h2 className="text-base font-semibold text-foreground" data-testid="heading-version-ladder">
            Version ladder — V0.1 to V1.0
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground max-w-2xl leading-relaxed">
            Each version is a releasable milestone with explicit completion criteria. The full checklist
            lives in{" "}
            <code className="font-mono text-xs bg-muted px-1 rounded">docs/version-checklist.md</code>.
          </p>
        </div>

        <div className="relative">
          {/* Vertical spine */}
          <div className="absolute left-[1.4rem] top-3 bottom-3 w-px bg-border hidden sm:block" />

          <div className="flex flex-col gap-0">
            {VERSION_LADDER.map((step, i) => {
              const cfg = VERSION_STATUS_CONFIG[step.status];
              const isLast = i === VERSION_LADDER.length - 1;
              return (
                <div
                  key={step.version}
                  data-testid={`roadmap-step-${step.version.toLowerCase().replace(/\./g, '-')}`}
                  className={`relative flex gap-4 sm:gap-5 items-start ${!isLast ? "pb-6" : ""}`}
                >
                  {/* Dot */}
                  <div className="shrink-0 w-11 flex justify-center pt-0.5 z-10">
                    <div
                      className={`w-3 h-3 rounded-full border-2 border-background ${cfg.dot} mt-1`}
                    />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="text-xs font-mono font-bold text-foreground">
                        {step.version}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${cfg.pill}`}
                        data-testid={`roadmap-status-${step.version.toLowerCase().replace(/\./g, '-')}`}
                      >
                        {step.status === "current" && (
                          <CircleDot size={9} className="shrink-0" />
                        )}
                        {cfg.label}
                      </span>
                      {step.shippedDate && (
                        <span
                          className="text-[10px] font-mono text-muted-foreground"
                          data-testid={`roadmap-shipped-${step.version.toLowerCase().replace(/\./g, '-')}`}
                          aria-label={`Shipped ${step.shippedDate}`}
                        >
                          · {step.shippedDate}
                        </span>
                      )}
                      <span className="text-xs font-medium text-foreground">
                        {step.title}
                      </span>
                    </div>

                    <ul className="space-y-0.5">
                      {step.deliverables.map((d, j) => (
                        <li key={j} className="flex items-start gap-2 text-xs text-muted-foreground leading-relaxed">
                          <span className="shrink-0 mt-1.5 w-1 h-1 rounded-full bg-muted-foreground/30" />
                          <span className="min-w-0">{d}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scope columns */}
      <div className="grid md:grid-cols-2 gap-6 mb-14">
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-accent/30">
            <p className="text-sm font-semibold text-foreground" data-testid="heading-in-scope">In scope — v1 MVP</p>
            <p className="text-xs text-muted-foreground mt-0.5">{MVP_SCOPE.length} element groups read and drawn by the current source</p>
          </div>
          <ul className="divide-y divide-border">
            {MVP_SCOPE.map(item => (
              <li key={item} className="flex items-center gap-3 px-4 py-2.5 bg-card" data-testid={`item-scope-${item.toLowerCase().replace(/[\s/()]+/g, '-')}`}>
                <span className="w-3.5 h-3.5 rounded-full bg-primary/20 border border-primary/40 flex-shrink-0 flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                </span>
                <span className="text-xs text-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-border overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/50">
            <p className="text-sm font-semibold text-foreground" data-testid="heading-deferred">Deferred</p>
            <p className="text-xs text-muted-foreground mt-0.5">{DEFERRED.length} features explicitly out of scope for v1</p>
          </div>
          <ul className="divide-y divide-border">
            {DEFERRED.map(item => (
              <li key={item} className="flex items-center gap-3 px-4 py-2.5 bg-card" data-testid={`item-deferred-${item.toLowerCase().replace(/[\s/()]+/g, '-')}`}>
                <span className="w-3.5 h-3.5 rounded-full border border-border flex-shrink-0" />
                <span className="text-xs text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Positioning note */}
      <div className="mb-14 p-5 rounded-lg border border-border bg-card">
        <p className="text-sm font-semibold text-foreground mb-2">Why a small scope matters</p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          A readable DSL covering 80-90% of common process documentation use cases is more valuable than
          an exhaustive notation nobody wants to write. The v1 in-scope set represents the minimal viable
          diagram that a developer, business analyst, or architect would find genuinely useful — without
          requiring them to understand BPMN's full execution model or XML interchange format.
        </p>
        <p className="text-xs text-muted-foreground leading-relaxed mt-2">
          Missing features are named so nobody has to guess. Each needs a decision-log entry before work
          starts. Execution semantics are a separate effort and may never be in scope for a Mermaid diagram type.
        </p>
      </div>

      {/* Contribution-readiness roadmap */}
      <div className="mb-14">
        <div className="mb-6">
          <h2 className="text-base font-semibold text-foreground" data-testid="heading-readiness-roadmap">
            Contribution-readiness roadmap
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground max-w-2xl leading-relaxed">
            What needs to change in each module before this prototype is ready to propose upstream to Mermaid.
            Each row shows the current prototype state and the target state required for a credible PR.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {READINESS_STEPS.map((step) => {
            const cfg = STATUS_CONFIG[step.status];
            const StatusIcon = cfg.icon;
            return (
              <div key={step.title} className="rounded-lg border border-border bg-card overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-muted/20">
                  <step.icon size={14} className="text-primary shrink-0" />
                  <span className="text-sm font-semibold text-foreground">{step.title}</span>
                  <span className={`ml-auto inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-xs font-medium ${cfg.pill}`}>
                    <StatusIcon size={9} />
                    {cfg.label}
                  </span>
                </div>
                <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border">
                  <div className="px-4 py-3">
                    <p className="forge-eyebrow mb-1.5" style={{ fontSize: "0.6rem" }}>Current (prototype)</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{step.current}</p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="forge-eyebrow mb-1.5 text-primary" style={{ fontSize: "0.6rem" }}>Target (contribution-ready)</p>
                    <p className="text-xs text-foreground leading-relaxed">{step.target}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Contribution path */}
      <div>
        <h2 className="text-base font-semibold text-foreground mb-6" data-testid="heading-contribution-path">
          Progressive contribution path
        </h2>
        <div className="relative">
          <div className="absolute left-6 top-0 bottom-0 w-px bg-border hidden md:block" />
          <div className="flex flex-col gap-4">
            {CONTRIBUTION_STEPS.map(step => (
              <div
                key={step.n}
                className="flex gap-4 items-start"
                data-testid={`step-contribution-${step.n}`}
                data-status={step.status}
              >
                <div
                  className={`w-12 h-12 rounded-full border-2 flex items-center justify-center flex-shrink-0 z-10 ${
                    step.status === "done"
                      ? "border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/30"
                      : "border-primary bg-card"
                  }`}
                >
                  {step.status === "done" ? (
                    <CheckCheck size={18} className="text-emerald-600 dark:text-emerald-400" aria-label="Completed" />
                  ) : (
                    <span className="text-xs font-mono font-bold text-primary">{step.n}</span>
                  )}
                </div>
                <div className="flex-1 pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={`text-sm font-semibold ${step.status === "done" ? "text-muted-foreground" : "text-foreground"}`}>
                      {step.title}
                    </p>
                    {step.status === "done" && (
                      <span
                        className="text-[9px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400"
                        data-testid={`step-contribution-status-${step.n}`}
                      >
                        Completed
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Wrench note */}
      <div className="mt-12 p-4 rounded-lg border border-border bg-muted/30 flex items-start gap-3">
        <Wrench size={14} className="text-muted-foreground shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          This roadmap is the working state of the prototype, not a formal commitment.{" "}
          <strong className="font-semibold text-foreground/80">Version completion criteria and release status</strong>
          {" "}are governed by{" "}
          <code className="font-mono text-xs bg-muted px-1 rounded">docs/version-checklist.md</code>
          {" "}— that file is the authoritative source and wins if it disagrees with this page.
          For strategic direction and engagement decisions, see{" "}
          <code className="font-mono text-xs bg-muted px-1 rounded">docs/strategy.md</code>.
        </p>
      </div>

      {/* Reference links */}
      <div className="mt-6 rounded-lg border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-muted/30">
          <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Reference links</p>
        </div>
        <ul className="divide-y divide-border">
          <ExternalLinkRow
            href={`${GITHUB_ISSUE_BASE}7699`}
            label="mermaid-js/mermaid #7699"
            description="BPMN diagram support proposal by Andreas Emrich (DFKI) — filed 2026-05-02"
          />
          <ExternalLinkRow
            href={`${GITHUB_ISSUE_BASE}2623`}
            label="mermaid-js/mermaid #2623"
            description="Earlier BPMN / process diagram request in the Mermaid issue tracker"
          />
          <ExternalLinkRow
            href={`${GITHUB_ISSUE_BASE}660`}
            label="mermaid-js/mermaid #660"
            description="Original BPMN diagram feature request in the Mermaid issue tracker"
          />
        </ul>
      </div>
    </div>
  );
}
