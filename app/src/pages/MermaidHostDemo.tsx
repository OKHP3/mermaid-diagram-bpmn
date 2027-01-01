import { useState, useEffect } from 'react';
import { Copy, Download } from 'lucide-react';
import mermaid from 'mermaid/slim';
import { bpmnPlugin, MERMAID_VERSION_TARGET } from '@/lib/bpmn-plugin';
import example01 from '../../examples/01-linear-process.mmd?raw';
import example02 from '../../examples/02-gateway-decision.mmd?raw';
import example06 from '../../examples/06-cross-pool-collaboration.mmd?raw';
import example08 from '../../examples/08-purchase-order-approval.mmd?raw';
import example07 from '../../examples/07-employee-onboarding.mmd?raw';
import example09 from '../../examples/09-quote-to-order.mmd?raw';
import example10 from '../../examples/10-support-ticket-triage.mmd?raw';
import example11 from '../../examples/11-insurance-claim.mmd?raw';
import example12 from '../../examples/12-payment-retry.mmd?raw';
import example13 from '../../examples/13-event-based-gateway.mmd?raw';
import example14 from '../../examples/14-refund-agent.mmd?raw';
import { usePageTitle } from "@/hooks/usePageTitle";

// ── Error-case fixture ────────────────────────────────────────────────────────
// Intentionally invalid process-map source used to exercise the error render path.
// Nested pool blocks are explicitly rejected by the parser.
const INVALID_SOURCE = `process-map
pool p1 "Outer" {
  pool p2 "Nested" {
  }
}
`;
const INTERMEDIATE_EVENT_SOURCE = `process-map
start s1 "Start"
intermediate i1 "Validated"
end e1 "Done"
s1 --> i1
i1 --> e1`;
const COLLAPSED_SUBPROCESS_SOURCE = `process-map
start s1 "Start"
subprocess sp1 "Process Order"
end e1 "Done"
s1 --> sp1
sp1 --> e1`;

// ── Types ─────────────────────────────────────────────────────────────────────

interface DiagramResult {
  id: string;
  title: string;
  source: string;
  svg: string | null;
  error: string | null;
}

type DemoState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'ready'; diagrams: DiagramResult[] }
  | { phase: 'error'; message: string };

type ProcessTextState =
  | { phase: 'idle' | 'loading' }
  | { phase: 'ready'; text: string }
  | { phase: 'error'; message: string };

// ── Helpers ───────────────────────────────────────────────────────────────────

function Badge({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-xs font-mono">
      <span className="text-muted-foreground">{label}</span>
      <code
        className={`px-1.5 py-0.5 rounded text-[11px] ${
          ok === true
            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
            : ok === false
            ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
            : 'bg-muted text-foreground'
        }`}
      >
        {value}
      </code>
    </div>
  );
}

function downloadSvg(result: DiagramResult) {
  if (!result.svg) return;

  const filename = `${result.id.replace(/^demo-/, '')}.svg`;
  const blob = new Blob([result.svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function ProcessText({ id, source }: { id: string; source: string }) {
  const [state, setState] = useState<ProcessTextState>({ phase: 'idle' });
  const [copyStatus, setCopyStatus] = useState('');

  async function renderText() {
    setState({ phase: 'loading' });
    try {
      const { text } = await mermaid.render(`${id}-text`, source, { format: 'ascii' });
      setState({ phase: 'ready', text });
    } catch (error) {
      setState({ phase: 'error', message: String(error) });
    }
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('Process text copied.');
    } catch {
      setCopyStatus('Clipboard unavailable. Select the process text to copy it.');
    }
  }

  return (
    <details
      className="border-t border-border bg-muted/20 px-4 py-3"
      onToggle={(event) => {
        if (event.currentTarget.open && state.phase === 'idle') void renderText();
      }}
    >
      <summary className="cursor-pointer text-sm font-medium text-foreground">Process text</summary>
      {state.phase === 'loading' && <p role="status" className="mt-3 text-sm text-muted-foreground">Rendering process text…</p>}
      {state.phase === 'error' && (
        <p role="alert" className="mt-3 text-sm text-destructive">Could not render process text. {state.message}</p>
      )}
      {state.phase === 'ready' && (
        <>
          <pre id={`${id}-text`} tabIndex={0} role="group" aria-label="Diagram as text" className="mt-3 overflow-x-auto font-mono text-[11px] leading-[1.25] text-foreground">{state.text}</pre>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="forge-btn-outline inline-flex items-center gap-2" onClick={() => void copyText(state.text)}>
              <Copy size={13} aria-hidden="true" />
              Copy process text
            </button>
            <p role="status" className="text-sm text-muted-foreground">{copyStatus}</p>
          </div>
        </>
      )}
    </details>
  );
}

function DiagramPanel({ result }: { result: DiagramResult }) {
  const [showSource, setShowSource] = useState(false);

  return (
    <div
      className="rounded-lg border border-border bg-card overflow-hidden"
      data-testid={`diagram-panel-${result.id}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-muted/40 border-b border-border">
        <span className="text-sm font-medium text-foreground">{result.title}</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => downloadSvg(result)}
            disabled={!result.svg}
            className="inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
            aria-label={`Download SVG: ${result.title}`}
            data-testid={`button-export-svg-${result.id}`}
          >
            <Download size={11} aria-hidden="true" />
            download SVG
          </button>
          <button
            type="button"
            onClick={() => setShowSource(s => !s)}
            className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors"
          >
            {showSource ? 'hide source' : 'show source'}
          </button>
        </div>
      </div>

      {/* Source (collapsible) */}
      {showSource && (
        <pre tabIndex={0} role="group" aria-label="Diagram source" className="px-4 py-3 text-[11px] font-mono text-muted-foreground bg-muted/20 border-b border-border overflow-x-auto whitespace-pre">
          {result.source}
        </pre>
      )}

      {/* Output */}
      <div className="p-4 min-h-[160px] flex items-center justify-center">
        {result.error ? (
          <div
            className="w-full rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3"
            role="alert"
            data-testid={`error-${result.id}`}
          >
            <p className="text-xs font-mono text-destructive font-semibold mb-1">
              Render error
            </p>
            <p className="text-xs font-mono text-destructive whitespace-pre-wrap break-all">
              {result.error}
            </p>
          </div>
        ) : result.svg ? (
          <div
            className="w-full [&>svg]:w-full [&>svg]:h-auto"
            data-testid={`svg-output-${result.id}`}
            /* eslint-disable-next-line react/no-danger */
            dangerouslySetInnerHTML={{ __html: result.svg }}
          />
        ) : (
          <span className="text-xs font-mono text-muted-foreground">rendering…</span>
        )}
      </div>
      {result.svg && <ProcessText id={result.id} source={result.source} />}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function MermaidHostDemo() {
  usePageTitle("Host demo");
  const [state, setState] = useState<DemoState>({ phase: 'idle' });

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setState({ phase: 'loading' });
      try {
        mermaid.initialize({
          startOnLoad: false,
          theme: 'default',
        });
        await mermaid.registerPlugins([bpmnPlugin]);

        // ── Render corpus examples covering all required E2E types ──────────
        // Flat flow, subprocess, gateway, pool/lane, cross-pool message flow,
        // and error case.
        const DIAGRAMS = [
          { id: 'demo-linear',         title: '01: Flat flow',                source: example01 },
          { id: 'demo-intermediate-event', title: 'Intermediate event',          source: INTERMEDIATE_EVENT_SOURCE },
          { id: 'demo-collapsed-subprocess', title: 'Collapsed subprocess',      source: COLLAPSED_SUBPROCESS_SOURCE },
          { id: 'demo-gateway',        title: '02: Gateway decision',         source: example02 },
          { id: 'demo-purchase-order', title: '08: Pool / lane collaboration', source: example08 },
          { id: 'demo-cross-pool',     title: '06: Cross-pool message flow',  source: example06 },
          { id: 'demo-employee-onboarding', title: '07: Employee onboarding', source: example07 },
          { id: 'demo-quote-to-order', title: '09: Quote to order', source: example09 },
          { id: 'demo-support-ticket', title: '10: Support ticket triage', source: example10 },
          { id: 'demo-insurance-claim', title: '11: Insurance claim', source: example11 },
          { id: 'demo-payment-retry', title: '12: Payment with retry', source: example12 },
          { id: 'demo-event-gateway', title: '13: Event-based gateway', source: example13 },
          { id: 'demo-refund-agent', title: '14: Refund with an AI agent', source: example14 },
          { id: 'demo-error-case',     title: 'Error case: invalid source',   source: INVALID_SOURCE },
        ];

        const results: DiagramResult[] = await Promise.all(
          DIAGRAMS.map(async ({ id, title, source }) => {
            try {
              const { svg } = await mermaid.render(id, source);
              return { id, title, source, svg, error: null };
            } catch (err) {
              return { id, title, source, svg: null, error: String(err) };
            }
          }),
        );

        if (!cancelled) {
          setState({ phase: 'ready', diagrams: results });
        }
      } catch (err) {
        if (!cancelled) {
          setState({ phase: 'error', message: String(err) });
        }
      }
    }

    run();
    return () => { cancelled = true; };
  }, []);

  const unexpectedFailures = state.phase === 'ready'
    ? state.diagrams.filter(d => d.id === 'demo-error-case' ? !d.error : Boolean(d.error)).length
    : 0;

  return (
    <div className="max-w-4xl mx-auto px-6 py-10">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="mb-8">
        <h1 className="text-2xl font-bold text-foreground mb-2">
          Mermaid Host Demo
        </h1>
        <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
          Renders <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">process-map</code>{' '}
          diagrams through{' '}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">mermaid.registerPlugins()</code>{' '}
          and{' '}
          <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">mermaid.render()</code>{' '}
          in this browser with Mermaid&apos;s default strict security level. Open Process text below a diagram to see its text rendering.
        </p>
      </header>

      <div className="mb-8" data-testid="host-demo-install">
        <a className="forge-btn-primary inline-flex" href={`${import.meta.env.BASE_URL}plugin`}>
          Plugin installation
        </a>
      </div>

      {/* ── Version metadata ────────────────────────────────────────────────── */}
      <div
        className="mb-8 flex flex-wrap gap-x-6 gap-y-2 p-4 rounded-lg border border-border bg-muted/30"
        data-testid="version-metadata"
      >
        <Badge label="plugin target" value={`mermaid@${MERMAID_VERSION_TARGET}`} />
        {state.phase === 'ready' && (
          <Badge
            label="render status"
            value={
              unexpectedFailures
                ? `${unexpectedFailures} unexpected result(s)`
                : `${state.diagrams.length - 1} rendered · 1 expected error`
            }
            ok={unexpectedFailures === 0}
          />
        )}
        {state.phase === 'loading' && (
          <Badge label="render status" value="rendering…" />
        )}
        {state.phase === 'error' && (
          <Badge label="render status" value="registration failed" ok={false} />
        )}
        <Badge label="security level" value="strict (default)" ok={true} />
        <Badge label="environment" value="real browser DOM" ok={true} />
      </div>

      {/* ── Top-level error (registration failure) ───────────────────────── */}
      {state.phase === 'error' && (
        <div
          className="mb-8 rounded-lg border border-destructive/40 bg-destructive/5 px-5 py-4"
          role="alert"
          data-testid="registration-error"
        >
          <p className="text-sm font-semibold text-destructive mb-2">
            Plugin registration failed
          </p>
          <p className="text-xs font-mono text-destructive whitespace-pre-wrap break-all">
            {state.message}
          </p>
        </div>
      )}

      {/* ── Diagrams ─────────────────────────────────────────────────────── */}
      {(state.phase === 'ready' || state.phase === 'loading') && (
        <div className="grid gap-6 md:grid-cols-1 lg:grid-cols-1">
          {state.phase === 'ready'
            ? state.diagrams.map(result => (
                <DiagramPanel key={result.id} result={result} />
              ))
            : [
                { id: 'demo-linear',         title: '01: Flat flow',       source: example01 },
                { id: 'demo-intermediate-event', title: 'Intermediate event', source: INTERMEDIATE_EVENT_SOURCE },
                 { id: 'demo-collapsed-subprocess', title: 'Collapsed subprocess', source: COLLAPSED_SUBPROCESS_SOURCE },
                { id: 'demo-purchase-order', title: '08: Pool / lane collaboration', source: example08 },
                { id: 'demo-employee-onboarding', title: '07: Employee onboarding', source: example07 },
                { id: 'demo-quote-to-order', title: '09: Quote to order', source: example09 },
                { id: 'demo-support-ticket', title: '10: Support ticket triage', source: example10 },
              ].map(d => (
                <DiagramPanel
                  key={d.id}
                  result={{ id: d.id, title: d.title, source: d.source, svg: null, error: null }}
                />
              ))}
        </div>
      )}

      {/* ── Evidence note ─────────────────────────────────────────────────── */}
      <div className="mt-10 pt-6 border-t border-border">
        <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
          <a
            href="https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/docs/mermaid-compatibility.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            Mermaid compatibility and verification
          </a>
        </p>
      </div>
    </div>
  );
}
