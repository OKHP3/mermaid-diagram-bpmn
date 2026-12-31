import { Fragment, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { useLocation } from 'wouter';
import { isActivity } from './bpmn-db';
import type { BpmnView } from './bpmn-db';
import { fold } from './bpmn-fold';
import { isRelative, linkText } from './bpmn-links';
import type { BpmnLink } from './bpmn-links';
import { layoutGraph } from './bpmn-layout';
import type { BpmnLayoutNode } from './bpmn-layout';
import { parse } from './bpmn-parser';
import { buildScene } from './bpmn-scene';
import type { PathStep, Prim, SceneItem } from './bpmn-scene';
import { FOLD_CLASS, TASK_RX, foldControl, foldName } from './bpmn-shapes';
import { getFoldStyles, getStyles, LIGHT_THEME } from './bpmn-styles';
import { themeOf } from './bpmn-source-theme';
import { monospaceWidth } from './bpmn-text';

const n = (value: number) => +value.toFixed(2);
const pathData = (steps: PathStep[]) =>
  steps.map(([command, ...values]) => command + values.map(value => (typeof value === 'number' ? n(value) : Number(value))).join(' ')).join('');

/** One scene primitive as JSX. Colors come from the stylesheet, by class. */
function shape(prim: Prim, key: number): ReactNode {
  switch (prim.tag) {
    case 'circle':
      return <circle key={key} cx={n(prim.cx)} cy={n(prim.cy)} r={n(prim.r)} className={prim.cls} />;
    case 'rect':
      return <rect key={key} x={n(prim.x)} y={n(prim.y)} width={n(prim.width)} height={n(prim.height)} rx={prim.rx} className={prim.cls} />;
    case 'polygon':
      return <polygon key={key} points={prim.points.map(n).join(' ')} className={prim.cls} />;
    case 'path':
      return <path key={key} d={pathData(prim.d)} className={prim.cls} />;
    case 'text': {
      const { lines, turn } = prim;
      return (
        <text
          key={key} className={prim.cls} fontSize={n(prim.size)} textAnchor={prim.anchor} fontWeight={prim.bold ? 600 : undefined}
          x={lines.length === 1 ? n(lines[0].x) : undefined} y={lines.length === 1 ? n(lines[0].y) : undefined}
          transform={turn ? `rotate(-90 ${n(turn.x)} ${n(turn.y)})` : undefined}
        >
          {lines.length === 1 ? lines[0].text : lines.map((line, i) => <tspan key={i} x={n(line.x)} y={n(line.y)}>{line.text}</tspan>)}
        </text>
      );
    }
  }
}

export interface BpmnRendererProps {
  source: string;
  nodeLinks?: Record<string, string>;
  nodeTooltips?: Record<string, string>;
  /**
   * Caption rendered below the SVG when the diagram has interactive nodes.
   * - Omit (or pass `undefined`) to show the default "Click any node to navigate" hint
   *   whenever `nodeLinks` is non-empty.
   * - Pass a custom string to override the default hint text.
   * - Pass `false` to suppress the hint entirely.
   */
  interactivityHint?: string | false;
  /** Activities outlined in the accent color. A dashed outline would mean an event sub-process. */
  accentNodeIds?: string[];
  /** How many levels of sub-process to draw open, whatever the source folds. Without it, the source decides. */
  depth?: number;
  /** A sub-process or call to draw on its own. */
  focus?: string;
  /** What the reader opened or closed by hand, by id. It counts more than the source and `depth`. */
  views?: ReadonlyMap<string, BpmnView>;
  /** Makes sub-processes with contents open and close with a click, Enter or Space. The parent keeps the answer in `views`. */
  onFold?: (id: string, view: BpmnView) => void;
  /** A click on a link to an address like "#a1", which leads nowhere from here. */
  onRelativeLink?: (link: BpmnLink) => void;
}

function drawingOf(source: string, depth?: number, focus?: string, reader?: ReadonlyMap<string, BpmnView>) {
  const db = fold(parse(source), { depth, focus, views: depth === undefined, reader });
  // The stylesheet sets labels on connectors in the monospaced brand font.
  const layout = layoutGraph(db, { measureFlowLabel: monospaceWidth });
  return {
    empty: db.getNodes().length === 0 && db.getPools().length === 0,
    title: db.getAccTitle() ?? (db.getDiagramTitle() || 'BPMN Diagram'),
    description: db.getAccDescription() ?? 'A process-map diagram',
    boxes: new Map<string, BpmnLayoutNode>(layout.nodes.map(node => [node.id, node])),
    kinds: new Map(db.getNodes().map(node => [node.id, node.kind])),
    scene: buildScene(db, layout),
    theme: themeOf(source),
  };
}

export function BpmnRenderer({ source, nodeLinks, nodeTooltips, interactivityHint, accentNodeIds, depth, focus, views, onFold, onRelativeLink }: BpmnRendererProps) {
  const [, navigate] = useLocation();
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const id = useId();

  const result = useMemo(() => {
    try {
      return { drawing: drawingOf(source, depth, focus, views) };
    } catch (error) {
      return { message: (error as Error).message };
    }
  }, [source, depth, focus, views]);

  // Opening or closing swaps the control, so the keyboard goes on at the new one.
  const foldedId = useRef<string | null>(null);
  useLayoutEffect(() => {
    const controls = containerRef.current?.querySelectorAll<SVGElement>('[aria-expanded]') ?? [];
    Array.from(controls).find(control => control.getAttribute('data-id') === foldedId.current)?.focus({ preventScroll: true });
    foldedId.current = null;
  }, [views]);

  if (!result.drawing) {
    return (
      <div className="w-full h-full flex items-center justify-center text-destructive p-4">
        <pre className="text-xs font-mono whitespace-pre-wrap">{result.message}</pre>
      </div>
    );
  }
  const { empty, title, description, boxes, kinds, scene, theme } = result.drawing;
  if (empty) {
    return (
      <div className="w-full h-full flex items-center justify-center text-muted-foreground">
        <p className="text-sm font-mono">No nodes parsed. Check your process-map syntax.</p>
      </div>
    );
  }

  const colors = theme ?? LIGHT_THEME;
  const interactive = !!(nodeLinks || nodeTooltips);
  const tooltipText = hoveredNode ? nodeTooltips?.[hoveredNode] : undefined;

  function enter(event: MouseEvent, nodeId: string) {
    const container = containerRef.current;
    if (!container) return;
    setHoveredNode(nodeId);
    if (nodeTooltips?.[nodeId]) {
      const rect = container.getBoundingClientRect();
      setTooltipPos({ x: event.clientX - rect.left, y: event.clientY - rect.top });
    }
  }

  /** What makes an element a button. */
  const press = (act: () => void) => ({
    role: 'button',
    tabIndex: 0,
    style: { cursor: 'pointer' },
    onClick: act,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      act();
    },
  });

  /** A link from the text. It opens a new tab, so nobody loses what they are writing here. */
  const anchor = (link: BpmnLink, name: string, inside: ReactNode) => (
    <a
      href={link.href} className="bpmn-link" aria-label={name}
      {...(isRelative(link) ? {
        onClick: (event: MouseEvent) => { event.preventDefault(); onRelativeLink?.(link); },
      } : { target: '_blank', rel: 'noopener noreferrer' })}
    >
      <title>{linkText(link)}</title>
      {inside}
    </a>
  );

  function node(item: SceneItem) {
    const route = nodeLinks?.[item.id];
    const open = route ? () => navigate(route) : undefined;
    const link = open ? undefined : item.link;
    const foldTo = (view: BpmnView) => press(() => {
      foldedId.current = item.id;
      onFold!(item.id, view);
    });
    const folded = onFold && !open && item.view === 'collapsed';
    // Linked tasks and gateways announce their label; linked events keep their type, which their label rarely says.
    const linkName = kinds.get(item.id) === 'event' ? item.name : item.name.slice(item.name.indexOf(': ') + 2);
    const box = boxes.get(item.id)!;
    const overlay = (className: string) => (
      <rect x={n(box.x - box.width / 2)} y={n(box.y - box.height / 2)} width={n(box.width)} height={n(box.height)} rx={TASK_RX} className={className} />
    );
    const activity = isActivity({ kind: kinds.get(item.id)! });
    const inside = <>
      {item.prims.map(shape)}
      {interactive && activity && hoveredNode === item.id && overlay('bpmn-task-hover')}
      {activity && accentNodeIds?.includes(item.id) && overlay('bpmn-task-accent')}
      {folded && overlay('bpmn-fold-ring')}
    </>;
    const element = (
      <g
        key={`node-${item.id}`}
        role="group"
        {...(open ? press(open) : folded ? foldTo('expanded') : undefined)}
        aria-label={open ? `Open ${linkName}` : link ? undefined : item.name}
        aria-expanded={folded ? false : undefined}
        data-id={folded ? item.id : undefined}
        className={folded ? FOLD_CLASS.collapsed : undefined}
        onMouseEnter={interactive ? event => enter(event, item.id) : undefined}
        onMouseLeave={interactive ? () => setHoveredNode(null) : undefined}
      >
        {link ? anchor(link, item.name, inside) : <g aria-hidden="true">{inside}</g>}
      </g>
    );
    if (!onFold || item.view !== 'expanded') return element;
    const at = foldControl(box.x + box.width / 2, box.y - box.height / 2, 1);
    return (
      <Fragment key={`node-${item.id}`}>
        {element}
        <g {...foldTo('collapsed')} aria-label={foldName(item.name)} aria-expanded data-id={item.id} className="bpmn-fold-control">
          <rect {...at.target} className="bpmn-fold-target" />
          <rect {...at.box} rx={3} className="bpmn-fold-box" />
          <path d={at.minus} className="bpmn-subprocess-marker" />
          <rect {...at.target} rx={5} className="bpmn-fold-ring" />
        </g>
      </Fragment>
    );
  }

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <svg
        className="w-full h-full"
        viewBox={[scene.x, scene.y, scene.width, scene.height].map(n).join(' ')}
        preserveAspectRatio="xMidYMid meet"
        style={theme && { background: theme.background }}
        role="group"
        aria-labelledby={`${id}title ${id}desc`}
      >
        <title id={`${id}title`}>{title}</title>
        <desc id={`${id}desc`}>{description}</desc>
        <defs><style>{getStyles(colors) + (onFold ? getFoldStyles(colors) : '')}</style></defs>
        {scene.items.map((item, i) => (item.kind === 'node' ? node(item) : item.kind === 'link' ? (
          <Fragment key={`link-${item.id}`}>{anchor(item.link!, item.name, item.prims.map(shape))}</Fragment>
        ) : (
          <g key={`${item.kind}-${item.id}-${i}`} role={item.name ? 'img' : undefined} aria-label={item.name || undefined}>{item.prims.map(shape)}</g>
        )))}
      </svg>

      {tooltipText && hoveredNode && (
        <div
          style={{
            position: 'absolute',
            left: tooltipPos.x + 10,
            top: tooltipPos.y + 10,
            pointerEvents: 'none',
            zIndex: 50,
            width: 200,
          }}
          className="rounded-lg border border-border bg-card shadow-lg p-2.5"
        >
          <p className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
            Triggers when
          </p>
          <p className="text-[10px] italic text-foreground/75 leading-snug">
            "{tooltipText}"
          </p>
          <p className="text-[9px] text-primary mt-1.5 font-mono">
            Click to view skill →
          </p>
        </div>
      )}

      {nodeLinks && interactivityHint !== false && (
        <p className="mt-2 text-[10px] font-mono text-muted-foreground text-center select-none">
          {typeof interactivityHint === 'string' ? interactivityHint : 'Click any node to navigate'}
        </p>
      )}
    </div>
  );
}
