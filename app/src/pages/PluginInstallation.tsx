import { useEffect, useState } from "react";
import { ExternalLink, Copy, Check } from "lucide-react";
import { MERMAID_VERSION_TARGET } from "@/lib/bpmn-plugin";
import { trackEvent } from "@/lib/analytics";
import { PLUGIN_CAPABILITIES } from "@/data/capability-registry";
import releaseManifest from "../../public/release-manifest.json";

// ── npm publication status ────────────────────────────────────────────────────
const PUBLISHED_MERMAID_VERSION = "13.0.0";
const PUBLISHED_NPM_VERSION = "0.4.1";
const LEGACY_NPM_VERSION = "0.1.1";
const LEGACY_MERMAID_VERSION = "12.4.1";
const LEGACY_PACKAGES = `@okhp3/mermaid-diagram-bpmn@${LEGACY_NPM_VERSION} mermaid@${LEGACY_MERMAID_VERSION}`;
const SOURCE_VERSION = releaseManifest.pluginVersion;
/** The evidence tier of the plugin in a real Mermaid host, as the home page shows it. */
const SOURCE_STATUS = PLUGIN_CAPABILITIES.find(({ id }) => id === "register-plugins")?.tier;
const BASE_URL = import.meta.env.BASE_URL;

// ── Known limits ──────────────────────────────────────────────────────────────

const KNOWN_LIMITS = [
  {
    id: "no-xml",
    label: "DSL only",
    detail:
      "The plugin parses process-map text. It cannot import or export BPMN 2.0.2 XML (.bpmn files) or graphical interchange (BPMNDI).",
  },
  {
    id: "node-subset",
    label: "Descriptive BPMN subset",
    detail:
      "The plugin draws events with triggers, boundary events, task types, sub-processes, call activities, loop, multi-instance and compensation markers, five gateway kinds, data, notes, groups and message flows. Event sub-processes, transactions and nested lanes are not supported. Version 0.1.1 covers much less.",
  },
  {
    id: "single-level-pools",
    label: "Pools are single-level",
    detail:
      "Pool blocks cannot be nested. Nesting is detected and reported as a parse error with a line number.",
  },
  {
    id: "auto-layout",
    label: "Automatic layout only",
    detail:
      "Node positions are computed automatically. Manual coordinate overrides are not part of the DSL.",
  },
  {
    id: "descriptive",
    label: "Descriptive diagrams",
    detail:
      "Process execution and workflow automation are outside the scope of the DSL.",
  },
  {
    id: "cdn-contract",
    label: "Browser CDN path is narrowly supported",
    detail:
      "The browser example uses native ES modules with mermaid@13.0.0 from jsDelivr and a copy of the BPMN plugin beside the page. The package also has a script-tag file.",
  },
] as const;

// ── CodeBlock ─────────────────────────────────────────────────────────────────

function CodeBlock({
  code,
  language = "bash",
  testId,
  onCopy,
}: {
  code: string;
  language?: string;
  testId?: string;
  /** Called after a successful clipboard copy. Use for analytics. */
  onCopy?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      onCopy?.();
    });
  }

  return (
    <div
      className="relative group rounded-lg border border-border bg-muted/40 overflow-hidden"
      data-testid={testId}
    >
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/60">
        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">
          {language}
        </span>
        <button
          onClick={copy}
          className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Copy code to clipboard"
          data-testid={testId ? `${testId}-copy-btn` : undefined}
        >
          {copied ? <Check size={11} /> : <Copy size={11} />}
          {copied ? "copied" : "copy"}
        </button>
      </div>
      <pre tabIndex={0} role="group" aria-label={`Code: ${language}`} className="overflow-x-auto p-4 text-sm font-mono text-foreground/90 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

// ── Section ───────────────────────────────────────────────────────────────────

function Section({
  title,
  children,
  testId,
}: {
  title: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <section className="mb-12" data-testid={testId}>
      <h2 className="text-xl font-semibold text-foreground mb-4 pb-2 border-b border-border">
        {title}
      </h2>
      {children}
    </section>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function PluginInstallation() {
  useEffect(() => {
    document.title = "Plugin Installation | BPMN for Mermaid";
  }, []);

  return (
    <div className="max-w-2xl mx-auto px-6 py-10">
      <header className="mb-10">
        <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-3">
          @okhp3/mermaid-diagram-bpmn
        </div>
        <h1 className="text-3xl font-bold text-foreground mb-3">Plugin Installation</h1>
        <p className="text-muted-foreground leading-relaxed">
          Use <code className="font-mono text-sm bg-muted px-1.5 py-0.5 rounded">process-map</code> diagrams
          in your own Mermaid installation.
        </p>
      </header>

      {/* ── Install ─────────────────────────────────────────────────────────── */}
      <Section title="Install" testId="section-install">
        <CodeBlock
          testId="code-install"
          code={`npm install mermaid@${PUBLISHED_MERMAID_VERSION} @okhp3/mermaid-diagram-bpmn@${PUBLISHED_NPM_VERSION}`}
          onCopy={() => trackEvent("plugin-copy")}
        />

        <h3 className="mt-6 mb-2 font-semibold text-foreground">Build from source</h3>
        <p className="mb-3 text-sm text-muted-foreground">
          To try a change that is not on npm yet, build the package from the root of your repository checkout.
        </p>
        <CodeBlock
          testId="code-build-source"
          code={`pnpm install --frozen-lockfile
pnpm plugin:build
pnpm --dir lib/bpmn-plugin pack`}
        />
        <p className="my-3 text-sm text-muted-foreground">
          From your own project, install the tarball from <code>lib/bpmn-plugin</code> in the checkout.
          Substitute the path to your checkout before running the command.
        </p>
        <CodeBlock
          testId="code-install-source"
          code={`npm install --save-exact mermaid@13.0.0 "<path-to-checkout>/lib/bpmn-plugin/okhp3-mermaid-diagram-bpmn-${SOURCE_VERSION}.tgz"`}
          onCopy={() => trackEvent("plugin-copy")}
        />

        <h3 className="mt-6 mb-2 font-semibold text-foreground">For Mermaid {LEGACY_MERMAID_VERSION} and earlier</h3>
        <p className="mb-3 text-sm text-muted-foreground" data-testid="npm-status-badge">
          Use the older{" "}
          <a
            href={`https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn/v/${LEGACY_NPM_VERSION}`}
            className="text-primary hover:underline"
          >
            plugin {LEGACY_NPM_VERSION} on npm
          </a> only with Mermaid {LEGACY_MERMAID_VERSION} or earlier. Its peer dependency allows
          Mermaid 13, but rendering fails with <code className="font-mono text-xs">plugin.parse is not a function</code>.
          On Mermaid 13, install plugin 0.2.0 or later.
        </p>
        <CodeBlock
          testId="code-install-legacy"
          code={`npm install --save-exact ${LEGACY_PACKAGES}`}
          onCopy={() => trackEvent("plugin-copy")}
        />
        <p className="mt-3 text-sm text-muted-foreground">
          For pnpm, run{" "}
          <code className="font-mono text-xs">pnpm add --save-exact {LEGACY_PACKAGES}</code>.
        </p>
      </Section>

      <Section title="Use in a browser" testId="section-browser">
        <p className="mb-3 text-sm text-muted-foreground">
          Save the plugin as <code>bpmn-plugin.mjs</code> beside your HTML page and serve both over HTTP or HTTPS.
          For a local build, copy <code>lib/bpmn-plugin/dist/index.mjs</code> to that filename after running <code>pnpm plugin:build</code>.
        </p>
        <ul className="mb-4 space-y-2 text-sm">
          <li>
            <a href={`${BASE_URL}bpmn-plugin.mjs`} download className="text-primary hover:underline">
              Download the BPMN plugin ES module
            </a>
          </li>
          <li>
            <a href={`${BASE_URL}browser-cdn-example.html`} className="text-primary hover:underline">
              Open the standalone browser example
            </a>
          </li>
        </ul>
        <CodeBlock
          language="html"
          testId="code-browser"
          code={`<pre class="mermaid">process-map
start s1 "Request received"
task:user t1 "Review request"
s1 --> t1</pre>
<script type="module">
  import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.esm.min.mjs';
  import { bpmnPlugin } from './bpmn-plugin.mjs';

  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
  await mermaid.registerPlugins([bpmnPlugin]);
  await mermaid.run();
</script>`}
        />
      </Section>

      {/* ── Register and render ──────────────────────────────────────────────── */}
      <Section title="Register with Mermaid 13" testId="section-register">
        <p className="text-sm text-muted-foreground mb-4">
          Call{" "}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">registerPlugins</code>{" "}
          once, then call <code>mermaid.run()</code> to render{" "}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">process-map</code> source
          in elements with the <code>mermaid</code> class. Since version 0.4.0 the keyword is
          <code>process-map</code>, which leaves <code>bpmn-beta</code> free for a diagram that Mermaid may ship itself.
        </p>
        <CodeBlock
          language="typescript"
          testId="code-register"
          code={`import mermaid from 'mermaid/slim';
import { bpmnPlugin } from '@okhp3/mermaid-diagram-bpmn';

mermaid.initialize({ startOnLoad: false });
await mermaid.registerPlugins([bpmnPlugin]);
await mermaid.run();`}
        />
      </Section>

      {/* ── Render explicitly ────────────────────────────────────────────────── */}
      <Section title="Render SVG or process text" testId="section-render">
        <p className="text-sm text-muted-foreground mb-4">
          Use{" "}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">mermaid.render()</code>{" "}
          to obtain SVG for display, or the same diagram drawn as process text for terminals, reviews and copying.
        </p>
        <CodeBlock
          language="typescript"
          testId="code-render"
          code={`const source = \`
process-map
accTitle: Purchase Approval
accDescr: A simple approval flow.

start  s1  "Request Received"
task:user  t1  "Review Request"
xor    g1  "Approved?"
end    e1  "Approved"
end    e2  "Rejected"

s1 --> t1
t1 --> g1
g1 --> e1 : "yes"
g1 --> e2 : "no"
\`;

const { svg } = await mermaid.render('purchase-approval', source);
document.getElementById('output')!.innerHTML = svg;

const { text } = await mermaid.render('purchase-approval-text', source, { format: 'ascii' });
console.log(text);`}
        />
      </Section>

      {/* ── Other ways to load ───────────────────────────────────────────────── */}
      <Section title="Other ways to load it" testId="section-ways">
        <p className="text-sm text-muted-foreground mb-4">
          These come with version {PUBLISHED_NPM_VERSION}. Version {LEGACY_NPM_VERSION} does not have them.
        </p>
        <h3 className="mb-2 font-semibold text-foreground">Lazy entry</h3>
        <p className="mb-3 text-sm text-muted-foreground">
          A small entry that loads the rest with the first <code className="font-mono text-xs">process-map</code> diagram.
        </p>
        <CodeBlock
          language="typescript"
          testId="code-lazy"
          code={`import mermaid from 'mermaid';
import { bpmnLazy } from '@okhp3/mermaid-diagram-bpmn/lazy';

await mermaid.registerPlugins([bpmnLazy]);`}
        />
        <h3 className="mt-6 mb-2 font-semibold text-foreground">Script tag</h3>
        <p className="mb-3 text-sm text-muted-foreground">
          Add it next to Mermaid's script. There is nothing to register.
        </p>
        <CodeBlock
          language="html"
          testId="code-script-tag"
          code={`<script src="https://cdn.jsdelivr.net/npm/mermaid@${PUBLISHED_MERMAID_VERSION}/dist/mermaid.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@okhp3/mermaid-diagram-bpmn@${PUBLISHED_NPM_VERSION}"></script>
<pre class="mermaid">process-map
start s1 "Begin"
end e1 "Done"
s1 --> e1</pre>`}
        />
        <h3 className="mt-6 mb-2 font-semibold text-foreground">Command line</h3>
        <p className="mb-3 text-sm text-muted-foreground">
          Mermaid's own command line loads the installed package by name. A file with a mistake ends with exit code 1.
        </p>
        <CodeBlock
          testId="code-cli"
          code={`npx mermaid render process.mmd --format svg --plugin @okhp3/mermaid-diagram-bpmn > process.svg`}
        />
        <h3 className="mt-6 mb-2 font-semibold text-foreground">Editors</h3>
        <p className="mb-3 text-sm text-muted-foreground">
          With Mermaid's language server and plugins allowed, an editor shows errors, hover, go to definition,
          rename, completion, outline and highlighting for <code className="font-mono text-xs">process-map</code>.
          Plugins are off by default.
        </p>
        <CodeBlock
          testId="code-language-server"
          code={`npm install --save-dev @mermaid-js/language-server
mermaid-language-server --stdio
# client setting: { "initializationOptions": { "mermaid": { "plugins": true } } }`}
        />
      </Section>

      {/* ── Browser-verified demo ────────────────────────────────────────────── */}
      <Section title="Browser-verified demo" testId="section-demo">
        <p className="text-sm text-muted-foreground mb-3 leading-relaxed">
          The host demo page renders{" "}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">process-map</code>{" "}
          diagrams through{" "}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">mermaid.registerPlugins()</code>{" "}
          and{" "}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">mermaid.render()</code>{" "}
          in this browser with Mermaid's strict security configuration.
        </p>
        <a
          href={`${BASE_URL}mermaid-host-demo`}
          className="inline-flex items-center gap-2 forge-btn-primary"
          data-testid="link-host-demo"
        >
          Open live host demo
        </a>
      </Section>

      {/* ── Version compatibility ─────────────────────────────────────────────── */}
      <Section title="Version compatibility" testId="section-version">
        <p className="text-sm text-muted-foreground mb-4">
          The plugin accepts every Mermaid 13 release. It exports{" "}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">MERMAID_VERSION_TARGET</code>,
          the release that this build was tested with.
        </p>
        <CodeBlock
          language="typescript"
          testId="code-version-assert"
          code={`import { MERMAID_VERSION_TARGET } from '@okhp3/mermaid-diagram-bpmn';

console.log(MERMAID_VERSION_TARGET); // '${MERMAID_VERSION_TARGET}'`}
        />
        <div tabIndex={0} role="group" aria-label="Scrolling table" className="mt-4 overflow-x-auto" data-testid="compat-table">
          <table aria-label="Plugin and Mermaid versions" className="w-full text-sm font-mono border border-border rounded-md overflow-hidden">
            <thead className="bg-muted/60">
              <tr>
                <th scope="col" className="px-4 py-2 text-left text-muted-foreground font-medium text-xs uppercase tracking-wider">Plugin</th>
                <th scope="col" className="px-4 py-2 text-left text-muted-foreground font-medium text-xs uppercase tracking-wider">Mermaid target</th>
                <th scope="col" className="px-4 py-2 text-left text-muted-foreground font-medium text-xs uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-border">
                <th scope="row" className="px-4 py-2.5 text-left font-normal text-foreground">{PUBLISHED_NPM_VERSION}</th>
                <td className="px-4 py-2.5 text-foreground">mermaid@{PUBLISHED_MERMAID_VERSION}</td>
                <td className="px-4 py-2.5 text-emerald-800 dark:text-emerald-400 text-xs">Published on npm</td>
              </tr>
              <tr className="border-t border-border">
                <th scope="row" className="px-4 py-2.5 text-left font-normal text-foreground">{SOURCE_VERSION}</th>
                <td className="px-4 py-2.5 text-foreground">mermaid@{MERMAID_VERSION_TARGET}</td>
                <td className="px-4 py-2.5 text-emerald-800 dark:text-emerald-400 text-xs">{SOURCE_STATUS}</td>
              </tr>
              <tr className="border-t border-border">
                <th scope="row" className="px-4 py-2.5 text-left font-normal text-foreground">{LEGACY_NPM_VERSION}</th>
                <td className="px-4 py-2.5 text-foreground">mermaid@{LEGACY_MERMAID_VERSION}</td>
                <td className="px-4 py-2.5 text-muted-foreground text-xs">legacy npm release</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          "source-verified" means the integration is confirmed by{" "}
          <code className="font-mono text-[11px] bg-muted px-1 py-0.5 rounded">
            bpmn-plugin-integration.test.ts
          </code>{" "}
          running real{" "}
          <code className="font-mono text-[11px] bg-muted px-1 py-0.5 rounded">mermaid.render()</code>{" "}
          calls. See{" "}
          <a
            href="https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/docs/mermaid-compatibility.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline inline-flex items-center gap-1"
          >
            docs/mermaid-compatibility.md
            <ExternalLink size={10} />
          </a>{" "}
          for the full evidence record.
        </p>
      </Section>

      {/* ── Known limits ─────────────────────────────────────────────────────── */}
      <Section title="Known limits" testId="section-known-limits">
        <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
          Track plugin limits and planned changes in{" "}
          <a
            href="https://github.com/OKHP3/mermaid-diagram-bpmn/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline inline-flex items-center gap-1"
          >
            the issue tracker
            <ExternalLink size={10} />
          </a>
          .
        </p>
        <ul className="space-y-4" data-testid="known-limits-list">
          {KNOWN_LIMITS.map((limit) => (
            <li
              key={limit.id}
              className="rounded-lg border border-border bg-card p-4"
              data-testid={`known-limit-${limit.id}`}
            >
              <p className="text-sm font-semibold text-foreground mb-1">{limit.label}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{limit.detail}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Browser security" testId="section-security">
        <p className="text-sm text-muted-foreground">
          The host demo uses Mermaid 13&apos;s default strict security level. The standalone browser example sets{" "}
          <code className="font-mono text-xs">securityLevel: 'strict'</code> explicitly.
        </p>
      </Section>

      {/* ── Resources ─────────────────────────────────────────────────────────── */}
      <Section title="Resources" testId="section-resources">
        <ul className="space-y-2 text-sm" data-testid="resources-list">
          {[
            {
              href: "/dsl",
              label: "process-map DSL Reference",
              external: false,
              desc: "Full syntax reference for the diagram language",
            },
            {
              href: "/playground",
              label: "Playground",
              external: false,
              desc: "Try process-map diagrams in your browser",
            },
            {
              href: "/mermaid-host-demo",
              label: "Live Host Demo",
              external: false,
              desc: "The plugin running inside Mermaid in your browser",
            },
            {
              href: "https://github.com/OKHP3/mermaid-diagram-bpmn",
              label: "GitHub repository",
              external: true,
              desc: "Source code, releases, and full documentation",
            },
            {
              href: "https://github.com/OKHP3/mermaid-diagram-bpmn/issues",
              label: "Issue tracker",
              external: true,
              desc: "Report bugs, request features, or track known limits",
            },
            {
              href: "https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/CONTRIBUTING.md",
              label: "Contributing guide",
              external: true,
              desc: "How to contribute code, diagrams, or documentation",
            },
            {
              href: "https://mermaid.js.org/community/plugin-makers-guide.html",
              label: "Mermaid plugin maker's guide",
              external: true,
              desc: "Mermaid's official guide to writing diagram plugins",
            },
            {
              href: "/release",
              label: "Release Manifest",
              external: false,
              desc: "Plugin version, Mermaid compat range, source commit, and capability evidence tiers",
            },
          ].map((link) => (
            <li key={link.href} data-testid={`resource-${link.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
              <a
                href={link.external ? link.href : `${BASE_URL}${link.href.slice(1)}`}
                target={link.external ? "_blank" : undefined}
                rel={link.external ? "noopener noreferrer" : undefined}
                className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
              >
                {link.label}
                {link.external && <ExternalLink size={11} />}
              </a>
              <span className="text-muted-foreground ml-2">— {link.desc}</span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
