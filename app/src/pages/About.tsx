import { Link } from "wouter";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { ExternalLinkAnchor } from "@/components/ExternalLinkAnchor";
import { ThemeBuilderLink } from "@/components/ThemeBuilderLink";
import { usePageTitle } from "@/hooks/usePageTitle";

interface Risk {
  label: string;
  severity: "High" | "Medium" | "Low";
  mitigation: string;
}

const RISKS: Risk[] = [
  { label: "Scope creep into full BPMN 2.0", severity: "High", mitigation: "Publish explicit v1 support matrix. Say no early and often." },
  { label: "DSL fragmentation with existing prototypes", severity: "High", mitigation: "Engage on GitHub issue #7699 before locking syntax. Don't ship in isolation." },
  { label: "Poor layout quality", severity: "High", mitigation: "Start with constrained left-to-right layout. Complexity grows with scope." },
  { label: "Incorrect BPMN notation", severity: "High", mitigation: "Validate shape library against BPMN reference examples. Get a BPMN practitioner to review." },
  { label: "Maintainer reluctance", severity: "Medium", mitigation: "Plugin-first path. Tests, examples, and docs reduce the review surface." },
  { label: "User expectation of XML export", severity: "Medium", mitigation: "Say that the plugin has no XML and that a skill converts files." },
  { label: "Mermaid theming conflicts", severity: "Medium", mitigation: "Use existing Mermaid theme variables. Do not introduce new theme properties in v1." },
  { label: "Overengineering the grammar", severity: "Medium", mitigation: "Retain the external parser. Agree on scope with the existing upstream BPMN effort before a core migration." },
];

const SEVERITY_COLORS: Record<string, string> = {
  High: "text-destructive bg-destructive/10 border-destructive/30",
  Medium: "text-yellow-700 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800",
  Low: "text-muted-foreground bg-muted border-border",
};

const CONTRIBUTE_LINKS = [
  { label: "GitHub issue #7699 — Native BPMN 2.0 support", url: "https://github.com/mermaid-js/mermaid/issues/7699" },
  { label: "GitHub issue #2623 — BPMN support discussion", url: "https://github.com/mermaid-js/mermaid/issues/2623" },
  { label: "GitHub issue #660 — Older BPMN diagram request", url: "https://github.com/mermaid-js/mermaid/issues/660" },
  { label: "Mermaid plugin maker's guide", url: "https://mermaid.ai/open-source/community/plugin-makers-guide.html" },
  { label: "OMG BPMN 2.0 specification", url: "https://www.omg.org/spec/BPMN/" },
  { label: "bpmn.org", url: "https://www.bpmn.org/" },
];

export default function About() {
  usePageTitle("About");
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="mb-10">
        <h1 className="text-2xl font-bold text-foreground" data-testid="heading-about">
          About & Contribution
        </h1>
        <p className="mt-2 text-sm text-muted-foreground max-w-2xl leading-relaxed">
          The governance record for <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded">process-map</code>,
          the risks this project is managing, and how to get involved.
        </p>
        <div className="flex items-center gap-3 mt-4 flex-wrap" data-testid="about-badges">
          <ExternalLinkAnchor
            href="https://github.com/OKHP3/mermaid-diagram-bpmn/actions/workflows/deploy-gh-pages.yml"
            aria-label="Deploy to GitHub Pages workflow status"
          >
            <img
              src="https://github.com/OKHP3/mermaid-diagram-bpmn/actions/workflows/deploy-gh-pages.yml/badge.svg"
              alt="Deploy to GitHub Pages"
              height="20"
            />
          </ExternalLinkAnchor>
          <img
            src="https://img.shields.io/badge/BP--SKILL-15%20skills-5b6ee1?style=flat&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNiAxNiI+PHBhdGggZmlsbD0id2hpdGUiIGQ9Ik04IDFhNyA3IDAgMSAwIDAgMTRBNyA3IDAgMCAwIDggMXptMCAyYTUgNSAwIDEgMSAwIDEwQTUgNSAwIDAgMSA4IDN6bS0uNSAydjQuNWwzLjUgMi0uNS44LTQtMi4zVjV6Ii8+PC9zdmc+"
            alt="BP-SKILL: 15 skills"
            height="20"
          />
        </div>
      </div>

      {/* Decisions */}
      <section className="mb-14">
        <h2 className="text-base font-semibold text-foreground mb-6" data-testid="heading-decisions">
          Product decision record
        </h2>
        <div className="max-w-2xl p-5 rounded-lg border border-border bg-card">
          <p className="text-sm text-muted-foreground leading-relaxed">
            The complete rationale, status, and history for product and architecture decisions
            live in the canonical decision log.
          </p>
          <ExternalLinkAnchor
            href="https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/app/docs/decisions.md"
            className="mt-3 text-sm font-semibold text-primary hover:underline underline-offset-2"
            data-testid="link-decision-log"
          >
            Read the canonical decision log
          </ExternalLinkAnchor>
          <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
            Contributors: update <code className="font-mono">app/docs/decisions.md</code> when
            a decision changes; this page intentionally does not duplicate those records.
          </p>
        </div>
      </section>

      {/* Risks */}
      <section className="mb-14">
        <h2 className="text-base font-semibold text-foreground mb-4" id="risk-register" data-testid="heading-risks">
          Risk register
        </h2>
        <div className="rounded-lg border border-border overflow-hidden">
          <div tabIndex={0} role="group" aria-label="Scrolling table" className="overflow-x-auto">
            <table aria-labelledby="risk-register" className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide">Risk</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide w-24">Severity</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide">Mitigation</th>
                </tr>
              </thead>
              <tbody>
                {RISKS.map((r, i) => (
                  <tr key={i} className={`border-b border-border last:border-0 ${i % 2 === 0 ? "bg-card" : "bg-muted/10"}`} data-testid={`row-risk-${i}`}>
                    <th scope="row" className="px-4 py-3 text-left font-normal text-foreground align-top leading-relaxed">{r.label}</th>
                    <td className="px-4 py-3 align-top">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${SEVERITY_COLORS[r.severity]}`}>
                        {r.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground align-top leading-relaxed">{r.mitigation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Project heritage */}
      <section className="mb-14">
        <h2 className="text-base font-semibold text-foreground mb-4" data-testid="heading-heritage">
          Project heritage and stack positioning
        </h2>
        <div className="rounded-lg border border-border bg-card p-5 mb-5">
          <p className="text-xs text-muted-foreground leading-relaxed mb-4">
            BPMN for Mermaid is the <strong className="text-foreground">process-structure and notation layer</strong> of
            the OKHP³ Visual Language Stack — a set of complementary tools that take a raw process idea all
            the way to a styled, documented, published artifact.
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            It belongs to a family of projects built on ReFolDec, the theory of folding an idea up into finished work
            and unfolding it back into parts. The{" "}
            <ExternalLinkAnchor
              href="https://github.com/OKHP3/refoldec/blob/main/ECOSYSTEM.md#the-family-map"
              className="text-primary underline underline-offset-2"
              data-testid="link-family-map"
            >
              family map
            </ExternalLinkAnchor>{" "}
            shows every project and what it owns.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="p-4 rounded-lg border border-border bg-card">
            <p className="text-xs font-semibold text-foreground mb-2">Process lifecycle (steps 1–8)</p>
            <ol className="text-xs text-muted-foreground leading-relaxed space-y-1 list-none">
              {[
                "Raw process idea",
                "Guided capture: skillz elicitation",
                "Process narrative: PNS.md",
                "Structured model: BpmnDb",
                "process-map syntax",
                "Mermaid diagram: SVG output",
                <>Visual governance: <ThemeBuilderLink className="text-primary underline underline-offset-2" /></>,
                "Publication: skillz packaging",
              ].map((step, i) => (
                <li key={i} className="flex gap-2">
                  <span className={`font-mono font-bold shrink-0 ${i >= 3 && i <= 5 ? "text-primary" : "text-muted-foreground"}`}>{i + 1}.</span>
                  <span className={i >= 3 && i <= 5 ? "text-foreground" : ""}>{step}</span>
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground mt-3 border-t border-border pt-2">
              This project owns steps 4–6. Steps 1–3 are BP-SKILL. Steps 7–8 are Mermaid Theme Builder and BP-SKILL respectively.
            </p>
          </div>
          <div className="p-4 rounded-lg border border-border bg-card">
            <p className="text-xs font-semibold text-foreground mb-3">Lineage</p>
            <p className="text-xs text-muted-foreground leading-relaxed mb-3">
              Earlier experiments under the names <strong className="text-foreground">PathScrib-R</strong>,
              Path Scribbler, and <strong className="text-foreground">Flowpilot Scribbler</strong> explored
              conversational process discovery and Mermaid diagram generation as declarative-agent-like
              instruction sets.
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              BPMN for Mermaid formalizes that lineage into a structured process-notation layer. The ancestor
              projects' public story lives on OverKill Hill — not in this codebase.
            </p>
          </div>
        </div>
      </section>

      {/* Competitive landscape */}
      <section className="mb-14">
        <h2 className="text-base font-semibold text-foreground mb-4" id="competitive-landscape" data-testid="heading-competitive">
          Competitive landscape
        </h2>
        <p className="text-xs text-muted-foreground mb-4 max-w-2xl leading-relaxed">
          process-map should not compete head-on with full BPM suites. It should own a specific lane:{" "}
          <strong className="text-foreground">BPMN descriptive diagrams for Markdown-first, Git-native, AI-assisted documentation workflows.</strong>
        </p>
        <div className="rounded-lg border border-border overflow-hidden">
          <div tabIndex={0} role="group" aria-label="Scrolling table" className="overflow-x-auto">
            <table aria-labelledby="competitive-landscape" className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide">Tool</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide">Strength</th>
                  <th scope="col" className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wide">Weakness relative to process-map</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { tool: "Mermaid flowchart", strength: "Already available, simple", weakness: "Not semantically BPMN" },
                  { tool: "PlantUML", strength: "Mature text diagrams, broad support", weakness: "Not Mermaid-native" },
                  { tool: "bpmn.io / bpmn-js", strength: "Strong BPMN ecosystem", weakness: "XML/modeler-centric, heavier runtime" },
                  { tool: "Camunda Modeler", strength: "Professional BPMN tooling", weakness: "Enterprise/modeler oriented, not Markdown-first" },
                  { tool: "Visio", strength: "Familiar enterprise diagramming", weakness: "Binary/visual workflow, weak Git-native story" },
                  { tool: "Signavio", strength: "Enterprise process platform", weakness: "Heavyweight, commercial, not developer-doc native" },
                  { tool: "Mermaid Chart", strength: "Strong Mermaid ecosystem", weakness: "BPMN still appears as an opportunity gap" },
                ].map((row, i) => (
                  <tr key={row.tool} className={`border-b border-border last:border-0 ${i % 2 === 0 ? "bg-card" : "bg-muted/10"}`}>
                    <th scope="row" className="px-4 py-3 text-left font-semibold text-foreground align-top">{row.tool}</th>
                    <td className="px-4 py-3 text-muted-foreground align-top leading-relaxed">{row.strength}</td>
                    <td className="px-4 py-3 text-foreground align-top leading-relaxed">{row.weakness}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Known limitations */}
      <section className="mb-14">
        <h2 className="text-base font-semibold text-foreground mb-4" data-testid="heading-limitations">
          Known limitations
        </h2>
        <p className="text-xs text-muted-foreground mb-4 max-w-2xl leading-relaxed">
          This project is promising but not finished. Honest scope is part of the contribution posture.
        </p>
        <div className="flex flex-col gap-3">
          {[
            { label: "Not an official Mermaid diagram type", intentional: false, note: "The plugin adapter (@okhp3/mermaid-diagram-bpmn) registers with mermaid.registerPlugins() and is tested against mermaid.render() on Mermaid 13. This project has not proposed it for Mermaid core. Mermaid issue #9252 proposes a first-party diagram with the keyword this plugin had until 0.3.0." },
            { label: "Parser is hand-written", intentional: false, note: "The external plugin retains this parser. A core migration depends on maintainer direction; current guidance targets Chevrotain." },
            { label: "The language is not stable", intentional: false, note: "Syntax may change before 1.0. Changes are recorded in the decision log." },
            { label: "Some elements are missing", intentional: false, note: "No event sub-processes, transactions or nested lanes." },
            { label: "No BPMN XML in the plugin", intentional: true, note: "Intentional. You write a readable text, not BPMN XML. The visual modeling skill has a script that opens and saves .bpmn files." },
            { label: "No execution semantics", intentional: true, note: "Intentional. The target is descriptive diagramming, not workflow execution. This is also not in scope for a Mermaid diagram type." },
            { label: "No formal conformance certification", intentional: true, note: "The project avoids claiming full BPMN 2.0 conformance. The claim is a documented BPMN 2.0 descriptive subset." },
            { label: "Layout is left to right only", intentional: false, note: "Placement is automatic on one column grid. There is no vertical layout and no manual positioning. Check large diagrams before relying on them." },
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-3 p-4 rounded-lg border border-border bg-card">
              <AlertTriangle size={13} className={`shrink-0 mt-0.5 ${item.intentional ? "text-primary" : "text-amber-800 dark:text-amber-400"}`} />
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-semibold text-foreground">{item.label}</span>
                  {item.intentional && (
                    <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-mono">intentional</span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.note}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How to contribute */}
      <section className="mb-14">
        <h2 className="text-base font-semibold text-foreground mb-4" data-testid="heading-how-to-contribute">
          How to get involved
        </h2>
        <div className="flex flex-col gap-3 max-w-2xl mb-6">
          <div className="forge-card" data-testid="card-bp-skill-suite">
            <p className="text-sm font-semibold text-foreground mb-1">BP-SKILL v0.4 Suite</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              A companion suite of 15 agent skills covering the full process-map authoring lifecycle —
              from process discovery through publication. Designed for LLM-assisted documentation
              workflows that generate valid <code className="font-mono bg-muted px-1 py-0.5 rounded">process-map</code> diagrams.
            </p>
          </div>
          <div className="forge-card flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-foreground mb-1">New to the project?</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The BP-SKILL Suite Walkthrough shows how all 15 skills connect — from intake to publication —
                in a single process-map pipeline diagram and step-by-step handoff table.
              </p>
            </div>
            <Link href="/walkthrough" className="forge-btn-primary shrink-0 inline-flex items-center gap-2 text-xs">
              Suite Walkthrough <ArrowRight size={12} />
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: "1",
              title: "Comment on existing issues",
              body: "Start at GitHub issue #7699. Signal interest, share your use case, and see what prior work exists. Do not create a duplicate issue.",
            },
            {
              step: "2",
              title: "Try the playground",
              body: "Use the Playground page to write process-map diagrams. File an issue in this repo if the parser mishandles valid syntax.",
            },
            {
              step: "3",
              title: "Contribute to the spec",
              body: "Open a discussion about element syntax, edge cases, or deferred features you'd like to prioritize. The DSL is not locked.",
            },
          ].map(s => (
            <div key={s.step} className="p-5 rounded-lg border border-border bg-card">
              <div className="w-8 h-8 rounded-full bg-accent border border-accent-border flex items-center justify-center text-accent-foreground text-xs font-bold font-mono mb-3">
                {s.step}
              </div>
              <p className="text-sm font-semibold text-foreground mb-1.5">{s.title}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Reference links */}
      <section>
        <h2 className="text-base font-semibold text-foreground mb-4" data-testid="heading-links">
          Reference links
        </h2>
        <div className="flex flex-col gap-2">
          {CONTRIBUTE_LINKS.map(link => (
            <ExternalLinkAnchor
              key={link.url}
              href={link.url}
              className="flex items-center gap-3 px-4 py-3 rounded-lg border border-border bg-card hover:border-primary/50 hover:bg-accent/30 transition-colors group"
              data-testid={`link-ref-${link.label.slice(0, 20).toLowerCase().replace(/\s+/g, '-')}`}
            >
              <span className="text-xs text-foreground flex-1">{link.label}</span>
            </ExternalLinkAnchor>
          ))}
        </div>
      </section>
    </div>
  );
}
