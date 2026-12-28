import { describe, expect, it } from 'vitest';
import type { AppraisalItem } from './appraisal';
import { EMPTY_RIG_FIT, FACILITY_PRESETS } from '@/engine/industry/types';
import { planBlueprints, stackBuild, type BlueprintBuild } from './appraisalBlueprints';
import { ZERO_STANDINGS } from './standings';

const fees = { accountingLevel: 0, brokerRelationsLevel: 0, standing: ZERO_STANDINGS };

const blueprint = (contractEach: number): AppraisalItem => ({
  typeId: 100,
  name: 'Widget Blueprint',
  quantity: 1,
  buy: null,
  sell: null,
  contractOnly: true,
  contractEach,
});

const pyerite: AppraisalItem = { typeId: 35, name: 'Pyerite', quantity: 500, buy: 8, sell: 10 };

const build: BlueprintBuild = {
  product: {
    typeId: 200,
    name: 'Widget',
    quantity: 1,
    buy: 900_000,
    sell: 1_000_000,
    recentSale: null,
  },
  jobFee: 0,
  materials: [
    { typeId: 35, name: 'Pyerite', quantity: 200, sell: 10 },
    { typeId: 36, name: 'Mexallon', quantity: 30, sell: 100 },
  ],
};

const lookup = (typeId: number) => (typeId === 100 ? build : null);

const run = (items: AppraisalItem[], clearOut = false) =>
  planBlueprints(items, lookup, fees, 100, clearOut);

describe('planBlueprints', () => {
  it('builds when the product pays more than the copy, holding back pasted materials', () => {
    const plan = run([blueprint(1_000), pyerite]);
    expect(plan.build.map((line) => line.item.typeId)).toEqual([100]);
    expect(plan.keep).toMatchObject([{ typeId: 35, quantity: 200 }]);
    expect(plan.rest).toMatchObject([{ typeId: 35, quantity: 300 }]);
    expect(plan.toBuy).toEqual([{ typeId: 36, name: 'Mexallon', quantity: 30, cost: 3_000 }]);
    expect(plan.contract).toEqual([]);
  });

  it('contracts the copy when that pays more, and keeps nothing', () => {
    const plan = run([blueprint(2_000_000), pyerite]);
    expect(plan.build).toEqual([]);
    expect(plan.contract[0]).toMatchObject({ net: 2_000_000 });
    expect(plan.contract[0]?.gain).toBeLessThan(0);
    expect(plan.keep).toEqual([]);
    expect(plan.rest).toMatchObject([{ typeId: 35, quantity: 500 }]);
  });

  it('contracts everything when clearing out', () => {
    const plan = run([blueprint(1_000), pyerite], true);
    expect(plan.build).toEqual([]);
    expect(plan.contract).toHaveLength(1);
    expect(plan.keep).toEqual([]);
  });

  it('contracts a contract-only item with no build to compare', () => {
    const plan = planBlueprints([blueprint(5_000)], () => null, fees, 100, false);
    expect(plan.contract).toMatchObject([{ net: 5_000, gain: null }]);
  });

  it('does not build on an unpriced material', () => {
    const unpriced = { ...build, materials: [{ typeId: 36, name: 'M', quantity: 1, sell: null }] };
    const plan = planBlueprints([blueprint(1)], () => unpriced, fees, 100, false);
    expect(plan.build).toEqual([]);
    expect(plan.contract).toHaveLength(1);
  });
});

describe('planBlueprints edges', () => {
  it('costs materials at the hub price whatever the price percent', () => {
    const plan = planBlueprints([blueprint(1)], lookup, fees, 90, false);
    expect(plan.toBuy.map((material) => material.cost)).toEqual([2_000, 3_000]);
  });

  it('builds a blueprint nobody has listed on contract', () => {
    const plan = run([{ ...blueprint(0), contractEach: undefined }]);
    expect(plan.build).toMatchObject([{ gain: null }]);
  });

  it('adds up one material shared by two builds', () => {
    const plan = run([blueprint(1), blueprint(1), pyerite]);
    expect(plan.keep).toMatchObject([{ quantity: 400 }]);
    expect(plan.toBuy).toMatchObject([{ name: 'Mexallon', quantity: 60 }]);
  });

  it('refines what is left of a split stack by whole portions', () => {
    const ore: AppraisalItem = {
      ...pyerite,
      quantity: 250,
      refine: {
        valueAtFullPrice: 1_000,
        pricedAll: true,
        unitsLeftOver: 50,
        detail: {
          portionSize: 100,
          materials: [{ typeId: 34, quantity: 500 }],
          efficiency: 1,
          materialPrices: { 34: 1 },
        },
      },
    };
    const plan = run([blueprint(1), ore]);
    expect(plan.rest[0]?.refine).toMatchObject({ valueAtFullPrice: 0, unitsLeftOver: 50 });
  });
});

describe('planBlueprints what a build really brings in', () => {
  const netOf = (entry: BlueprintBuild, items = [blueprint(1)]) =>
    planBlueprints(items, () => entry, fees, 100, false).build[0]?.net;
  const free = netOf(build)!;

  it('takes the job fee for the whole stack off once', () => {
    expect(netOf({ ...build, jobFee: 5_000 })).toBeCloseTo(free - 5_000, 6);
    expect(netOf({ ...build, jobFee: 5_000 }, [{ ...blueprint(1), quantity: 3 }])).toBeCloseTo(
      free - 5_000,
      6
    );
  });

  it('does not build when the job fee is unknown', () => {
    expect(netOf({ ...build, jobFee: null })).toBeUndefined();
  });

  it('prices the product no higher than it last sold for', () => {
    const sold = { ...build, product: { ...build.product, recentSale: 500_000 } };
    const cheaper = { ...build, product: { ...build.product, sell: 500_000 } };
    expect(netOf(sold)).toBe(netOf(cheaper));
    expect(netOf({ ...build, product: { ...build.product, recentSale: 2_000_000 } })).toBe(free);
  });

  it('asks for the whole stack, and names what it sells and what its materials cost', () => {
    const asked: [number, number][] = [];
    const plan = planBlueprints(
      [{ ...blueprint(1), quantity: 2 }],
      (typeId, copies) => {
        asked.push([typeId, copies]);
        return { ...build, product: { ...build.product, quantity: 2 } };
      },
      fees,
      100,
      false
    );
    expect(asked).toEqual([[100, 2]]);
    expect(plan.build[0]?.sells).toEqual({ typeId: 200, quantity: 2 });
    expect(plan.materialsCost).toBe(200 * 10 + 30 * 100);
  });
});

describe('planBlueprints with copies the pilot holds', () => {
  const holding = (runs: number): BlueprintBuild => ({
    ...build,
    copy: { copies: 1, runs, me: 10 },
  });
  const contracted = (item: AppraisalItem, entry: BlueprintBuild) =>
    planBlueprints([item], () => entry, fees, 100, true).contract[0]?.net;

  it('values a copy on contract by its runs', () => {
    expect(contracted({ ...blueprint(1_000), contractPerRun: 400 }, holding(5))).toBe(2_000);
  });

  it('never values it under the cheapest copy listed', () => {
    expect(contracted({ ...blueprint(1_000), contractPerRun: 100 }, holding(5))).toBe(1_000);
  });

  it('values copies it knows nothing about at the cheapest listed', () => {
    const item = { ...blueprint(1_000), quantity: 3, contractPerRun: 400 };
    expect(contracted(item, holding(5))).toBe(5 * 400 + 2 * 1_000);
  });

  it('says which copy a line assumed', () => {
    const plan = planBlueprints([blueprint(1)], () => holding(5), fees, 100, false);
    expect(plan.build[0]?.copy).toEqual({ copies: 1, runs: 5, me: 10 });
  });
});

describe('stackBuild', () => {
  const recipe = {
    name: 'Widget Blueprint',
    time: 600,
    activity: 'manufacturing' as const,
    products: [{ typeID: 200, quantity: 2 }],
    materials: [{ typeID: 35, quantity: 100 }],
  };
  const ctx = {
    facility: FACILITY_PRESETS.npcStation,
    rigFit: EMPTY_RIG_FIT,
    security: 'highsec' as const,
  };

  it('assumes ME 0 and one run for a copy the pilot does not hold', () => {
    expect(stackBuild(recipe, [], 2, ctx)).toEqual({
      runs: 2,
      materials: [{ typeID: 35, quantity: 200 }],
      copy: undefined,
    });
  });

  it('uses the runs and ME of the copies held, one job each', () => {
    expect(stackBuild(recipe, [{ runs: 10, me: 10 }], 2, ctx)).toEqual({
      runs: 11,
      materials: [{ typeID: 35, quantity: 900 + 100 }],
      copy: { copies: 1, runs: 10, me: 10 },
    });
  });

  it('takes the worst copies first when more are held than pasted', () => {
    const held = [
      { runs: 10, me: 10 },
      { runs: 3, me: 2 },
    ];
    expect(stackBuild(recipe, held, 1, ctx).copy).toEqual({ copies: 1, runs: 3, me: 2 });
  });

  it('names no single ME when the copies used differ', () => {
    const held = [
      { runs: 10, me: 10 },
      { runs: 10, me: 2 },
    ];
    expect(stackBuild(recipe, held, 2, ctx).copy).toEqual({ copies: 2, runs: 20, me: null });
  });

  it('handles a pasted quantity far past the copies held without one job each', () => {
    expect(stackBuild(recipe, [], 5_000_000_000, ctx)).toEqual({
      runs: 5_000_000_000,
      materials: [{ typeID: 35, quantity: 500_000_000_000 }],
      copy: undefined,
    });
  });
});
