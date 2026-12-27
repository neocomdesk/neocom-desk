import { describe, expect, it } from 'vitest';
import type { AppraisalItem } from './appraisal';
import { planBlueprints, type BlueprintBuild } from './appraisalBlueprints';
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
  product: { typeId: 200, name: 'Widget', quantity: 1, buy: 900_000, sell: 1_000_000 },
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
