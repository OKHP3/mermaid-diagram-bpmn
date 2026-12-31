/**
 * Host demo orchestration with a mocked Mermaid browser API.
 *
 * @vitest-environment happy-dom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// ── Mock declarations (must use vi.hoisted so they are available inside the ──
// ── vi.mock() factory, which is hoisted to the top of the file by Vitest).  ──

const { mockInitialize, mockRegisterPlugins, mockRender } = vi.hoisted(() => ({
  mockInitialize: vi.fn(),
  mockRegisterPlugins: vi.fn(),
  mockRender: vi.fn(),
}));

vi.mock('mermaid/slim', () => ({
  default: {
    initialize: mockInitialize,
    registerPlugins: mockRegisterPlugins,
    render: mockRender,
  },
}));

// Lightweight stub so vi.mock of bpmn-plugin resolves quickly.
vi.mock('@/lib/bpmn-plugin', () => ({
  bpmnPlugin: { id: 'process-map', detector: () => false, loader: async () => ({}) },
  MERMAID_VERSION_TARGET: '99.99.99',
}));

// ── Component import (after mocks) ────────────────────────────────────────────

import MermaidHostDemo from '@/pages/MermaidHostDemo';

// ── SVG stubs ─────────────────────────────────────────────────────────────────

/**
 * A realistic stub SVG containing the bpmn-* classes the real plugin produces.
 * Used by mock mermaid.render() so the component's dangerouslySetInnerHTML
 * path renders the classes for DOM assertion.
 */
/**
 * NOTE: These stubs intentionally omit <defs> even though the real plugin output
 * contains one.  happy-dom's HTML parser drops all SVG children that follow a
 * <defs> element, and dangerouslySetInnerHTML uses innerHTML (HTML-mode parse).
 * Omitting <defs> lets the class-name assertions pass in the test environment.
 * In a real browser the full SVG (with <defs>) is rendered correctly.
 */
function makeSvgStub(id: string): string {
  return [
    `<svg id="${id}" role="img" xmlns="http://www.w3.org/2000/svg">`,
    `  <g class="bpmn-event"><circle r="18"/></g>`,
    `  <g class="bpmn-task"><rect width="120" height="52"/></g>`,
    `  <g class="bpmn-flow-sequence"><line/></g>`,
    `</svg>`,
  ].join('\n');
}

function makePurchaseOrderSvgStub(id: string): string {
  return [
    `<svg id="${id}" role="img" xmlns="http://www.w3.org/2000/svg">`,
    `  <g class="bpmn-pool"><rect/></g>`,
    `  <g class="bpmn-lane"><rect/></g>`,
    `  <g class="bpmn-task"><rect/></g>`,
    `  <g class="bpmn-gateway"><polygon/></g>`,
    `  <g class="bpmn-flow-conditional"><line/></g>`,
    `</svg>`,
  ].join('\n');
}

function makeIntermediateEventSvgStub(id: string): string {
  return [
    `<svg id="${id}" role="img" xmlns="http://www.w3.org/2000/svg">`,
    `  <g><circle r="18" class="bpmn-event"/><circle r="13" class="bpmn-event"/></g>`,
    `  <text>Validated</text>`,
    `</svg>`,
  ].join('\n');
}

// ── Test helpers ──────────────────────────────────────────────────────────────

function setupHappyMocks() {
  mockRegisterPlugins.mockResolvedValue(undefined);
  mockRender.mockImplementation((id: string, _source: string, options?: { format: string }) => {
    // demo-error-case uses intentionally invalid source → render throws
    if (id === 'demo-error-case') {
      return Promise.reject(new Error('Line 2: pools cannot be nested'));
    }
    if (options?.format === 'ascii') {
      return Promise.resolve({ text: '[s1] start | Request received\n[s1] --> [t1]' });
    }
    return Promise.resolve({
      svg: id === 'demo-intermediate-event'
        ? makeIntermediateEventSvgStub(id)
        : id === 'demo-linear' || id === 'demo-gateway'
        ? makeSvgStub(id)
        : makePurchaseOrderSvgStub(id),
    });
  });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('MermaidHostDemo — initialization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupHappyMocks();
  });

  it('calls mermaid.initialize() on mount', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => expect(mockInitialize).toHaveBeenCalledOnce());
  });

  it('initializes Mermaid with its default strict security level', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => expect(mockInitialize).toHaveBeenCalledWith({
      startOnLoad: false,
      theme: 'default',
    }));
  });

  it('calls mermaid.registerPlugins() with bpmnPlugin', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => expect(mockRegisterPlugins).toHaveBeenCalledOnce());

    const [pluginArray] = mockRegisterPlugins.mock.calls[0] as [unknown[]];
    expect(Array.isArray(pluginArray)).toBe(true);
    expect(pluginArray).toHaveLength(1);
    expect((pluginArray[0] as { id: string }).id).toBe('process-map');
  });
});

describe('MermaidHostDemo installation', () => {
  it('links to plugin installation under the site base path', () => {
    setupHappyMocks();
    render(<MermaidHostDemo />);

    const link = within(screen.getByTestId('host-demo-install')).getByRole('link', { name: 'Plugin installation' });
    expect(link.getAttribute('href')).toBe(`${import.meta.env.BASE_URL}plugin`);
  });
});

describe('MermaidHostDemo — diagram rendering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupHappyMocks();
  });

  it('calls mermaid.render() for every diagram entry', async () => {
    render(<MermaidHostDemo />);
    // The rendered demo catalog includes the collapsed subprocess regression
    // case in addition to the original examples and the error case.
    await waitFor(() => expect(mockRender).toHaveBeenCalledTimes(14));

    const renderIds = mockRender.mock.calls.map(([id]: [string]) => id);
    expect(new Set(renderIds)).toEqual(new Set([
      'demo-linear',
      'demo-intermediate-event',
      'demo-gateway',
      'demo-purchase-order',
      'demo-cross-pool',
      'demo-employee-onboarding',
      'demo-quote-to-order',
      'demo-insurance-claim',
      'demo-payment-retry',
      'demo-event-gateway',
      'demo-refund-agent',
      'demo-support-ticket',
      'demo-collapsed-subprocess',
      'demo-error-case',
    ]));
  });

  it('injects bpmn-task class from linear diagram SVG into DOM', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => {
      const el = document.querySelector('[data-testid="svg-output-demo-linear"] .bpmn-task');
      expect(el).not.toBeNull();
    });
  });

  it('opens and copies the native process text for a rendered diagram', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    try {
      render(<MermaidHostDemo />);
      const panel = await screen.findByTestId('svg-output-demo-linear');
      const details = panel.closest('[data-testid="diagram-panel-demo-linear"]')?.querySelector('details');
      expect(details).not.toBeNull();
      await act(async () => {
        details!.open = true;
        fireEvent(details!, new Event('toggle'));
      });

      const text = await screen.findByText(/Request received/);
      expect(mockRender).toHaveBeenCalledWith('demo-linear-text', expect.stringContaining('process-map'), { format: 'ascii' });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy process text' }));
      });
      await screen.findByText('Process text copied.');
      expect(writeText).toHaveBeenCalledWith(text.textContent);
    } finally {
      writeText.mockRestore();
    }
  });

  it('injects bpmn-event class from linear diagram SVG into DOM', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => {
      const el = document.querySelector('[data-testid="svg-output-demo-linear"] .bpmn-event');
      expect(el).not.toBeNull();
    });
  });

  it('injects the intermediate event double-ring SVG and label into the DOM', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => {
      const panel = document.querySelector('[data-testid="svg-output-demo-intermediate-event"]');
      expect(panel?.querySelectorAll('circle')).toHaveLength(2);
      expect(panel?.textContent).toContain('Validated');
    });
  });

  it('injects bpmn-flow-sequence class from linear diagram SVG into DOM', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => {
      const el = document.querySelector(
        '[data-testid="svg-output-demo-linear"] .bpmn-flow-sequence',
      );
      expect(el).not.toBeNull();
    });
  });

  it('injects bpmn-pool class from purchase-order SVG into DOM', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => {
      const el = document.querySelector(
        '[data-testid="svg-output-demo-purchase-order"] .bpmn-pool',
      );
      expect(el).not.toBeNull();
    });
  });

  it('injects bpmn-gateway class from purchase-order SVG into DOM', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => {
      const el = document.querySelector(
        '[data-testid="svg-output-demo-purchase-order"] .bpmn-gateway',
      );
      expect(el).not.toBeNull();
    });
  });

  it('shows version metadata panel with target version', async () => {
    render(<MermaidHostDemo />);
    await waitFor(() => {
      expect(screen.getByTestId('version-metadata')).not.toBeNull();
    });
    expect(screen.getByTestId('version-metadata').textContent).toContain('99.99.99');
  });
});

describe('MermaidHostDemo — error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows registration error panel if registerPlugins throws', async () => {
    mockRegisterPlugins.mockRejectedValue(
      new Error('Failed to register: duplicate id'),
    );

    render(<MermaidHostDemo />);
    await waitFor(() => {
      expect(screen.getByTestId('registration-error')).not.toBeNull();
    });
    expect(screen.getByTestId('registration-error').textContent).toContain(
      'Plugin registration failed',
    );
  });

  it('shows inline error panel for a single diagram if render() throws', async () => {
    mockRegisterPlugins.mockResolvedValue(undefined);
    mockRender.mockImplementation((id: string) => {
      if (id === 'demo-linear') {
        return Promise.reject(new Error('parse error: unexpected token'));
      }
      return Promise.resolve({ svg: makePurchaseOrderSvgStub(id) });
    });

    render(<MermaidHostDemo />);
    await waitFor(() => {
      expect(screen.getByTestId('error-demo-linear')).not.toBeNull();
    });
    expect(screen.getByTestId('error-demo-linear').textContent).toContain('Render error');
    // The other diagram should still render without error
    await waitFor(() => {
      const el = document.querySelector(
        '[data-testid="svg-output-demo-purchase-order"] .bpmn-pool',
      );
      expect(el).not.toBeNull();
    });
  });

  it('does NOT show the registration error panel on successful render', async () => {
    mockRegisterPlugins.mockResolvedValue(undefined);
    mockRender.mockResolvedValue({ svg: makeSvgStub('demo-linear') });

    render(<MermaidHostDemo />);
    await waitFor(() => expect(mockRender).toHaveBeenCalled());
    await waitFor(() => expect(document.querySelector('[data-testid^="svg-output-"] svg')).not.toBeNull());
    expect(screen.queryByTestId('registration-error')).toBeNull();
  });
});
