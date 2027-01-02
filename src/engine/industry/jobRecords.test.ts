import { describe, expect, it } from 'vitest';
import {
  groupShares,
  jobProgress,
  materialsUsed,
  availableAfter,
  planNextRuns,
  spreadRuns,
  splitStock,
  shortfall,
  withList,
} from './jobRecords';

const job = (runs: number, startedAt: number, endsAt: number, quantity: number) => ({
  runs,
  startedAt,
  endsAt,
  materials: [{ typeID: 34, quantity, unitPrice: 5 }],
});

describe('jobProgress', () => {
  it('splits a 19-run plan into done, running and left', () => {
    expect(jobProgress(19, [job(7, 0, 10, 700), job(7, 20, 100, 700)], 50)).toEqual({
      done: 7,
      running: 7,
      left: 5,
    });
  });

  it('never reports negative runs left when more ran than planned', () => {
    expect(jobProgress(5, [job(7, 0, 10, 700)], 50)).toEqual({ done: 7, running: 0, left: 0 });
  });
});

describe('materials set aside for a plan', () => {
  const toBuy = (have: number, next: number) => {
    const free = availableAfter(new Map([[34, have]]), materialsUsed([job(7, 0, 10, 700)]));
    return shortfall(new Map([[34, next]]), free);
  };

  it('asks for nothing after starting 7 of 19 with everything set aside, whatever assets say', () => {
    expect(toBuy(1900, 1200)).toEqual(new Map());
  });

  it('asks only for the shortfall of the next runs', () => {
    expect(toBuy(700, 1000)).toEqual(new Map([[34, 1000]]));
    expect(toBuy(1300, 1000)).toEqual(new Map([[34, 400]]));
  });

  it('raises Have to what a copied list bought, once', () => {
    const list = { materials: [{ typeID: 34, quantity: 1900, unitPrice: 5, target: 2000 }] };
    const once = withList({ 34: { overridePrice: 4, ownedQuantity: 100 } }, list);
    expect(once).toEqual({ 34: { overridePrice: 4, ownedQuantity: 2000 } });
    expect(withList(once, list)).toEqual(once);
  });
});

describe('groupShares', () => {
  it('hands group stock out in plan order, never more than there is', () => {
    const shares = groupShares(new Map([[34, 1000]]), [
      { id: 'a', need: new Map([[34, 700]]) },
      { id: 'b', need: new Map([[34, 900]]) },
    ]);
    expect(shares.get('a')).toEqual(new Map([[34, 700]]));
    expect(shares.get('b')).toEqual(new Map([[34, 300]]));
  });
});

describe('planNextRuns', () => {
  const line = (quantity: number) => [{ typeID: 34, quantity, unitPrice: 5 }];

  it('never counts materials already used as part of what a new list buys', () => {
    const { buys } = planNextRuns(new Map(), new Map([[34, 700]]), [
      { id: 'a', lines: line(1200) },
    ]);
    expect(buys.get('a')).toEqual([{ typeID: 34, quantity: 1200, unitPrice: 5, target: 1900 }]);
  });
});

describe('spreadRuns', () => {
  it('fills plans in order until the runs are used up', () => {
    const rows = [
      { id: 'a', left: 4 },
      { id: 'b', left: 10 },
      { id: 'c', left: 2 },
    ];
    expect(spreadRuns(7, rows)).toEqual(
      new Map([
        ['a', 4],
        ['b', 3],
        ['c', 0],
      ])
    );
  });
});

describe('splitStock', () => {
  it('covers what each plan already used before sharing the rest, and skips finished plans', () => {
    const shares = splitStock(new Map([[34, 500]]), [
      { id: 'done', used: new Map(), need: new Map() },
      { id: 'running', used: new Map([[34, 200]]), need: new Map([[34, 300]]) },
      { id: 'waiting', used: new Map(), need: new Map([[34, 900]]) },
    ]);
    expect(shares.get('done')?.get(34) ?? 0).toBe(0);
    expect(shares.get('running')?.get(34)).toBe(300);
    expect(shares.get('waiting')?.get(34)).toBe(200);
  });
});
