/**
 * bpmn-text.test.ts
 *
 * The character-cell drawing of a bpmn-beta diagram: the same lanes, shapes
 * and routed flows as the SVG output, for terminals and plain-text reviews.
 */
import { describe, it, expect } from 'vitest';
import { parse } from '../bpmn-parser';
import { layoutGraph, CELL_METRICS } from '../bpmn-layout';
import { drawText, cellWidth, textWidth } from '../bpmn-text';

function draw(source: string, options: { ascii?: boolean; title?: string } = {}): string {
  const db = parse(source);
  const model = {
    nodes: db.getNodes(), flows: db.getFlows(), pools: db.getPools(), lanes: db.getLanes(),
    title: db.getAccTitle() ?? '', description: db.getAccDescription() ?? '',
  };
  return drawText(model, layoutGraph(db, { ...CELL_METRICS, measure: text => textWidth(text) }), options);
}

const DECISION = `bpmn-beta
start s1 "Request Raised"
task:user t1 "Review Request"
xor g1 "Approved?"
task:service t2 "Issue Purchase Order"
task:user t3 "Notify Rejection"
end e1 "Order Issued"
end e2 "Rejected"
s1 --> t1
t1 --> g1
g1 --> t2: "yes"
g1 --> t3: "no"
t2 --> e1
t3 --> e2`;

describe('drawText', () => {
  it('draws a decision with both branches, labels and arrowheads', () => {
    expect('\n' + draw(DECISION)).toBe(`
                                                             ╭─ service ─────────╮
                  ╭─ user ────────────╮    Approved?   yes   │   Issue Purchase  │
      ( )────────▶│   Review Request  │──────▶<X>───────────▶│       Order       │───────▶(●)
 Request Raised   ╰───────────────────╯        │             │                   │    Order Issued
                                               │             ╰───────────────────╯
                                               │
                                               │no           ╭─ user ────────────╮
                                               └────────────▶│  Notify Rejection │───────▶(●)
                                                             ╰───────────────────╯      Rejected`);
  });

  it('draws the same diagram in 7-bit ASCII', () => {
    const text = draw(DECISION, { ascii: true });
    expect(text).toMatch(/^[\x20-\x7e\n]+$/);
    expect(text).toContain('+- user ------------+');
    expect(text).toContain('----><X>-');
    expect(text).toContain('>(@)');
    expect(text.split('\n')).toHaveLength(draw(DECISION).split('\n').length);
  });

  it('prints the title above the drawing when one is given', () => {
    expect(draw(DECISION, { title: 'Purchase Request Approval' }).split('\n').slice(0, 2)).toEqual(['Purchase Request Approval', '']);
  });

  it('leaves no trailing spaces and no blank lines at the end', () => {
    const lines = draw(DECISION).split('\n');
    for (const line of lines) expect(line).toBe(line.trimEnd());
    expect(lines[lines.length - 1]).not.toBe('');
  });

  it('frames pools and lanes and names them once', () => {
    const text = draw(`bpmn-beta
pool p "Order Desk" {
  lane a "Sales" {
    start s "Order placed"
    task:user t1 "Check order"
  }
  lane b "Warehouse" {
    task t2 "Pick and pack"
    end e "Shipped"
  }
  s --> t1
  t1 --> t2
  t2 --> e
}`);
    const lines = text.split('\n');
    expect(lines[0]).toMatch(/^┌─+┬─+┬─+┐$/);
    expect(lines[lines.length - 1]).toMatch(/^└─+┴─+┴─+┘$/);
    // The lane separator joins the pool frame on the right and the header column on the left.
    expect(lines.some(line => /├─+┼─[─│]*┤$/.test(line))).toBe(true);
    for (const name of ['Order Desk', 'Sales', 'Warehouse']) expect(text.split(name)).toHaveLength(2);
    // The handoff crosses the lane boundary and enters the next task from the left.
    expect(text).toMatch(/└▶│ +Pick and pack/);
  });

  it('draws a message flow as a dotted line between pools', () => {
    const text = draw(`bpmn-beta
pool a "Buyer" {
  task:send t1 "Send order"
}
pool b "Seller" {
  task:receive t2 "Receive order"
}
t1 ~~> t2`);
    expect(text).toContain('┊');
    expect(text).toContain('▼');
    expect(text.indexOf('Send order')).toBeLessThan(text.indexOf('Receive order'));
  });

  it('draws a rework loop, a self loop, a subprocess marker and an annotation', () => {
    const text = draw(`bpmn-beta
start s "Start"
subprocess p "Prepare"
xor g "Ready?"
end e "Done"
note n "Checklist v2"
s --> p
p --> g
g --> e: "yes"
g --> p: "no"
p --> p
p --- n`);
    expect(text).toContain('[+]');
    expect(text).toContain('Checklist v2');
    expect(text).toContain('▲');
    expect(text).toMatch(/no[│|]/);
    expect(text).toContain('·');
  });

  it('keeps columns aligned when labels use wide characters', () => {
    const text = draw(`bpmn-beta
start s "開始"
task:user t "注文を確認する"
end e "完了"
s --> t
t --> e`);
    const widths = text.split('\n').filter(line => /[│╭╰]/.test(line)).map(line => {
      const right = Math.max(line.lastIndexOf('│'), line.lastIndexOf('╮'), line.lastIndexOf('╯'));
      return textWidth(line.slice(0, right + 1));
    });
    expect(new Set(widths).size).toBe(1);
    expect(text).toContain('注文を確認する');
  });
});

describe('cell widths', () => {
  it('counts East Asian wide characters and emoji as two cells', () => {
    expect(cellWidth('a')).toBe(1);
    expect(cellWidth('é')).toBe(1);
    expect(cellWidth('注')).toBe(2);
    expect(cellWidth('한')).toBe(2);
    expect(cellWidth('🚀')).toBe(2);
    expect(textWidth('注文 ok')).toBe(7);
  });
});
