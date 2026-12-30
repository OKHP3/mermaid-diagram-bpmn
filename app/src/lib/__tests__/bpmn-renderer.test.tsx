// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { BpmnRenderer } from '../bpmn-renderer';
import { LIGHT_THEME, getStyles } from '../bpmn-styles';

const mockNavigate = vi.hoisted(() => vi.fn());

vi.mock('wouter', () => ({
  useLocation: () => ['/', mockNavigate],
}));

const MINIMAL_SOURCE = `process-map
start s1 "Start"
task t1 "My Task"
end e1 "End"
s1 --> t1
t1 --> e1`;

const ACCESSIBLE_SOURCE = `process-map
accTitle: Purchase request review
accDescr: A reviewer checks a purchase request and records the outcome.
start s1 "Start"
task t1 "Review request"
task t2 "Record outcome"
end e1 "End"
s1 --> t1
t1 --> t2
t2 --> e1`;

const SEMANTIC_NODE_SOURCE = `process-map
accTitle: Request decision
accDescr: A request is reviewed before it is approved or rejected.
start s1 "Request received"
task:user t1 "Review request"
xor g1 "Approved?"
task:service t2 "Record decision"
end e1 "Request complete"
s1 --> t1
t1 --> g1
g1 --> t2
t2 --> e1`;

const ASSOCIATION_SOURCE = `process-map
start s1 "Start"
task t1 "Review request"
end e1 "Complete"
note n1 "See SLA policy"
s1 --> t1
t1 --> e1
t1 --- n1`;

it('draws a level or a page of the source, and otherwise what the source folds', () => {
  const source = `process-map
start s "Order"
subprocess credit "Check credit" {
  lane clerk "Clerk" {
    task a "Review"
  }
}
s --> credit
credit@{ view: collapsed }`;
  const texts = (props: { depth?: number; focus?: string }) => {
    const { container, unmount } = render(<BpmnRenderer source={source} {...props} />);
    const found = Array.from(container.querySelectorAll('svg text'), element => element.textContent);
    unmount();
    return found;
  };
  expect(texts({})).toEqual(expect.arrayContaining(['Order', 'Check credit']));
  expect(texts({})).not.toContain('Review');
  expect(texts({ depth: 1 })).toEqual(expect.arrayContaining(['Order', 'Clerk', 'Review']));
  expect(texts({ focus: 'credit' })).toContain('Review');
  expect(texts({ focus: 'credit' })).not.toContain('Order');
});

it('opens and closes sub-processes where the page asks for it', () => {
  const source = `process-map
subprocess a "Pack" {
  task b "Wrap"
}
subprocess c "Ship"`;
  const onFold = vi.fn();
  const { container, rerender } = render(<BpmnRenderer source={source} onFold={onFold} />);
  const control = () => container.querySelector<SVGElement>('[aria-expanded]')!;
  expect(container.querySelectorAll('[aria-expanded]')).toHaveLength(1);
  expect([control().getAttribute('aria-expanded'), control().getAttribute('aria-label')]).toEqual(['true', 'Sub-process: Pack']);
  fireEvent.click(control());
  expect(onFold).toHaveBeenLastCalledWith('a', 'collapsed');

  rerender(<BpmnRenderer source={source} onFold={onFold} views={new Map([['a', 'collapsed']])} />);
  expect(control().getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(control());
  fireEvent.keyDown(control(), { key: 'Enter' });
  expect(onFold).toHaveBeenLastCalledWith('a', 'expanded');

  rerender(<BpmnRenderer source={source} />);
  expect(control()).toBeNull();
});

it('draws the links of the text, which open a new tab or say that they lead nowhere from here', () => {
  const source = `process-map
subprocess a "Pack" {
  task b "Wrap"
}
task c "Ship"
click a href "https://example.com/pack" "Why this step"
click b href "#wrap"
click c href "https://example.com/ship"`;
  const onRelativeLink = vi.fn();
  const { container, rerender } = render(<BpmnRenderer source={source} onFold={vi.fn()} onRelativeLink={onRelativeLink} />);
  const link = (name: string) => container.querySelector(`a[aria-label="${name}"]`)!;
  expect(link('Why this step: Pack').querySelector('title')!.textContent).toBe('Why this step');
  expect([link('Task: Ship').getAttribute('target'), link('Task: Ship').getAttribute('rel')]).toEqual(['_blank', 'noopener noreferrer']);
  expect(container.querySelector('[role="button"] a, a [role="button"], [aria-hidden="true"] a')).toBeNull();
  expect(fireEvent.click(link('Task: Wrap'))).toBe(false);
  expect(onRelativeLink).toHaveBeenCalledWith({ href: '#wrap' });

  // A page that gives its shapes an address of its own keeps it.
  rerender(<BpmnRenderer source={source} nodeLinks={{ c: '/skills' }} />);
  expect(container.querySelector('a[href="https://example.com/ship"]')).toBeNull();
  expect(container.querySelector('[aria-label="Open Ship"]')).not.toBeNull();
});

it('renders a labeled self loop with an arrow and a separate forward flow', () => {
  const { container, getByText } = render(<BpmnRenderer source={`process-map
task review "Review"
end done "Done"
review --> review: "Retry"
review --> done`} />);
  const loop = container.querySelector('path.bpmn-flow-conditional');
  // Out of the right side, over the top, and back in: three rounded corners or more.
  expect(loop?.getAttribute('d')?.match(/Q/g)?.length).toBeGreaterThanOrEqual(3);
  expect(loop?.parentElement?.querySelector('polygon.bpmn-arrow')).not.toBeNull();
  expect(getByText('Retry').previousElementSibling?.getAttribute('class')).toBe('bpmn-chip');
  expect(container.querySelectorAll('path.bpmn-flow-sequence')).toHaveLength(1);
});

describe('BpmnRenderer — interactive behaviour', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  it('renders without interactive props and shows no role=button', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    expect(container.querySelector('[role="button"]')).toBeNull();
  });

  it('adds role=button on a task node that has a link', () => {
    const { container } = render(
      <BpmnRenderer source={MINIMAL_SOURCE} nodeLinks={{ t1: '/skills/my-task' }} />,
    );
    const button = container.querySelector('[role="button"]');
    expect(button).not.toBeNull();
  });

  it('shows hover overlay rect when a linked node is moused over', () => {
    const { container } = render(
      <BpmnRenderer source={MINIMAL_SOURCE} nodeLinks={{ t1: '/skills/my-task' }} />,
    );

    expect(container.querySelector('.bpmn-task-hover')).toBeNull();

    const button = container.querySelector('[role="button"]')!;
    fireEvent.mouseEnter(button);

    expect(container.querySelector('.bpmn-task-hover')).not.toBeNull();
  });

  it('removes hover overlay rect after mouse leaves', () => {
    const { container } = render(
      <BpmnRenderer source={MINIMAL_SOURCE} nodeLinks={{ t1: '/skills/my-task' }} />,
    );

    const button = container.querySelector('[role="button"]')!;
    fireEvent.mouseEnter(button);
    expect(container.querySelector('.bpmn-task-hover')).not.toBeNull();

    fireEvent.mouseLeave(button);
    expect(container.querySelector('.bpmn-task-hover')).toBeNull();
  });

  it('shows tooltip text when a node with a tooltip is moused over', () => {
    const { container, queryByText } = render(
      <BpmnRenderer
        source={MINIMAL_SOURCE}
        nodeLinks={{ t1: '/skills/my-task' }}
        nodeTooltips={{ t1: 'when the task is ready to start' }}
      />,
    );

    expect(queryByText(/when the task is ready to start/)).toBeNull();

    const button = container.querySelector('[role="button"]')!;
    fireEvent.mouseEnter(button, { clientX: 120, clientY: 80 });

    expect(queryByText(/when the task is ready to start/)).not.toBeNull();
  });

  it('hides tooltip after mouse leaves', () => {
    const { container, queryByText } = render(
      <BpmnRenderer
        source={MINIMAL_SOURCE}
        nodeLinks={{ t1: '/skills/my-task' }}
        nodeTooltips={{ t1: 'when the task is ready to start' }}
      />,
    );

    const button = container.querySelector('[role="button"]')!;
    fireEvent.mouseEnter(button, { clientX: 120, clientY: 80 });
    expect(queryByText(/when the task is ready to start/)).not.toBeNull();

    fireEvent.mouseLeave(button);
    expect(queryByText(/when the task is ready to start/)).toBeNull();
  });

  it('renders parsed notes as an open bracket with their text', () => {
    const { container, getByText } = render(<BpmnRenderer source={ASSOCIATION_SOURCE} />);

    expect(container.querySelector('.bpmn-annotation')).not.toBeNull();
    expect(getByText('See SLA policy')).toBeTruthy();
    expect(container.querySelector('[aria-label="Annotation: See SLA policy"]')).not.toBeNull();
  });

  it('calls navigate when Enter is pressed on a linked node', () => {
    const { container } = render(
      <BpmnRenderer source={MINIMAL_SOURCE} nodeLinks={{ t1: '/skills/my-task' }} />,
    );

    const button = container.querySelector('[role="button"]')!;
    fireEvent.keyDown(button, { key: 'Enter' });

    expect(mockNavigate).toHaveBeenCalledOnce();
    expect(mockNavigate).toHaveBeenCalledWith('/skills/my-task');
  });

  it('calls navigate when Space is pressed on a linked node', () => {
    const { container } = render(
      <BpmnRenderer source={MINIMAL_SOURCE} nodeLinks={{ t1: '/skills/my-task' }} />,
    );

    const button = container.querySelector('[role="button"]')!;
    fireEvent.keyDown(button, { key: ' ' });

    expect(mockNavigate).toHaveBeenCalledOnce();
    expect(mockNavigate).toHaveBeenCalledWith('/skills/my-task');
  });

  it('does not call navigate when other keys are pressed', () => {
    const { container } = render(
      <BpmnRenderer source={MINIMAL_SOURCE} nodeLinks={{ t1: '/skills/my-task' }} />,
    );

    const button = container.querySelector('[role="button"]')!;
    fireEvent.keyDown(button, { key: 'Tab' });
    fireEvent.keyDown(button, { key: 'Escape' });

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('calls navigate when the linked node is clicked', () => {
    const { container } = render(
      <BpmnRenderer source={MINIMAL_SOURCE} nodeLinks={{ t1: '/skills/my-task' }} />,
    );

    const button = container.querySelector('[role="button"]')!;
    fireEvent.click(button);

    expect(mockNavigate).toHaveBeenCalledOnce();
    expect(mockNavigate).toHaveBeenCalledWith('/skills/my-task');
  });

  it('says what is wrong when the source does not parse', () => {
    const { getByText } = render(<BpmnRenderer source="not-valid-bpmn" />);
    expect(getByText(/Line 1: The first line must be process-map/)).toBeTruthy();
  });

  it('says so when there is nothing to draw', () => {
    const { getByText } = render(<BpmnRenderer source="process-map" />);
    expect(getByText(/No nodes parsed/)).toBeTruthy();
  });

  it('renders association flows as dotted connectors without an arrowhead', () => {
    const { container } = render(<BpmnRenderer source={ASSOCIATION_SOURCE} />);
    const association = container.querySelector('path.bpmn-flow-association');
    expect(association).not.toBeNull();
    expect(association?.parentElement?.querySelector('[class^="bpmn-arrow"]')).toBeNull();
    expect(container.querySelector('svg style')?.textContent).toMatch(/\.bpmn-flow-association \{[^}]*stroke-dasharray: 1 4/);
  });

  it('sizes the background of a flow label for the font it is drawn in', () => {
    const { container } = render(<BpmnRenderer source={'process-map\nxor g "Ok?"\ntask t "Do it"\ng --> t: "millimeters"'} />);
    const chip = container.querySelector('rect.bpmn-chip')!;
    // 11 characters at 0.6 em of 11.96 px.
    expect(Number(chip.getAttribute('width'))).toBeGreaterThan(11 * 0.6 * 11.9);
  });
});

// ── SVG accessibility semantics ───────────────────────────────────────────────

describe('BpmnRenderer — SVG accessibility semantics', () => {
  it('identifies the root SVG as a labelled group so individual nodes remain exposed', () => {
    const { container } = render(<BpmnRenderer source={ACCESSIBLE_SOURCE} />);
    expect(container.querySelector('svg')?.getAttribute('role')).toBe('group');
  });

  it('labels the SVG with its accessibility title', () => {
    const { container } = render(<BpmnRenderer source={ACCESSIBLE_SOURCE} />);
    const svg = container.querySelector('svg')!;
    const title = svg.querySelector('title')!;

    expect(title.textContent).toBe('Purchase request review');
    expect(svg.getAttribute('aria-labelledby')?.split(/\s+/)).toContain(title.id);
  });

  it('includes the diagram accessibility description', () => {
    const { container } = render(<BpmnRenderer source={ACCESSIBLE_SOURCE} />);
    const description = container.querySelector('svg desc');

    expect(description?.textContent).toBe(
      'A reviewer checks a purchase request and records the outcome.',
    );
  });

  it('gives every linked task button a non-empty accessible name', () => {
    const { container } = render(
      <BpmnRenderer
        source={ACCESSIBLE_SOURCE}
        nodeLinks={{ t1: '/skills/review', t2: '/skills/record' }}
      />,
    );
    const linkedTasks = container.querySelectorAll('svg g[role="button"]');

    expect(linkedTasks).toHaveLength(2);
    linkedTasks.forEach(task => {
      expect(task.getAttribute('aria-label')?.trim()).toBeTruthy();
    });
  });

  it('gives every unlinked task, event, and gateway a named group', () => {
    const { container } = render(<BpmnRenderer source={SEMANTIC_NODE_SOURCE} />);
    const expectedLabels = [
      'Start event: Request received',
      'User task: Review request',
      'Exclusive gateway: Approved?',
      'Service task: Record decision',
      'End event: Request complete',
    ];

    expectedLabels.forEach((label) => {
      const node = container.querySelector(`svg g[aria-label="${label}"]`);
      expect(node, `expected accessible node "${label}"`).not.toBeNull();
      expect(node?.getAttribute('role')).toBe('group');
    });
  });

  it('keeps a linked task as one labelled button and hides its visual children', () => {
    const { container } = render(
      <BpmnRenderer
        source={SEMANTIC_NODE_SOURCE}
        nodeLinks={{ t1: '/skills/review-request' }}
      />,
    );
    const taskButton = container.querySelector(
      'svg g[role="button"][aria-label="Open Review request"]',
    );

    expect(taskButton).not.toBeNull();
    expect(taskButton?.getAttribute('tabindex')).toBe('0');
    expect(taskButton?.querySelector(':scope > g[aria-hidden="true"]')).not.toBeNull();
    expect(
      container.querySelector('svg g[role="group"][aria-label="User task: Review request"]'),
      'linked task must not also be announced as a separate group',
    ).toBeNull();
  });

  it('makes linked events and gateways interactive with named controls', () => {
    const { container } = render(
      <BpmnRenderer
        source={SEMANTIC_NODE_SOURCE}
        nodeLinks={{
          s1: '/skills/intake',
          g1: '/skills/gap-analysis',
          e1: '/skills/handoff',
        }}
      />,
    );

    expect(container.querySelector('svg g[role="button"][aria-label="Open Start event: Request received"]')).not.toBeNull();
    expect(container.querySelector('svg g[role="button"][aria-label="Open End event: Request complete"]')).not.toBeNull();
    expect(container.querySelector('svg g[role="button"][aria-label="Open Approved?"]')).not.toBeNull();
  });
});

// ── CSS injection ─────────────────────────────────────────────────────────────
// Confirms that the renderer embeds a <style> block inside the SVG and that
// the block contains the class names produced by getStyles().  If the
// getStyles() call is ever accidentally removed the SVG will silently render
// unstyled; these tests catch that regression.

describe('BpmnRenderer — bpmn-styles CSS injection', () => {
  it('renders a <style> element inside the SVG', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const svg = container.querySelector('svg');
    expect(svg, 'expected an <svg> element to be rendered').not.toBeNull();
    const style = svg!.querySelector('style');
    expect(style, 'expected a <style> element inside the SVG').not.toBeNull();
  });

  it('<style> block contains .bpmn-task class', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain('.bpmn-task');
  });

  it('<style> block contains .bpmn-event class', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain('.bpmn-event');
  });

  it('<style> block contains .bpmn-flow-sequence class', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain('.bpmn-flow-sequence');
  });

  it('<style> block is non-empty', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent!.trim().length).toBeGreaterThan(0);
  });

  it('exactly one <style> element is injected per SVG', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const styles = container.querySelectorAll('svg style');
    expect(styles.length).toBe(1);
  });
});

// ── DM Sans font injection ────────────────────────────────────────────────────
// The .bpmn-text and .bpmn-text-label classes declare
//   font-family: var(--app-font-sans, 'DM Sans', system-ui, sans-serif)
// These tests confirm the rendered SVG <style> block contains the DM Sans
// fallback, and that the two node-label classes are present in the same block.
// A future edit that drops the font-family or swaps the font will fail here.

describe('BpmnRenderer — DM Sans font in SVG style block', () => {
  it("<style> block contains 'DM Sans' as a font-family value", () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain('DM Sans');
  });

  it('<style> block declares font-family on .bpmn-text', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain('.bpmn-text');
    expect(style.textContent).toContain('font-family');
  });

  it('<style> block declares font-family on .bpmn-text-label', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain('.bpmn-text-label');
    expect(style.textContent).toContain('font-family');
  });

  it("<style> block contains 'JetBrains Mono' as a font-family value for muted labels", () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain('JetBrains Mono');
  });

  it('<style> block declares font-family on .bpmn-text-muted', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain('.bpmn-text-muted');
    expect(style.textContent).toContain('font-family');
  });
});

// ── LIGHT_THEME color values in style block ───────────────────────────────────
// The renderer calls getStyles(LIGHT_THEME), so the <style> block must contain
// LIGHT_THEME's CSS custom-property values.

describe('BpmnRenderer — LIGHT_THEME color values in SVG style block', () => {
  it('<style> block contains LIGHT_THEME.mainBkg (hsl(var(--card)))', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain(LIGHT_THEME.mainBkg);
  });

  it('<style> block contains LIGHT_THEME.nodeBorder (hsl(var(--foreground)))', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain(LIGHT_THEME.nodeBorder);
  });

  it('<style> block contains LIGHT_THEME.primaryColor (hsl(var(--primary)))', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain(LIGHT_THEME.primaryColor);
  });

  it('<style> block contains LIGHT_THEME.textColor (hsl(var(--foreground)))', () => {
    const { container } = render(<BpmnRenderer source={MINIMAL_SOURCE} />);
    const style = container.querySelector('svg style')!;
    expect(style.textContent).toContain(LIGHT_THEME.textColor);
  });

  it('getStyles(LIGHT_THEME) contains hsl(var(...)) patterns — confirms LIGHT_THEME is CSS-variable-based', () => {
    // This is the inverse guard: LIGHT_THEME must stay on CSS custom properties so it
    // resolves correctly inside the browser.  If this test fails, LIGHT_THEME was changed
    // to use concrete values, which would break the React renderer's theming.
    const styles = getStyles(LIGHT_THEME);
    expect(styles).toMatch(/hsl\(var\(/);
  });

});
