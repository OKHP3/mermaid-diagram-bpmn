import { useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { useLocation } from 'wouter';
import { isActivity } from './bpmn-db';
import { fold } from './bpmn-fold';
import { layoutGraph } from './bpmn-layout';
import type { BpmnLayoutNode } from './bpmn-layout';
import { parse } from './bpmn-parser';
import { buildScene } from './bpmn-scene';
import type { PathStep, Prim, SceneItem } from './bpmn-scene';
import { TASK_RX } from './bpmn-shapes';
import { getStyles, LIGHT_THEME } from './bpmn-styles';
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
}

function drawingOf(source: string, depth?: number, focus?: string) {
  const db = fold(parse(source), { depth, focus, views: depth === undefined });
  // The stylesheet sets labels on connectors in the monospaced brand font.
  const layout = layoutGraph(db, { measureFlowLabel: monospaceWidth });
  return {
    empty: db.getNodes().length === 0 && db.getPools().length === 0,
    title: db.getAccTitle() ?? (db.getDiagramTitle() || 'BPMN Diagram'),
    description: db.getAccDescription() ?? 'A bpmn-beta diagram',
    boxes: new Map<string, BpmnLayoutNode>(layout.nodes.map(node => [node.id, node])),
    kinds: new Map(db.getNodes().map(node => [node.id, node.kind])),
    scene: buildScene(db, layout),
  };
}

export function BpmnRenderer({ source, nodeLinks, nodeTooltips, interactivityHint, accentNodeIds, depth, focus }: BpmnRendererProps) {
  const [, navigate] = useLocation();
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const id = useId();

  const result = useMemo(() => {
    try {
      return { drawing: drawingOf(source, depth, focus) };
    } catch (error) {
      return { message: (error as Error).message };
    }
  }, [source, depth, focus]);

  if (!result.drawing) {
    return (
      <div className="w-full h-full flex items-center justify-center text-destructive p-4">
        <pre className="text-xs font-mono whitespace-pre-wrap">{result.message}</pre>
      </div>
    );
  }
  const { empty, title, description, boxes, kinds, scene } = result.drawing;
  if (empty) {
    return (
      <div className="w-full h-full flex items-center justify-center text-muted-foreground">
        <p className="text-sm font-mono">No nodes parsed. Check your bpmn-beta syntax.</p>
      </div>
    );
  }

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

  function node(item: SceneItem) {
    const link = nodeLinks?.[item.id];
    const open = link ? () => navigate(link) : undefined;
    // Linked tasks and gateways announce their label; linked events keep their type, which their label rarely says.
    const linkName = kinds.get(item.id) === 'event' ? item.name : item.name.slice(item.name.indexOf(': ') + 2);
    const box = boxes.get(item.id)!;
    const overlay = (className: string) => (
      <rect x={n(box.x - box.width / 2)} y={n(box.y - box.height / 2)} width={n(box.width)} height={n(box.height)} rx={TASK_RX} className={className} />
    );
    const activity = isActivity({ kind: kinds.get(item.id)! });
    return (
      <g
        key={`node-${item.id}`}
        role={open ? 'button' : 'group'}
        aria-label={open ? `Open ${linkName}` : item.name}
        tabIndex={open ? 0 : undefined}
        style={open ? { cursor: 'pointer' } : undefined}
        onClick={open}
        onKeyDown={open ? (event: KeyboardEvent) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          open();
        } : undefined}
        onMouseEnter={interactive ? event => enter(event, item.id) : undefined}
        onMouseLeave={interactive ? () => setHoveredNode(null) : undefined}
      >
        <g aria-hidden="true">
          {item.prims.map(shape)}
          {interactive && activity && hoveredNode === item.id && overlay('bpmn-task-hover')}
          {activity && accentNodeIds?.includes(item.id) && overlay('bpmn-task-accent')}
        </g>
      </g>
    );
  }

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <svg
        className="w-full h-full"
        viewBox={[scene.x, scene.y, scene.width, scene.height].map(n).join(' ')}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-labelledby={`${id}title ${id}desc`}
      >
        <title id={`${id}title`}>{title}</title>
        <desc id={`${id}desc`}>{description}</desc>
        <defs><style>{getStyles(LIGHT_THEME)}</style></defs>
        {scene.items.map((item, i) => (item.kind === 'node' ? node(item) : (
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
