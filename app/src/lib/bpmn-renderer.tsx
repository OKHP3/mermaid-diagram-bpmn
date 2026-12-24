import { useState, useRef } from 'react';
import { useLocation } from 'wouter';
import { parse } from './bpmn-parser';
import { layoutGraph } from './bpmn-layout';
import type { BpmnLayoutEdge, BpmnLayoutNode, PoolLayout, LaneLayout, TextLayout } from './bpmn-layout';
import { BpmnNode, BpmnFlow } from './bpmn-db';
import { getStyles, LIGHT_THEME } from './bpmn-styles';
import {
  EVENT_RADIUS,
  EVENT_INTERMEDIATE_INNER_RADIUS,
  GATEWAY_HALF,
  TASK_RX,
  TASK_MARKER_OFFSET_X,
  TASK_MARKER_OFFSET_Y,
  SUBPROCESS_MARKER_HALF,
  LABEL_FONT_SIZE,
  SMALL_FONT_SIZE,
  POOL_LABEL_FONT_SIZE,
  ARROW_LENGTH,
  MESSAGE_START_RADIUS,
  FLOW_LABEL_PAD,
  routePath,
  arrowHead,
  defaultSlash,
  messageStart,
} from './bpmn-shapes';

/** Font size of flow labels in the workbench, where they use the monospace face. */
const FLOW_LABEL_FONT_SIZE = 10;

/** Share of the font size between the middle of a line and its baseline, for sans-serif text. */
const BASELINE = 0.35;

/**
 * Wrapped text. Each line is positioned by its own baseline, so the output
 * does not rely on dominant-baseline support in exported files.
 */
function Label({ block, size, className, transform }: { block: TextLayout; size: number; className: string; transform?: string }) {
  if (block.lines.length === 0) return null;
  const first = block.y - ((block.lines.length - 1) * block.lineHeight) / 2 + size * BASELINE;
  if (block.lines.length === 1) {
    return (
      <text x={block.x} y={first} textAnchor={block.anchor} fontSize={size} className={className} transform={transform}>
        {block.lines[0]}
      </text>
    );
  }
  return (
    <text textAnchor={block.anchor} fontSize={size} className={className} transform={transform}>
      {block.lines.map((line, i) => (
        <tspan key={i} x={block.x} y={first + i * block.lineHeight}>{line}</tspan>
      ))}
    </text>
  );
}

function TaskIcon({ subtype, x, y }: { subtype?: string; x: number; y: number }) {
  if (subtype === 'user') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <circle cx="0" cy="-3.5" r="3.5" className="bpmn-task-marker" />
        <path d="M-6.5 7 C-6.5 1 6.5 1 6.5 7" className="bpmn-task-marker" strokeLinecap="round" />
      </g>
    );
  }
  if (subtype === 'service') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <circle cx="0" cy="0" r="4.5" className="bpmn-task-marker" />
        <circle cx="0" cy="0" r="1.8" className="bpmn-task-marker" />
        {Array.from({ length: 8 }, (_, i) => {
          const c = Math.cos((i * Math.PI) / 4), sn = Math.sin((i * Math.PI) / 4);
          return <line key={i} x1={c * 4.5} y1={sn * 4.5} x2={c * 7} y2={sn * 7} className="bpmn-task-marker" />;
        })}
      </g>
    );
  }
  if (subtype === 'script') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <rect x="-5" y="-6.5" width="10" height="13" rx="1.5" className="bpmn-task-marker" />
        <line x1="-2.5" y1="-3" x2="2.5" y2="-3" className="bpmn-task-marker" />
        <line x1="-2.5" y1="0" x2="2.5" y2="0" className="bpmn-task-marker" />
        <line x1="-2.5" y1="3" x2="0.5" y2="3" className="bpmn-task-marker" />
      </g>
    );
  }
  if (subtype === 'send' || subtype === 'receive') {
    // BPMN fills the envelope of a send task and leaves the receive envelope open.
    const sent = subtype === 'send';
    return (
      <g transform={`translate(${x}, ${y})`}>
        <rect x="-7" y="-5" width="14" height="10" rx="1" className={sent ? 'bpmn-task-marker bpmn-task-marker-filled' : 'bpmn-task-marker'} />
        <polyline points="-7,-5 0,0.5 7,-5" className={sent ? 'bpmn-task-marker bpmn-task-marker-cut' : 'bpmn-task-marker'} />
      </g>
    );
  }
  return null;
}

interface NodeInteraction {
  onClick?: () => void;
  tooltip?: string;
  onEnter?: (e: React.MouseEvent) => void;
  onLeave?: () => void;
  isHovered?: boolean;
}

/** A concise, stable label for the accessible representation of a BPMN node. */
function getNodeAccessibleName(node: BpmnNode): string {
  const label = node.label?.trim() || 'Unnamed';

  if (node.kind === 'event') {
    const eventKind = node.position === 'start'
      ? 'Start'
      : node.position === 'end'
        ? 'End'
        : 'Intermediate';
    return `${eventKind} event: ${label}`;
  }

  if (node.kind === 'task') {
    const taskKind = node.subtype
      ? `${node.subtype.charAt(0).toUpperCase()}${node.subtype.slice(1)} task`
      : 'Task';
    return `${taskKind}: ${label}`;
  }

  if (node.kind === 'gateway') {
    const gatewayKind = node.subtype === 'xor'
      ? 'Exclusive'
      : node.subtype === 'and'
        ? 'Parallel'
        : node.subtype === 'or'
          ? 'Inclusive'
          : 'Gateway';
    return `${gatewayKind} gateway: ${label}`;
  }

  if (node.kind === 'note') {
    return `Annotation: ${label}`;
  }

  return `Process node: ${label}`;
}

function renderNode(node: BpmnNode, lnode: BpmnLayoutNode, interaction?: NodeInteraction, isDotted?: boolean) {
  const { x, y, width, height } = lnode;
  const hw = width / 2, hh = height / 2;
  const hasClick = !!interaction?.onClick;
  const accessibleName = getNodeAccessibleName(node);
  // Tasks and gateways announce their own name when they open a page; events keep their kind.
  const openName = node.kind === 'event' ? accessibleName : node.label?.trim() || 'Unnamed';
  const group = {
    role: hasClick ? 'button' : 'group',
    'aria-label': hasClick ? `Open ${openName}` : accessibleName,
    tabIndex: hasClick ? 0 : undefined,
    style: hasClick ? { cursor: 'pointer' } : undefined,
    onClick: interaction?.onClick,
    onKeyDown: hasClick
      ? (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') interaction?.onClick?.(); }
      : undefined,
    onMouseEnter: interaction?.onEnter,
    onMouseLeave: interaction?.onLeave,
  };
  let shape: React.ReactNode = null;

  if (node.kind === 'event') {
    const position = node.position ?? 'start';
    shape = (
      <>
        <circle cx={x} cy={y} r={EVENT_RADIUS} className={position === 'end' ? 'bpmn-event-end' : position === 'start' ? 'bpmn-event bpmn-event-start' : 'bpmn-event'} />
        {position === 'intermediate' && (
          <circle cx={x} cy={y} r={EVENT_INTERMEDIATE_INNER_RADIUS} className="bpmn-event-inner" />
        )}
        <Label block={lnode.label} size={SMALL_FONT_SIZE} className="bpmn-text" />
      </>
    );
  } else if (node.kind === 'gateway') {
    const half = GATEWAY_HALF;
    shape = (
      <>
        <polygon points={`${x},${y - half} ${x + half},${y} ${x},${y + half} ${x - half},${y}`} className="bpmn-gateway" />
        {node.subtype === 'xor' && (
          <>
            <line x1={x - 6.5} y1={y - 6.5} x2={x + 6.5} y2={y + 6.5} className="bpmn-gateway-marker" />
            <line x1={x + 6.5} y1={y - 6.5} x2={x - 6.5} y2={y + 6.5} className="bpmn-gateway-marker" />
          </>
        )}
        {node.subtype === 'and' && (
          <>
            <line x1={x} y1={y - 10} x2={x} y2={y + 10} className="bpmn-gateway-marker" />
            <line x1={x - 10} y1={y} x2={x + 10} y2={y} className="bpmn-gateway-marker" />
          </>
        )}
        {node.subtype === 'or' && <circle cx={x} cy={y} r={9} className="bpmn-gateway-or-marker" />}
        <Label block={lnode.label} size={SMALL_FONT_SIZE} className="bpmn-text" />
      </>
    );
  } else if (node.kind === 'note') {
    // BPMN text annotation: an open bracket on the left of the text.
    shape = (
      <>
        <rect x={x - hw} y={y - hh} width={width} height={height} className="bpmn-annotation-body" />
        <path d={`M ${x - hw + 9} ${y - hh} H ${x - hw} V ${y + hh} H ${x - hw + 9}`} className="bpmn-annotation" />
        <Label block={lnode.label} size={LABEL_FONT_SIZE} className="bpmn-text" />
      </>
    );
  } else {
    const markerY = y + hh - SUBPROCESS_MARKER_HALF - 3;
    shape = (
      <>
        <rect x={x - hw} y={y - hh} width={width} height={height} rx={TASK_RX} className={node.kind === 'call' ? 'bpmn-task bpmn-task-call' : 'bpmn-task'} />
        {interaction?.isHovered && (
          <rect x={x - hw} y={y - hh} width={width} height={height} rx={TASK_RX} className="bpmn-task-hover" />
        )}
        {isDotted && (
          <rect x={x - hw} y={y - hh} width={width} height={height} rx={TASK_RX} className="bpmn-task-ext" />
        )}
        {node.kind === 'subprocess' ? (
          <>
            <rect x={x - SUBPROCESS_MARKER_HALF} y={markerY - SUBPROCESS_MARKER_HALF} width={2 * SUBPROCESS_MARKER_HALF} height={2 * SUBPROCESS_MARKER_HALF} rx={1} className="bpmn-subprocess-marker" />
            <line x1={x - 3.5} y1={markerY} x2={x + 3.5} y2={markerY} className="bpmn-subprocess-marker" />
            <line x1={x} y1={markerY - 3.5} x2={x} y2={markerY + 3.5} className="bpmn-subprocess-marker" />
          </>
        ) : (
          <TaskIcon subtype={node.subtype} x={x - hw + TASK_MARKER_OFFSET_X} y={y - hh + TASK_MARKER_OFFSET_Y} />
        )}
        <Label block={lnode.label} size={LABEL_FONT_SIZE} className="bpmn-text bpmn-task-text" />
      </>
    );
  }

  return (
    <g key={node.id} data-id={node.id} {...group}>
      <g aria-hidden="true">{shape}</g>
    </g>
  );
}

function renderFlow(flow: BpmnFlow, edge: BpmnLayoutEdge | undefined) {
  if (!edge || edge.points.length < 2) return null;
  const isMessage = flow.kind === 'message';
  const isAssociation = flow.kind === 'association';
  const d = isAssociation
    ? routePath(edge.points, 0)
    : routePath(edge.points, undefined, isMessage ? 2 * MESSAGE_START_RADIUS : 0, ARROW_LENGTH - 1);
  const start = isMessage ? messageStart(edge.points) : undefined;
  const slash = flow.kind === 'default' ? defaultSlash(edge.points) : undefined;
  return (
    <g key={`flow-${flow.id}`} data-id={flow.id}>
      <path
        d={d}
        fill="none"
        className={isAssociation ? 'bpmn-flow--association' : `bpmn-flow-${flow.kind}`}
        strokeDasharray={isAssociation ? '2 3' : undefined}
      />
      {!isAssociation && (
        <polygon points={arrowHead(edge.points).join(' ')} className={isMessage ? 'bpmn-arrow-open' : 'bpmn-arrow'} />
      )}
      {start && <circle cx={start.x} cy={start.y} r={MESSAGE_START_RADIUS} className="bpmn-message-start" />}
      {slash && <line x1={slash[0]} y1={slash[1]} x2={slash[2]} y2={slash[3]} className="bpmn-slash" />}
    </g>
  );
}

function renderFlowLabel(flow: BpmnFlow, edge: BpmnLayoutEdge | undefined) {
  const block = edge?.label;
  if (!block) return null;
  // Flow labels are set in the monospace face, one size down, which matches the width the layout reserved.
  const widest = Math.max(...block.lines.map(line => [...line].length * FLOW_LABEL_FONT_SIZE * 0.6));
  const height = block.lines.length * block.lineHeight;
  return (
    <g key={`flow-label-${flow.id}`} className="bpmn-edge-label">
      <rect
        x={(block.anchor === 'middle' ? block.x - widest / 2 : block.anchor === 'end' ? block.x - widest : block.x) - FLOW_LABEL_PAD}
        y={block.y - height / 2}
        width={widest + 2 * FLOW_LABEL_PAD} height={height} rx={3}
        className="bpmn-edge-label-box"
      />
      <Label block={block} size={FLOW_LABEL_FONT_SIZE} className="bpmn-text-muted" />
    </g>
  );
}

function renderPools(pools: PoolLayout[], lanes: LaneLayout[]) {
  // Participant names read bottom to top, as BPMN draws horizontal pools.
  const header = (band: PoolLayout, pool: boolean) => {
    const cx = band.x + band.headerWidth / 2, cy = band.y + band.height / 2;
    return (
      <Label
        block={{ lines: band.lines, x: cx, y: cy, lineHeight: LABEL_FONT_SIZE + 3, anchor: 'middle' }}
        size={pool ? POOL_LABEL_FONT_SIZE : LABEL_FONT_SIZE}
        className={pool ? 'bpmn-text-label' : 'bpmn-text'}
        transform={`rotate(-90, ${cx}, ${cy})`}
      />
    );
  };
  return (
    <>
      {pools.map(pool => (
        <g key={`pool-${pool.id}`} data-id={pool.id}>
          <rect x={pool.x} y={pool.y} width={pool.headerWidth} height={pool.height} className="bpmn-pool-header" />
          <rect x={pool.x} y={pool.y} width={pool.width} height={pool.height} className="bpmn-pool" />
          {header(pool, true)}
        </g>
      ))}
      {lanes.map(lane => (
        <g key={`lane-${lane.id}`} data-id={lane.id}>
          <rect x={lane.x} y={lane.y} width={lane.headerWidth} height={lane.height} className="bpmn-lane-header" />
          <rect x={lane.x} y={lane.y} width={lane.width} height={lane.height} className="bpmn-lane" />
          {header(lane, false)}
        </g>
      ))}
    </>
  );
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
  /** Node IDs that should render with a dashed border (e.g. extension/optional skills). */
  dottedNodeIds?: string[];
}

export function BpmnRenderer({ source, nodeLinks, nodeTooltips, interactivityHint, dottedNodeIds }: BpmnRendererProps) {
  const [, navigate] = useLocation();
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const hasInteractions = !!(nodeLinks || nodeTooltips);

  try {
    const db = parse(source);
    const nodes = db.getNodes();

    if (nodes.length === 0) {
      return (
        <div className="w-full h-full flex items-center justify-center text-muted-foreground">
          <p className="text-sm font-mono">No nodes parsed. Check your bpmn-beta syntax.</p>
        </div>
      );
    }

    const layout = layoutGraph(db);
    const edges = new Map(layout.edges.map(edge => [edge.id, edge]));
    const boxes = new Map(layout.nodes.map(box => [box.id, box]));
    const flows = db.getFlows();

    const tooltipText = hoveredNode ? nodeTooltips?.[hoveredNode] : undefined;

    return (
      <div ref={containerRef} style={{ position: 'relative' }}>
        <svg
          className="w-full h-full"
          viewBox={`0 0 ${Math.ceil(layout.width)} ${Math.ceil(layout.height)}`}
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-labelledby="bpmn-title bpmn-desc"
        >
          <title id="bpmn-title">{db.getAccTitle() ?? 'BPMN Diagram'}</title>
          <desc id="bpmn-desc">{db.getAccDescription() ?? 'A bpmn-beta diagram'}</desc>

          <defs>
            <style>{getStyles(LIGHT_THEME)}</style>
          </defs>

          {layout.hasPools && renderPools(layout.pools, layout.lanes)}

          {flows.map(flow => renderFlow(flow, edges.get(flow.id)))}

          {nodes.map(node => {
            const lnode = boxes.get(node.id);
            if (!lnode) return null;
            const link = nodeLinks?.[node.id];
            const interaction: NodeInteraction | undefined = hasInteractions
              ? {
                  onClick: link ? () => navigate(link) : undefined,
                  tooltip: nodeTooltips?.[node.id],
                  onEnter: (e: React.MouseEvent) => {
                    const container = containerRef.current;
                    if (!container) return;
                    setHoveredNode(node.id);
                    if (nodeTooltips?.[node.id]) {
                      const rect = container.getBoundingClientRect();
                      setTooltipPos({
                        x: e.clientX - rect.left,
                        y: e.clientY - rect.top,
                      });
                    }
                  },
                  onLeave: () => setHoveredNode(null),
                  isHovered: hoveredNode === node.id,
                }
              : undefined;
            const isDotted = !!(dottedNodeIds?.includes(node.id));
            return renderNode(node, lnode, interaction, isDotted);
          })}

          {flows.map(flow => renderFlowLabel(flow, edges.get(flow.id)))}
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
            <p className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-1.5">
              Triggers when
            </p>
            <p className="text-[10px] italic text-foreground/75 leading-snug">
              "{tooltipText}"
            </p>
            <p className="text-[9px] text-primary/70 mt-1.5 font-mono">
              Click to view skill →
            </p>
          </div>
        )}

        {nodeLinks && interactivityHint !== false && (
          <p className="mt-2 text-[10px] font-mono text-muted-foreground/50 text-center select-none">
            {typeof interactivityHint === 'string' ? interactivityHint : 'Click any node to navigate'}
          </p>
        )}
      </div>
    );
  } catch (err) {
    return (
      <div className="w-full h-full flex items-center justify-center text-destructive p-4">
        <pre className="text-xs font-mono whitespace-pre-wrap">{(err as Error).message}</pre>
      </div>
    );
  }
}
