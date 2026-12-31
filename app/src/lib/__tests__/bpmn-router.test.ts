import { describe, expect, it } from 'vitest';
import { Router } from '../bpmn-router';
import type { RouteRequest } from '../bpmn-router';

describe('Router', () => {
  it('is not paid to follow the answer to a question with the same end', () => {
    // Every line runs through cells, as in a pool full of steps, and the second target is hard to enter.
    const router = new Router(12, 12, new Set(), () => true, () => true, () => false, () => 1);
    const ask = (toKey: string, x: number, price: number): RouteRequest => ({
      from: { x: 2, y: 2, sides: { E: 0, W: 0, N: 0, S: 0 } }, to: { x, y: 9, sides: { N: price } },
      minY: 0, maxY: 11, fromKey: 'step>', toKey, pair: 'pool\0step',
    });
    let work = 0;
    // A line that lowers the price is walked in circles for ever.
    Object.defineProperty(router, 'work', {
      get: () => work,
      set: (steps: number) => { if ((work = steps) > 20_000) throw new Error('The search does not end'); },
    });
    router.route(ask('>pool:0', 9, 0));
    expect(router.route(ask('>pool:1', 2, 200))).toBeDefined();
  });
});
