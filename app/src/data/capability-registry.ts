/**
 * capability-registry.ts
 *
 * Single source of truth for every public BPMN element and plugin integration
 * claim made by this project.
 *
 * Evidence tiers (in ascending order of verification strength):
 *   packaged        — built .tgz artifact verified in a clean-install smoke test
 *   source-verified — verified via real mermaid.render() in happy-dom integration tests
 *   implemented    : unit-tested; no Mermaid host assertion of its own
 *   experimental    — works in playground; stability caveats apply
 *   deferred        — on the roadmap; work not yet started
 *   out-of-scope    — explicitly excluded from v1
 *
 * Authoring rules:
 *   - Only promote a claim when backing evidence from a named test or fixture exists.
 *   - Do not use 'source-verified' unless a specific Vitest integration test
 *     (bpmn-plugin-integration.test.ts) or smoke test (fixtures/plugin-smoke/smoke.mjs)
 *     makes an explicit assertion that covers the claim.
 *   - 'packaged' applies to the plugin adapter as a whole, not to individual BPMN elements.
 *
 * Backing evidence files:
 *   app/src/lib/__tests__/bpmn-plugin-integration.test.ts  — Mermaid integration test
 *   app/src/__tests__/mermaid-host-demo.test.tsx           — browser host test (no loose)
 *   fixtures/plugin-smoke/smoke.mjs                        — DOM-free packed consumer
 *   app/examples/01-linear-process.mmd                     — flat diagram corpus
 *   app/examples/08-purchase-order-approval.mmd            — pool/lane corpus
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Evidence tier for a single capability claim. */
export type EvidenceTier =
  | 'packaged'         // built artifact, clean-install smoke test
  | 'source-verified'  // mermaid.render() integration test
  | 'implemented'      // React playground (BpmnRenderer) only
  | 'experimental'     // playground only; stability caveats
  | 'deferred'         // on roadmap; not yet started
  | 'out-of-scope';    // explicitly excluded from v1

/** A single BPMN element or feature capability claim. */
export interface BpmnCapability {
  id: string;
  label: string;
  tier: EvidenceTier;
  /** Test file or corpus fixture that provides the backing assertion */
  evidence?: string;
}

/** A plugin integration capability (adapter-level, not element-level). */
export interface PluginCapability {
  id: string;
  label: string;
  tier: EvidenceTier;
  evidence?: string;
  note?: string;
}

// ---------------------------------------------------------------------------
// BPMN element capability registry
// ---------------------------------------------------------------------------

/**
 * Every BPMN element or feature that this project makes a public claim about.
 *
 * 'source-verified' items are those where bpmn-plugin-integration.test.ts
 * asserts on the SVG that a real Mermaid host produced.
 *
 * 'implemented' items are drawn by the scene code that the plugin and the
 * playground share and have unit tests, but no Mermaid host test names them.
 */
export const BPMN_CAPABILITIES: BpmnCapability[] = [
  // ── source-verified: asserted by bpmn-plugin-integration.test.ts ──────────
  {
    id: 'start-events',
    label: 'Start events',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — bpmn-event class assertion (01-linear-process.mmd)',
  },
  {
    id: 'end-events',
    label: 'End events',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — bpmn-event class assertion',
  },
  {
    id: 'task-generic',
    label: 'Generic tasks',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — bpmn-task class assertion',
  },
  {
    id: 'task-user',
    label: 'User tasks (person marker)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — 01-linear-process.mmd uses task:user',
  },
  {
    id: 'task-service',
    label: 'Service tasks (gear marker)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — 08-purchase-order-approval.mmd uses task:service',
  },
  {
    id: 'gateway-xor',
    label: 'XOR gateways',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — bpmn-gateway class assertion (08-purchase-order)',
  },
  {
    id: 'flow-sequence',
    label: 'Sequence flows (-->)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — bpmn-flow-sequence class assertion',
  },
  {
    id: 'flow-conditional-label',
    label: 'Conditional flow labels',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — bpmn-flow-conditional class (08-purchase-order "yes"/"no")',
  },
  {
    id: 'theme-styling',
    label: 'Theme-aware SVG styling',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — FR-018 live theme-variable binding describe block',
  },
  {
    id: 'pools',
    label: 'Pools (headers, containers)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — bpmn-pool class assertion (08-purchase-order)',
  },
  {
    id: 'lanes',
    label: 'Lanes (one level deep)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts — bpmn-lane class assertion (08-purchase-order)',
  },
  {
    id: 'pool-lane-layout',
    label: 'One column grid across pools and lanes',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples; bpmn-layout-invariants.test.ts',
  },

  // Added with the complete descriptive element set (DEC-026).
  {
    id: 'gateway-and',
    label: 'Parallel gateways (AND)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'flow-default',
    label: 'Default flows (==>)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'message-flows',
    label: 'Message flows (~~>)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'task-send',
    label: 'Send and receive tasks',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'task-manual-rule',
    label: 'Manual and business rule tasks',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'intermediate-events',
    label: 'Intermediate events',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'boundary-events',
    label: 'Boundary events, interrupting or not',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'subprocesses',
    label: 'Sub-processes, collapsed and expanded',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'call-activities',
    label: 'Call activities',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'activity-markers',
    label: 'Loop, multi-instance and compensation markers',
    tier: 'source-verified',
    evidence: 'bpmn-notation.test.ts checks each marker against BPMN 2.0.2',
  },
  {
    id: 'event-gateway',
    label: 'Event-based gateways',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'annotations',
    label: 'Text annotations (note)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'associations',
    label: 'Associations (--- and ..>)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'routing',
    label: 'Orthogonal connectors routed around shapes',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders every file in app/examples',
  },
  {
    id: 'text-output',
    label: 'The drawing as text, in character cells',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts renders it through mermaid.render(); bpmn-ascii.test.ts pins every example',
  },

  // Drawn by the same scene code; not asserted one by one in a Mermaid host test.
  {
    id: 'task-script',
    label: 'Script tasks',
    tier: 'implemented',
    evidence: 'bpmn-parser-language.test.ts',
  },
  {
    id: 'gateway-or-complex',
    label: 'Inclusive and complex gateways',
    tier: 'implemented',
    evidence: 'bpmn-parser-language.test.ts, bpmn-layout-invariants.test.ts',
  },
  {
    id: 'event-triggers',
    label: 'All twelve event triggers, including throw events',
    tier: 'implemented',
    evidence: 'bpmn-parser-language.test.ts: every trigger at every position',
  },
  {
    id: 'data',
    label: 'Data objects, inputs, outputs, collections and stores',
    tier: 'implemented',
    evidence: 'bpmn-parser-language.test.ts',
  },
  {
    id: 'groups',
    label: 'Groups',
    tier: 'implemented',
    evidence: 'bpmn-parser-language.test.ts, bpmn-layout-invariants.test.ts',
  },
  {
    id: 'acc-title-descr',
    label: 'Title, accTitle and accDescr',
    tier: 'implemented',
    evidence: 'bpmn-parser-language.test.ts',
  },
  {
    id: 'diagnostics',
    label: 'Every unread line reported with line and column',
    tier: 'implemented',
    evidence: 'bpmn-parser-language.test.ts',
  },

  // ── experimental ──────────────────────────────────────────────────────────
  {
    id: 'dsl-stability',
    label: 'DSL syntax (may change before 1.0)',
    tier: 'experimental',
  },
  {
    id: 'second-spelling',
    label: 'Second spelling proposed in Mermaid issue #9252',
    tier: 'experimental',
  },

  // ── deferred ──────────────────────────────────────────────────────────────
  {
    id: 'event-subprocesses',
    label: 'Event sub-processes and transactions',
    tier: 'deferred',
  },
  {
    id: 'nested-lanes',
    label: 'Nested lanes',
    tier: 'deferred',
  },
  {
    id: 'vertical-layout',
    label: 'Vertical layout',
    tier: 'deferred',
  },
  {
    id: 'formal-grammar',
    label: 'Formal core parser',
    tier: 'deferred',
  },


  // ── out of scope ──────────────────────────────────────────────────────────
  { id: 'xml-import-export',    label: 'BPMN XML import / export',        tier: 'out-of-scope' },
  { id: 'execution-semantics',  label: 'Full BPMN 2.0 execution semantics', tier: 'out-of-scope' },
  { id: 'bpmnjs-runtime',       label: 'bpmn-js runtime dependency',      tier: 'out-of-scope' },
  { id: 'choreography',         label: 'Choreography diagrams',            tier: 'out-of-scope' },
  { id: 'conversation',         label: 'Conversation diagrams',            tier: 'out-of-scope' },
];

// ---------------------------------------------------------------------------
// Plugin integration capability registry
// ---------------------------------------------------------------------------

/**
 * Adapter-level (plugin) capabilities — distinct from individual BPMN elements.
 * These cover the integration path (Mermaid host, package artifact, browser).
 */
export const PLUGIN_CAPABILITIES: PluginCapability[] = [
  {
    id: 'plugin-package',
    label: '@okhp3/mermaid-diagram-bpmn package',
    tier: 'packaged',
    evidence: 'fixtures/plugin-smoke/smoke.mjs checks the installed tarball with a real host in Node.',
    note: 'npm pack produces dist/index.mjs, dist/index.cjs, dist/index.d.ts, dist/index.d.cts',
  },
  {
    id: 'register-plugins',
    label: 'mermaid.registerPlugins() API',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts registers with registerPlugins and calls mermaid.render()',
  },
  {
    id: 'lazy-and-script-tag',
    label: 'Lazy entry, script-tag build and command line (0.2.0 source)',
    tier: 'implemented',
    evidence: 'fixtures/plugin-smoke/smoke.mjs checks the packed package',
  },
  {
    id: 'editor-support',
    label: 'Editor support through the Mermaid language service (0.2.0 source)',
    tier: 'implemented',
    evidence: 'bpmn-language.test.ts and the packed consumer',
  },
  {
    id: 'register-external-diagrams',
    label: 'mermaid.registerPlugins(), and the older registerExternalDiagrams()',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts registers the plugin through both and renders with mermaid.render().',
  },
  {
    id: 'real-browser-default-security',
    label: 'Component does not pass securityLevel:"loose" to mermaid.initialize()',
    tier: 'implemented',
    evidence: 'app/e2e/host-demo.spec.ts checks real SVG, metadata, process text and downloads in the browser.',
  },
  {
    id: 'theme-variable-binding',
    label: 'Live theme-variable binding (FR-018)',
    tier: 'source-verified',
    evidence: 'bpmn-plugin-integration.test.ts checks concurrent renders with independent theme variables.',
  },
];

// ---------------------------------------------------------------------------
// Convenience groupings (used by support matrix on Home page)
// ---------------------------------------------------------------------------

/** Items that work in a real Mermaid host (source-verified or packaged). */
export const BPMN_MERMAID_VERIFIED = BPMN_CAPABILITIES.filter(
  c => c.tier === 'source-verified' || c.tier === 'packaged',
);

/** Items with unit tests but no Mermaid host assertion of their own. */
export const BPMN_PLAYGROUND_ONLY = BPMN_CAPABILITIES.filter(
  c => c.tier === 'implemented',
);

/** Experimental items. */
export const BPMN_EXPERIMENTAL = BPMN_CAPABILITIES.filter(c => c.tier === 'experimental');

/** Deferred items. */
export const BPMN_DEFERRED = BPMN_CAPABILITIES.filter(c => c.tier === 'deferred');

/** Out-of-scope items. */
export const BPMN_OUT_OF_SCOPE = BPMN_CAPABILITIES.filter(c => c.tier === 'out-of-scope');
