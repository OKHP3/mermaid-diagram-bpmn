import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { fold, foldLevels } from '../bpmn-fold';
import { parse } from '../bpmn-parser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const EXAMPLES_DIR = join(__dirname, '../../../examples');

function loadExample(filename: string): string {
  return readFileSync(join(EXAMPLES_DIR, filename), 'utf-8');
}

/**
 * Corpus snapshots cover semantic diagram state used by rendering. Source
 * coordinates are editor diagnostics and have their own focused parser tests.
 */
function omitSourceLines<T extends { sourceLine?: number }>(records: T[]) {
  return records.map(({ sourceLine: _sourceLine, ...record }) => record);
}

// ---------------------------------------------------------------------------
// Snapshot tests — auto-discover every .mmd in examples/.
// To add a new corpus fixture: drop a .mmd into examples/ and run:
//   pnpm --filter @workspace/mermaid-diagram-bpmn run test -- -u
// The snapshot is created on first run and checked on subsequent runs.
// ---------------------------------------------------------------------------

const mmdFiles = readdirSync(EXAMPLES_DIR)
  .filter(f => f.endsWith('.mmd'))
  .sort();

for (const file of mmdFiles) {
  describe(`snapshot: ${file}`, () => {
    it('parses to a stable DB state', () => {
      const db = parse(loadExample(file));
      for (const lane of db.getLanes()) {
        expect(loadExample(file).split('\n')[lane.sourceLine! - 1].trim()).toMatch(new RegExp(`^lane\\s+${lane.id}\\s`));
      }
      expect({
        nodes: omitSourceLines(db.getNodes()),
        flows: omitSourceLines(db.getFlows()),
        pools: omitSourceLines(db.getPools()),
        lanes: omitSourceLines(db.getLanes()),
        accTitle: db.getAccTitle(),
        accDescription: db.getAccDescription(),
      }).toMatchSnapshot();
    });
  });
}

// ---------------------------------------------------------------------------
// Invariant tests — named structural assertions per example.
// These capture the human-readable intent behind each fixture.
// ---------------------------------------------------------------------------

describe('corpus: 01-linear-process.mmd', () => {
  it('parses without error', () => {
    const db = parse(loadExample('01-linear-process.mmd'));
    expect(db.getNodes().length).toBeGreaterThan(0);
    expect(db.getFlows().length).toBeGreaterThan(0);
  });

  it('has an accTitle', () => {
    const db = parse(loadExample('01-linear-process.mmd'));
    expect(db.getAccTitle()).toBeDefined();
  });

  it('has exactly one start event and one end event', () => {
    const db = parse(loadExample('01-linear-process.mmd'));
    const starts = db.getNodes().filter(n => n.kind === 'event' && n.position === 'start');
    const ends = db.getNodes().filter(n => n.kind === 'event' && n.position === 'end');
    expect(starts).toHaveLength(1);
    expect(ends).toHaveLength(1);
  });
});

describe('corpus: 02-gateway-decision.mmd', () => {
  it('parses without error', () => {
    const db = parse(loadExample('02-gateway-decision.mmd'));
    expect(db.getNodes().length).toBeGreaterThan(0);
  });

  it('has at least one xor gateway', () => {
    const db = parse(loadExample('02-gateway-decision.mmd'));
    const xors = db.getNodes().filter(n => n.kind === 'gateway' && n.subtype === 'xor');
    expect(xors.length).toBeGreaterThan(0);
  });

  it('has at least one conditional flow', () => {
    const db = parse(loadExample('02-gateway-decision.mmd'));
    const cond = db.getFlows().filter(f => f.kind === 'conditional');
    expect(cond.length).toBeGreaterThan(0);
  });

  it('has at least one default flow', () => {
    const db = parse(loadExample('02-gateway-decision.mmd'));
    const def = db.getFlows().filter(f => f.kind === 'default');
    expect(def.length).toBeGreaterThan(0);
  });
});

describe('corpus: 03-pool-lane-collaboration.mmd', () => {
  it('parses without error', () => {
    const db = parse(loadExample('03-pool-lane-collaboration.mmd'));
    expect(db.getNodes().length).toBeGreaterThan(0);
  });

  it('has exactly 2 pools', () => {
    const db = parse(loadExample('03-pool-lane-collaboration.mmd'));
    expect(db.getPools()).toHaveLength(2);
  });

  it('has at least 2 lanes (in the buyer pool)', () => {
    const db = parse(loadExample('03-pool-lane-collaboration.mmd'));
    expect(db.getLanes().length).toBeGreaterThanOrEqual(2);
  });

  it('has exactly 1 message flow', () => {
    const db = parse(loadExample('03-pool-lane-collaboration.mmd'));
    const msgFlows = db.getFlows().filter(f => f.kind === 'message');
    expect(msgFlows).toHaveLength(1);
  });

  it('assigns poolId and laneId to nodes inside lanes', () => {
    const db = parse(loadExample('03-pool-lane-collaboration.mmd'));
    const laneNodes = db.getNodes().filter(n => n.laneId != null);
    expect(laneNodes.length).toBeGreaterThan(0);
    laneNodes.forEach(n => {
      expect(n.poolId).toBeDefined();
    });
  });
});

describe('corpus: 04-multi-event.mmd', () => {
  it('parses without error', () => {
    const db = parse(loadExample('04-multi-event.mmd'));
    expect(db.getNodes().length).toBeGreaterThan(0);
  });

  it('has multiple end events', () => {
    const db = parse(loadExample('04-multi-event.mmd'));
    const ends = db.getNodes().filter(n => n.kind === 'event' && n.position === 'end');
    expect(ends.length).toBeGreaterThan(1);
  });

  it('has multiple gateways', () => {
    const db = parse(loadExample('04-multi-event.mmd'));
    const gateways = db.getNodes().filter(n => n.kind === 'gateway');
    expect(gateways.length).toBeGreaterThan(1);
  });
});

describe('corpus: 05-parallel-split.mmd', () => {
  it('parses without error', () => {
    const db = parse(loadExample('05-parallel-split.mmd'));
    expect(db.getNodes().length).toBeGreaterThan(0);
  });

  it('has exactly 2 AND gateways (split and join)', () => {
    const db = parse(loadExample('05-parallel-split.mmd'));
    const ands = db.getNodes().filter(n => n.kind === 'gateway' && n.subtype === 'and');
    expect(ands).toHaveLength(2);
  });

  it('has no pools or lanes', () => {
    const db = parse(loadExample('05-parallel-split.mmd'));
    expect(db.getPools()).toHaveLength(0);
    expect(db.getLanes()).toHaveLength(0);
  });
});

describe('corpus: 15-order-to-cash.mmd', () => {
  const db = parse(loadExample('15-order-to-cash.mmd'));
  const page = (focus?: string) => fold(db, { focus }).getNodes().map(node => node.id);

  it('folds every sub-process, so that a reader starts with the stages', () => {
    expect([...db.getViews().keys()].sort()).toEqual(db.getNodes().filter(node => node.expanded).map(node => node.id).sort());
    expect(page()).toEqual(['o1', 'take', 'credit', 'o2', 'ship', 'bill', 'collect', 'o3', 'o4']);
  });

  it('has four levels of sub-process, each on pages of its own', () => {
    expect(foldLevels(db)).toBe(4);
    expect(page('credit')).toContain('review');
    expect(page('review')).toEqual(['r1', 'r2', 'overdue', 'r3', 'r4']);
    expect(page('overdue')).toContain('total');
    expect(page('total')).toEqual(['x1', 'x2', 'x3', 'x4']);
  });
});

describe('corpus: 16-chocolate-chip-cookies.mmd', () => {
  const db = parse(loadExample('16-chocolate-chip-cookies.mmd'));

  it('starts with the four phases, all folded', () => {
    expect([...db.getViews().keys()].sort()).toEqual(db.getNodes().filter(node => node.expanded).map(node => node.id).sort());
    expect(fold(db).getNodes().map(node => node.id)).toEqual(['o1', 'buy', 'make', 'share', 'enjoy', 'o4', 'o2', 'o3', 'o5']);
  });

  it.each(['buy', 'make', 'share', 'enjoy'])('opens three times inside %s', phase => {
    expect(foldLevels(db)).toBe(3);
    expect(foldLevels(db, phase)).toBe(2);
  });

  it('keeps the chosen fat clear from shopping through mixing', () => {
    const label = (id: string) => db.getNodes().find(node => node.id === id)?.label;
    const next = (source: string, choice: string) =>
      db.getFlows().find(flow => flow.source === source && flow.label === choice)?.target;

    expect(next('b6', 'margarine')).toBe('b4');
    expect(label('b4')).toContain('butter or margarine');
    expect(label('wet')).toBe('Mix the wet ingredients');
    expect(label('w10')).toBe('Butter, margarine or oil?');
    expect(next('w10', 'butter or margarine')).toBe('w2');
    expect(label('w2')).toContain('1 cup of softened butter or margarine');
    expect(next('w10', 'oil')).toBe('w11');
    expect(label('w11')).toContain('3/4 to 7/8 cup of oil');
  });
});

describe('corpus: non-purchase real-world examples', () => {
  it.each([
    ['06-cross-pool-collaboration.mmd', 'Cross-Pool Vendor Collaboration', 2],
    ['07-employee-onboarding.mmd', 'Employee Onboarding', 2],
    ['09-quote-to-order.mmd', 'Quote to Order', 3],
    ['10-support-ticket-triage.mmd', 'Support Ticket Triage', 2],
  ])('%s has an accessibility title and multiple lanes', (file, title, laneCount) => {
    const db = parse(loadExample(file));
    expect(db.getAccTitle()).toBe(title);
    expect(db.getLanes().length).toBeGreaterThanOrEqual(laneCount);
    expect(db.getNodes().length).toBeGreaterThan(5);
    expect(db.getFlows().length).toBeGreaterThan(5);
  });

  it('covers distinct exception and collaboration patterns', () => {
    const onboarding = parse(loadExample('07-employee-onboarding.mmd'));
    const quoteToOrder = parse(loadExample('09-quote-to-order.mmd'));
    const support = parse(loadExample('10-support-ticket-triage.mmd'));

    expect(onboarding.getFlows().some(flow => flow.label === 'fail')).toBe(true);
    expect(quoteToOrder.getFlows().some(flow => flow.label?.includes('above threshold'))).toBe(true);
    expect(support.getNodes().filter(node => node.subtype === 'and')).toHaveLength(2);
  });
});
