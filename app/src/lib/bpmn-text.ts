/**
 * bpmn-text.ts
 *
 * Draws a bpmn-beta diagram in character cells: the same lanes, shapes and
 * routed flows as the SVG output, for terminals, code reviews and plain-text
 * documents. It expects a layout computed with `CELL_METRICS`, where every
 * coordinate is a whole cell and a shape spans x - w/2 to x + w/2 inclusive.
 *
 * Framework-free and deterministic. Lines end with "\n" and carry no trailing
 * spaces.
 */
import type { BpmnLayout, Point, TextLayout } from './bpmn-layout.js';
import type { BpmnNode, BpmnFlow, BpmnPool, BpmnLane } from './bpmn-db.js';

export interface TextModel {
  nodes: BpmnNode[];
  flows: BpmnFlow[];
  pools: BpmnPool[];
  lanes: BpmnLane[];
  title: string;
  description: string;
}

export interface TextOptions {
  /** Printed above the drawing when given. */
  title?: string;
  /** Use only 7-bit ASCII characters. */
  ascii?: boolean;
}

// Direction bits of a line cell: north, east, south, west.
const N = 1, E = 2, S = 4, W = 8;
const UNICODE_LINES = ' ╵╶└╷│┌├╴┘─┴┐┤┬┼';
const ASCII_LINES = ' |-+|||+-+-+++++';

/** Cells a character occupies: 2 for East Asian wide characters and most emoji. */
export function cellWidth(ch: string): number {
  const cp = ch.codePointAt(0) ?? 0;
  if (cp < 0x1100) return 1;
  return (cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3)
    || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60)
    || (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1faff) || (cp >= 0x20000 && cp <= 0x3fffd) ? 2 : 1;
}

/** Width of a string in cells. */
export const textWidth = (text: string): number => [...text].reduce((sum, ch) => sum + cellWidth(ch), 0);

class Canvas {
  private readonly cells: string[][];
  private readonly frame: number[][];
  private readonly lines: number[][];
  private readonly dotted: boolean[][];

  constructor(readonly width: number, readonly height: number, private readonly ascii: boolean) {
    const grid = <T>(value: T) => Array.from({ length: height }, () => Array.from({ length: width }, () => value));
    this.cells = grid('');
    this.frame = grid(0);
    this.lines = grid(0);
    this.dotted = grid(false);
  }

  private inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }

  put(x: number, y: number, ch: string) { if (this.inside(x, y)) this.cells[y][x] = ch; }

  /** Writes text from `x`, leaving the cell after a wide character empty. */
  write(x: number, y: number, text: string) {
    for (const ch of text) {
      this.put(x, y, ch);
      if (cellWidth(ch) === 2) this.put(x + 1, y, '\u0000');
      x += cellWidth(ch);
    }
  }

  /** Adds a straight stroke to a line layer; strokes that meet join into corners and tees. */
  stroke(layer: 'frame' | 'lines', a: Point, b: Point, dotted = false) {
    const grid = layer === 'frame' ? this.frame : this.lines;
    const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let i = 0; i <= steps; i++) {
      const x = a.x + dx * i, y = a.y + dy * i;
      if (!this.inside(x, y)) continue;
      if (i > 0) grid[y][x] |= dx > 0 ? W : dx < 0 ? E : dy > 0 ? N : S;
      if (i < steps) grid[y][x] |= dx > 0 ? E : dx < 0 ? W : dy > 0 ? S : N;
      if (layer === 'lines' && dotted) this.dotted[y][x] = true;
    }
  }

  toString(): string {
    const table = this.ascii ? ASCII_LINES : UNICODE_LINES;
    const rows = this.cells.map((row, y) => row.map((ch, x) => {
      if (ch === '\u0000') return '';
      if (ch) return ch;
      const bits = this.lines[y][x] || this.frame[y][x];
      if (!bits) return ' ';
      if (this.lines[y][x] && this.dotted[y][x] && !this.ascii) {
        if (bits === (N | S) || bits === N || bits === S) return '┊';
        if (bits === (E | W) || bits === E || bits === W) return '┄';
      }
      if (this.lines[y][x] && this.dotted[y][x] && this.ascii) {
        if (bits === (N | S) || bits === N || bits === S) return ':';
        if (bits === (E | W) || bits === E || bits === W) return '.';
      }
      return table[bits];
    }).join('').replace(/\s+$/, ''));
    while (rows.length && !rows[rows.length - 1]) rows.pop();
    return rows.join('\n');
  }
}

const GATEWAY: Record<string, string> = { xor: 'X', and: '+', or: 'O' };

/** Row of the first line. A block with spare room sits at the top of it. */
function firstRow(block: TextLayout): number {
  return Math.floor(block.y - (block.lines.length - 1) / 2 + 1e-6);
}

function writeBlock(canvas: Canvas, block: TextLayout) {
  const top = firstRow(block);
  block.lines.forEach((line, i) => {
    const width = textWidth(line);
    const x = block.anchor === 'middle' ? Math.round(block.x - (width - 1) / 2)
      : block.anchor === 'end' ? Math.round(block.x) - width + 1 : Math.round(block.x);
    canvas.write(x, top + i, line);
  });
}

export function drawText(model: TextModel, layout: BpmnLayout, options: TextOptions = {}): string {
  const ascii = !!options.ascii;
  const canvas = new Canvas(Math.ceil(layout.width) + 2, Math.ceil(layout.height) + 2, ascii);
  const corner = ascii ? ['+', '+', '+', '+'] : ['╭', '╮', '╰', '╯'];
  const flat = ascii ? ['-', '|'] : ['─', '│'];
  const arrows = ascii ? { r: '>', l: '<', d: 'v', u: '^' } : { r: '▶', l: '◀', d: '▼', u: '▲' };

  // ---- Pools and lanes -------------------------------------------------------
  for (const band of [...layout.pools, ...layout.lanes]) {
    const x0 = band.x, x1 = band.x + band.width, y0 = band.y, y1 = band.y + band.height;
    canvas.stroke('frame', { x: x0, y: y0 }, { x: x1, y: y0 });
    canvas.stroke('frame', { x: x1, y: y0 }, { x: x1, y: y1 });
    canvas.stroke('frame', { x: x1, y: y1 }, { x: x0, y: y1 });
    canvas.stroke('frame', { x: x0, y: y1 }, { x: x0, y: y0 });
    if (band.headerWidth > 0) {
      canvas.stroke('frame', { x: x0 + band.headerWidth, y: y0 }, { x: x0 + band.headerWidth, y: y1 });
      const top = Math.round((y0 + y1) / 2 - (band.lines.length - 1) / 2);
      band.lines.forEach((line, i) => canvas.write(x0 + 2, top + i, line));
    }
  }

  // ---- Flows -----------------------------------------------------------------
  const flows = new Map(model.flows.map(flow => [flow.id, flow]));
  const heads: { x: number; y: number; ch: string }[] = [];
  for (const edge of layout.edges) {
    const flow = flows.get(edge.id);
    const points = edge.points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    if (!flow || points.length < 2) continue;
    if (flow.kind === 'association') {
      // A straight dotted line between the two shapes.
      const [a, b] = [points[0], points[points.length - 1]];
      const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      for (let i = 1; i < steps; i++) {
        canvas.put(Math.round(a.x + ((b.x - a.x) * i) / steps), Math.round(a.y + ((b.y - a.y) * i) / steps), ascii ? '.' : '·');
      }
      continue;
    }
    for (let i = 1; i < points.length; i++) canvas.stroke('lines', points[i - 1], points[i], flow.kind === 'message');
    const tip = points[points.length - 1], before = points[points.length - 2];
    const dx = Math.sign(tip.x - before.x), dy = Math.sign(tip.y - before.y);
    heads.push({ x: tip.x - dx, y: tip.y - dy, ch: dx > 0 ? arrows.r : dx < 0 ? arrows.l : dy > 0 ? arrows.d : arrows.u });
  }
  for (const head of heads) canvas.put(head.x, head.y, head.ch);

  // ---- Nodes -----------------------------------------------------------------
  const nodes = new Map(model.nodes.map(node => [node.id, node]));
  for (const box of layout.nodes) {
    const node = nodes.get(box.id);
    if (!node) continue;
    const x = Math.round(box.x), y = Math.round(box.y);
    const hw = Math.round(box.width / 2), hh = Math.round(box.height / 2);
    if (node.kind === 'event') {
      const mark = node.position === 'end' ? (ascii ? '@' : '●') : node.position === 'intermediate' ? (ascii ? 'o' : '◎') : ' ';
      canvas.write(x - 1, y, `(${mark})`);
    } else if (node.kind === 'gateway') {
      canvas.write(x - 1, y, `<${GATEWAY[node.subtype ?? ''] ?? ' '}>`);
    } else if (node.kind === 'note') {
      for (let r = y - hh; r <= y + hh; r++) {
        for (let c = x - hw; c <= x + hw; c++) canvas.put(c, r, ' ');
        canvas.put(x - hw, r, ascii ? '|' : r === y - hh ? '┌' : r === y + hh ? '└' : '│');
      }
      if (ascii) { canvas.put(x - hw + 1, y - hh, '-'); canvas.put(x - hw + 1, y + hh, '-'); }
    } else {
      for (let r = y - hh; r <= y + hh; r++) {
        for (let c = x - hw; c <= x + hw; c++) {
          const edgeRow = r === y - hh || r === y + hh, edgeCol = c === x - hw || c === x + hw;
          canvas.put(c, r, edgeRow && edgeCol ? corner[(r === y - hh ? 0 : 2) + (c === x - hw ? 0 : 1)]
            : edgeRow ? flat[0] : edgeCol ? flat[1] : ' ');
        }
      }
      // The task type sits on the top border; a collapsed subprocess carries [+] below.
      if (node.kind === 'task' && node.subtype) canvas.write(x - hw + 2, y - hh, ` ${node.subtype} `);
      if (node.kind === 'subprocess') canvas.write(x - 1, y + hh, '[+]');
      if (node.kind === 'call') canvas.write(x - hw + 2, y - hh, ' call ');
    }
    writeBlock(canvas, box.label);
  }

  // ---- Flow labels -----------------------------------------------------------
  for (const edge of layout.edges) if (edge.label) writeBlock(canvas, edge.label);

  const drawing = canvas.toString();
  return options.title ? `${options.title}\n\n${drawing}` : drawing;
}
