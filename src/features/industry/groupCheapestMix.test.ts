import { describe, expect, it } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import type { BuildResult } from '@/engine/industry/types';
import { cheapestMix } from './groupCheapestMix';
import type { GroupPlanFigures } from './groupPlanFigures';
import type { ComparedBuildRow } from './useComparedBuildResults';

const plan = (id: string) => ({ id, name: id, hubId: 'jita' }) as BuildPlanRecord;

function row(planId: string, totalCost: number, buyCost: number | null): ComparedBuildRow {
  const groupResult = {
    materials: [],
    seconds: 1,
    jobFee: { eiv: 0, grossCost: 0, sccSurcharge: 0, facilityTax: 0, total: totalCost },
    materialCost: 0,
    totalCost,
    buyCost,
    unpricedMaterials: [],
    unpriceable: false,
  } as unknown as BuildResult;
  return {
    planId,
    planName: planId,
    productName: planId,
    runs: 1,
    product: { typeID: planId === 'a' ? 1 : 2, quantity: 1 },
    loading: false,
    result: groupResult,
    groupResult,
    error: null,
  };
}

function figure(row: ComparedBuildRow, over: Partial<GroupPlanFigures> = {}): GroupPlanFigures {
  return {
    planId: row.planId,
    name: row.planId,
    runs: 1,
    bought: false,
    settled: true,
    buildCost: row.groupResult!.totalCost,
    buildIsFloor: false,
    buyCost: row.groupResult!.buyCost,
    blueprint: null,
    ...over,
  };
}

function mix(
  rows: ComparedBuildRow[],
  boughtPlanIds: string[] = [],
  over: Record<string, Partial<GroupPlanFigures>> = {}
) {
  return cheapestMix(
    { boughtPlanIds },
    rows.map((r) => plan(r.planId)),
    new Map(rows.map((r) => [r.planId, r])),
    rows.map((r) => figure(r, over[r.planId]))
  );
}

describe('cheapestMix', () => {
  it('buys the product that costs less bought, keeping the other built', () => {
    expect(mix([row('a', 500, 100), row('b', 100, 500)])).toEqual({
      changes: new Map([['a', true]]),
      saving: 400,
      bought: 1,
      built: 1,
    });
  });

  it('goes back to building a bought product that is cheaper built', () => {
    expect(mix([row('a', 100, 500)], ['a'])?.changes).toEqual(new Map([['a', false]]));
  });

  it('says nothing when the picks are already cheapest', () => {
    expect(mix([row('a', 500, 100), row('b', 100, 500)], ['a'])).toBeNull();
  });

  it('never buys a product with no price', () => {
    expect(mix([row('a', 500, null)])).toBeNull();
  });

  it('never builds on a cost that is only a floor', () => {
    expect(mix([row('a', 100, 500)], ['a'], { a: { buildIsFloor: true } })).toBeNull();
  });

  it('says nothing while a plan has no result', () => {
    const rows = [row('a', 500, 100)];
    expect(
      cheapestMix({}, [plan('a'), plan('b')], new Map([['a', rows[0]!]]), [figure(rows[0]!)])
    ).toBeNull();
  });
});
