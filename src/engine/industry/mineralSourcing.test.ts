import { describe, expect, it } from 'vitest';
import { allocateOreToNeeds, type OreStack } from './oreDecision';
import type { BuyableOre } from './oreBuyPlan';
import { isIce } from './reprocessingPlan';
import {
  chooseOwnOre,
  oreHaveChanges,
  sideToBuyDirect,
  oreSoldGain,
  sourceMinerals,
  supplyRows,
  splitHaveForOre,
  summarizeSourcing,
} from './mineralSourcing';

const TRIT = 34;
const PYER = 35;
const MORPH = 11399;

const veld: OreStack = {
  typeId: 1,
  units: 250,
  portionSize: 100,
  materials: [{ typeId: TRIT, quantity: 400 }],
  efficiency: 0.5,
  rawUnitPrice: 5,
};
const scordite: BuyableOre = {
  typeId: 2,
  portionSize: 100,
  materials: [
    { typeId: TRIT, quantity: 200 },
    { typeId: PYER, quantity: 100 },
  ],
  efficiency: 0.5,
  unitPrice: 3,
  unitVolume: 0.1,
};
const needs = { [TRIT]: 1000, [PYER]: 100, [MORPH]: 4 };
const source = (owned: OreStack[]) =>
  sourceMinerals({ needs, owned, ores: [scordite], ordering: 'cost' });

describe('sourceMinerals', () => {
  it('uses whole batches of owned ore first and buys only the rest', () => {
    const s = source([veld]);
    expect(s.owned).toEqual([
      { typeId: 1, unitsUsed: 200, outputs: { [TRIT]: 400 }, credited: { [TRIT]: 400 } },
    ]);
    expect(s.remaining).toEqual({ [TRIT]: 600, [PYER]: 100, [MORPH]: 4 });
    expect(s.route.purchases.map((p) => p.units)).toEqual([600]);
    expect(s.route.uncovered).toEqual([MORPH]);
  });

  it('does not use up ore that a later ore makes redundant', () => {
    const trit: OreStack = { ...veld, units: 1000, rawUnitPrice: 1 };
    const both: OreStack = {
      ...veld,
      typeId: 2,
      units: 200,
      rawUnitPrice: 50,
      materials: [
        { typeId: TRIT, quantity: 200 },
        { typeId: PYER, quantity: 100 },
      ],
    };
    const s = source([trit, both]);
    expect(s.owned.map((o) => [o.typeId, o.unitsUsed])).toEqual([
      [1, 400],
      [2, 200],
    ]);
  });

  it('splits each mineral into own ore, bought ore, bought as mineral and spare', () => {
    const [trit, pyer, morph] = source([veld]).coverage;
    expect(trit).toEqual({
      typeId: TRIT,
      need: 1000,
      own: 400,
      bought: 600,
      asMineral: 0,
      spare: 0,
      ownSpare: 0,
    });
    expect(pyer).toEqual({
      typeId: PYER,
      need: 100,
      own: 0,
      bought: 100,
      asMineral: 0,
      spare: 200,
      ownSpare: 0,
    });
    expect(morph).toEqual({
      typeId: MORPH,
      need: 4,
      own: 0,
      bought: 0,
      asMineral: 4,
      spare: 0,
      ownSpare: 0,
    });
  });

  it('buys nothing when owned ore covers everything', () => {
    const s = sourceMinerals({
      needs: { [TRIT]: 300 },
      owned: [veld],
      ores: [scordite],
      ordering: 'cost',
    });
    expect(s.remaining).toEqual({});
    expect(s.route.purchases).toEqual([]);
    expect(s.coverage[0]).toMatchObject({ own: 300, spare: 100, ownSpare: 100 });
  });
});

describe('summarizeSourcing', () => {
  const base = {
    mineralCost: { [TRIT]: 6, [PYER]: 10, [MORPH]: 1000 },
    mineralSellNow: { [TRIT]: 5, [PYER]: 8 },
    mineralVolume: { [TRIT]: 0.01, [PYER]: 0.01, [MORPH]: 0.01 },
    oreCost: (p: { units: number }) => p.units * 3,
    reprocessingTaxRate: 0,
  };

  it('prices both ways of buying only what owned ore leaves short', () => {
    const r = summarizeSourcing({ ...base, sourcing: source([veld]) });
    expect(r.minerals.spend).toBe(3600 + 1000 + 4000);
    expect(r.minerals.volume).toBeCloseTo(7.04);
    expect(r.ore.spend).toBe(1800 + 4000);
    expect(r.ore.volume).toBeCloseTo(60.04);
    expect(r.spareValue).toBe(1600);
    expect(r.saving).toBe(8600 - (5800 - 1600));
  });

  it('lists what each way buys, uncovered minerals included', () => {
    const r = summarizeSourcing({ ...base, sourcing: source([veld]) });
    expect(r.ore.lines.map((l) => [l.typeId, l.units, l.cost])).toEqual([
      [2, 600, 1800],
      [MORPH, 4, 4000],
    ]);
    expect(r.minerals.lines.map((l) => [l.typeId, l.units])).toEqual([
      [TRIT, 600],
      [PYER, 100],
      [MORPH, 4],
    ]);
  });

  it('covers from bought minerals instead of bought ore', () => {
    const [trit, pyer] = summarizeSourcing({ ...base, sourcing: source([veld]) }).minerals.coverage;
    expect(trit).toMatchObject({ own: 400, bought: 0, asMineral: 600, spare: 0 });
    expect(pyer).toMatchObject({ own: 0, bought: 0, asMineral: 100, spare: 0 });
  });

  it('adds the reprocessing tax on owned and bought ore', () => {
    const r = summarizeSourcing({ ...base, sourcing: source([veld]), reprocessingTaxRate: 0.1 });
    expect(r.minerals.spend).toBe(8600 + 200);
    expect(r.ore.spend).toBe(5800 + 200 + 540);
  });

  it('has no total for a way of buying that includes an unpriced mineral', () => {
    const r = summarizeSourcing({
      ...base,
      mineralCost: { [TRIT]: 6, [PYER]: 10 },
      sourcing: source([]),
    });
    expect(r.minerals.spend).toBeNull();
    expect(r.ore.spend).toBeNull();
    expect(r.saving).toBeNull();
  });
});

describe('a build that needs minerals and ice products', () => {
  const HELIUM = 16274;
  const STRONTIUM = 16275;
  const ice: BuyableOre = {
    typeId: 3,
    portionSize: 1,
    materials: [
      { typeId: HELIUM, quantity: 400 },
      { typeId: STRONTIUM, quantity: 2 },
    ],
    efficiency: 0.5,
    unitPrice: 1000,
    unitVolume: 100,
  };
  const mixed = { [TRIT]: 1000, [HELIUM]: 1000 };
  const plan = (ores: BuyableOre[], wanted: Record<number, number> = mixed) =>
    sourceMinerals({ needs: wanted, owned: [], ores, ordering: 'cost' });
  const prices = (helium: number, trit = 6) => ({
    mineralCost: { [TRIT]: trit, [HELIUM]: helium },
    mineralSellNow: {},
    mineralVolume: {},
    oreCost: (p: { cost: number }) => p.cost,
    reprocessingTaxRate: 0,
    ordering: 'cost' as const,
    isShort: () => false,
    sourcing: plan([scordite, ice]),
  });

  it('puts compressed ice and its leftovers in the basket', () => {
    const { route } = plan([scordite, ice], { [HELIUM]: 900 });
    expect(route.purchases).toMatchObject([{ typeId: 3, units: 5, cost: 5000 }]);
    expect(route.leftovers).toEqual({ [HELIUM]: 100, [STRONTIUM]: 5 });
  });

  it('buys the same ore for the minerals as without ice', () => {
    const ore = (s: ReturnType<typeof plan>) => s.route.purchases.filter((p) => p.typeId === 2);
    expect(ore(plan([scordite, ice]))).toEqual(ore(plan([scordite], { [TRIT]: 1000 })));
  });

  it('keeps both compressed while both save', () => {
    expect(sideToBuyDirect(prices(10))).toBeNull();
  });

  it('buys only the ice products direct when only the ice costs more', () => {
    expect(sideToBuyDirect(prices(1))).toEqual({
      ice: true,
      reason: 'cheaper',
      typeIds: [HELIUM],
    });
    const { route } = plan([scordite, ice].filter((o) => !isIce(o)));
    expect(route.purchases.map((p) => p.typeId)).toEqual([2]);
    expect(route.uncovered).toEqual([HELIUM]);
  });

  it('ignores the cost when hauling the lightest', () => {
    expect(sideToBuyDirect({ ...prices(1), ordering: 'volume' })).toBeNull();
  });

  it('buys the side direct that the hub lists too little of', () => {
    expect(sideToBuyDirect({ ...prices(10), isShort: (id) => id === 2 })).toEqual({
      ice: false,
      reason: 'short',
      typeIds: [TRIT],
    });
  });

  it('leaves the choice to the whole basket when both sides lose or only one is bought', () => {
    expect(sideToBuyDirect(prices(1, 1))).toBeNull();
    expect(sideToBuyDirect({ ...prices(1), sourcing: plan([ice], { [HELIUM]: 1000 }) })).toBeNull();
  });
});

describe('adding own ore to Have', () => {
  const veldspar = {
    typeId: 1230,
    units: 100,
    portionSize: 100,
    materials: [{ typeId: 34, quantity: 600 }],
    efficiency: 0.5,
    rawUnitPrice: 1,
  };

  function run(left: number, have: number, assets: number) {
    const haveFor = () => have;
    const { oreNeeds, inAssets } = splitHaveForOre(
      { 34: 1100 },
      { 34: left },
      haveFor,
      () => assets
    );
    const sourcing = sourceMinerals({
      needs: oreNeeds,
      stillToBuy: { 34: left },
      owned: [veldspar],
      ores: [],
      ordering: 'cost',
    });
    return {
      buy: sourcing.remaining[34] ?? 0,
      have: oreHaveChanges(sourcing.coverage, inAssets, haveFor)[0]?.to,
    };
  }

  it('writes what the ore gives', () => {
    expect(run(1000, 0, 0)).toEqual({ buy: 700, have: 300 });
  });

  it('counts the same ore once when reopened', () => {
    expect(run(700, 300, 0)).toEqual({ buy: 700, have: undefined });
  });

  it('adds the ore on top of minerals already in assets', () => {
    expect(run(500, 500, 500)).toEqual({ buy: 200, have: 800 });
  });

  it('treats a typed amount that is not in assets as the same minerals as the ore', () => {
    expect(run(500, 500, 0)).toEqual({ buy: 500, have: undefined });
  });
});

describe('supplyRows', () => {
  const covered = { typeId: 34, need: 700, own: 300, bought: 300, asMineral: 100 };
  const coverage = [{ ...covered, spare: 5, ownSpare: 0 }];

  it('splits each requirement into Have, own ore and what is left to buy', () => {
    expect(supplyRows({ 34: 1000, 35: 50 }, coverage)).toEqual([
      { typeId: 34, need: 1000, have: 300, fromOre: 300, toBuy: 400, spare: 5 },
      { typeId: 35, need: 50, have: 50, fromOre: 0, toBuy: 0, spare: 0 },
    ]);
  });

  it('never shows less need than what is supplied and bought', () => {
    expect(supplyRows({}, coverage)[0]).toMatchObject({ need: 700, have: 0 });
  });
});

describe('oreSoldGain', () => {
  const input = {
    use: { typeId: 1, unitsUsed: 100, outputs: { 34: 500 }, credited: { 34: 400 } },
    rawSellNow: 50,
    salesTaxPct: 10,
    mineralCost: { 34: 10 },
    mineralSellNow: { 34: 8 },
    reprocessingTaxRate: 0.05,
  };

  it('is what selling after tax beats buying the credited materials by', () => {
    const spare = 100 * 8 * 0.9;
    expect(oreSoldGain({ ...input, rawSellNow: 60 })).toBeCloseTo(5400 - (4000 + spare - 200));
  });

  it('counts the spare output reprocessing would leave', () => {
    expect(
      oreSoldGain({
        ...input,
        rawSellNow: 60,
        use: { ...input.use, outputs: { 34: 500, 35: 1000 } },
        mineralSellNow: { 34: 8, 35: 5 },
      })
    ).toBe(0);
  });

  it('is zero when reprocessing is worth more', () => {
    expect(oreSoldGain({ ...input, rawSellNow: 10 })).toBe(0);
  });

  it('is zero when the ore or a credited material has no price', () => {
    expect(oreSoldGain({ ...input, rawSellNow: undefined })).toBe(0);
    expect(oreSoldGain({ ...input, mineralCost: {} })).toBe(0);
  });
});

describe('splitHaveForOre', () => {
  it('keeps a material Have covers in full in the ore needs for the part not in assets', () => {
    expect(
      splitHaveForOre(
        { 34: 1000 },
        {},
        () => 1000,
        () => 300
      )
    ).toEqual({ oreNeeds: { 34: 700 }, stillToBuy: { 34: 0 }, inAssets: { 34: 300 } });
  });
});

describe('splitHaveForOre for supply the pilot holds outright', () => {
  it('takes it off the ore needs even with none in assets', () => {
    expect(
      splitHaveForOre(
        { 34: 1000 },
        { 34: 200 },
        () => 800,
        () => 0,
        () => true
      ).oreNeeds
    ).toEqual({ 34: 200 });
  });
});

describe('chooseOwnOre', () => {
  const rich: OreStack = { ...veld, typeId: 7, units: 1000, rawUnitPrice: 100 };
  const cheap: OreStack = { ...veld, typeId: 8, units: 1000, rawUnitPrice: 1 };
  const choose = (owned: OreStack[], overrides: ReadonlyMap<number, boolean> = new Map()) =>
    chooseOwnOre({
      needs: { [TRIT]: 1000 },
      owned,
      overrides,
      salesTaxPct: 0,
      mineralPrices: { [TRIT]: 5, 7: 100, 8: 1 },
      directPrices: { [TRIT]: 6 },
    });

  it('leaves out ore worth more sold than the materials it would give', () => {
    const { used, betterSold } = choose([rich]);
    expect(used).toEqual([]);
    expect(betterSold).toMatchObject([{ typeId: 7, use: { unitsUsed: 500 }, gain: 44000 }]);
  });

  it('keeps the worthwhile stack when another is better sold', () => {
    const { used, betterSold } = choose([rich, { ...cheap, units: 200 }]);
    expect(used.map((s) => s.typeId)).toEqual([8]);
    expect(betterSold.map((b) => b.typeId)).toEqual([7]);
  });

  it('follows the pilot when they tick or untick a stack', () => {
    expect(choose([rich], new Map([[7, true]])).used.map((s) => s.typeId)).toEqual([7]);
    expect(choose([cheap], new Map([[8, false]])).used).toEqual([]);
  });

  it('ranks ore by what its materials cost to buy, not by unit count', () => {
    const bulk: OreStack = {
      ...veld,
      typeId: 1,
      materials: [
        { typeId: TRIT, quantity: 400 },
        { typeId: PYER, quantity: 2 },
      ],
    };
    const scarce: OreStack = {
      ...veld,
      typeId: 2,
      materials: [
        { typeId: TRIT, quantity: 2 },
        { typeId: PYER, quantity: 200 },
      ],
    };
    const used = (prices?: Record<number, number>) =>
      allocateOreToNeeds({ [TRIT]: 1, [PYER]: 1 }, [bulk, scarce], prices)
        .ores.filter((o) => o.unitsUsed > 0)
        .map((o) => o.typeId);
    expect(used()).toEqual([1]);
    expect(used({ [TRIT]: 1, [PYER]: 1000 })).toEqual([2]);
  });
});
