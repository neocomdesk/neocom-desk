import { describe, expect, it } from 'vitest';
import { buildVsBuy } from './buildVsBuy';
import { characterModifiers } from './characterModifiers';
import { boughtMember, rollUpBuildGroup, type BuildGroupMember } from './groupRollup';
import type { HaulingRate } from './hauling';
import { makeOrBuy, type MakeOrBuyContext, type MaterialRecipe } from './makeOrBuy';
import {
  FACILITY_PRESETS,
  type IndustryBlueprint,
  type IndustryInputs,
  type MaterialCostLine,
} from './types';

const VOLUMES: Record<number, number> = { 34: 0.01, 35: 2, 50: 10, 999: 2500 };
const rate = (over: Partial<HaulingRate> = {}): HaulingRate => ({
  iskPerM3: 100,
  includeProduct: false,
  volumeFor: (typeID) => VOLUMES[typeID] ?? null,
  ...over,
});

const part: IndustryBlueprint = {
  name: 'Part',
  time: 60,
  materials: [{ typeID: 34, quantity: 10 }],
  products: [{ typeID: 50, quantity: 1 }],
};
const partRecipe: MaterialRecipe = { method: 'manufacturing', blueprint: part, me: 0 };

const inputs: IndustryInputs = {
  blueprint: {
    name: 'Widget',
    time: 3600,
    materials: [
      { typeID: 35, quantity: 30 },
      { typeID: 50, quantity: 4 },
    ],
    products: [{ typeID: 999, quantity: 1 }],
  },
  runs: 2,
  me: 0,
  te: 0,
  facility: FACILITY_PRESETS.npcStation,
  rigFit: ['none', 'none', 'none'],
  security: 'highsec',
  systemCostIndex: 0,
  adjustedPrices: { 34: 1, 35: 1, 50: 1 },
  hubPrices: { 34: 5, 35: 100, 50: 200, 999: 50_000 },
  modifiers: characterModifiers({ skills: {}, implantTypeIds: [] }),
  recipeFor: (typeID) => (typeID === 50 ? partRecipe : null),
};

describe('buildVsBuy with a hauling rate', () => {
  it('leaves the result as it was with no rate', () => {
    expect(buildVsBuy({ ...inputs, hauling: undefined })).toEqual(buildVsBuy(inputs));
    expect(buildVsBuy(inputs)).not.toHaveProperty('hauling');
  });

  it('charges the volume of bought materials to cost, profit, margin and break-even', () => {
    const plain = buildVsBuy(inputs);
    const hauled = buildVsBuy({ ...inputs, hauling: rate() });
    const cost = (60 * 2 + 8 * 10) * 100;

    expect(hauled.hauling).toMatchObject({ volume: 200, productVolume: 0, total: cost });
    expect(hauled.materialCost).toBe(plain.materialCost);
    expect(hauled.totalCost).toBe(plain.totalCost + cost);
    expect(hauled.profit).toBeCloseTo(plain.profit! - cost, 6);
    expect(hauled.marginPct).toBeCloseTo(((plain.profit! - cost) / plain.revenue!) * 100, 6);
    expect(hauled.breakEvenPrice).toBeGreaterThan(plain.breakEvenPrice!);
  });

  it('skips owned units and hauls the inputs of a built part, not the part', () => {
    const hauled = buildVsBuy({
      ...inputs,
      hauling: rate(),
      buildHere: [50],
      materialSourcing: { 35: { ownedQuantity: 50 } },
    });
    expect(hauled.hauling?.volume).toBeCloseTo(10 * 2 + 80 * 0.01, 6);
  });

  it('charges a part made with spare output only for the share used, as its cost is', () => {
    const batch: MaterialRecipe = {
      ...partRecipe,
      blueprint: { ...part, products: [{ typeID: 50, quantity: 200 }] },
    };
    const built = { ...inputs, recipeFor: () => batch, buildHere: [50] };
    const plain = buildVsBuy(built);
    const hauled = buildVsBuy({ ...built, hauling: rate() });
    const share = 8 / 200;
    expect(hauled.hauling?.volume).toBeCloseTo(60 * 2 + 10 * 0.01 * share, 9);
    expect(hauled.totalCost - plain.totalCost).toBeCloseTo(hauled.hauling!.total, 6);
  });

  it('adds the product only when asked', () => {
    const hauled = buildVsBuy({ ...inputs, hauling: rate({ includeProduct: true }) });
    expect(hauled.hauling).toMatchObject({
      volume: 200 + 5000,
      productVolume: 5000,
      total: 520_000,
    });
  });

  it('leaves blueprints out and flags a volume it does not know', () => {
    const hauled = buildVsBuy({
      ...inputs,
      hauling: rate({ volumeFor: (typeID) => (typeID === 35 ? 2 : null) }),
      blueprintAcquisition: { blueprintTypeID: 1000, line: { unitPrice: 5, owned: false } },
    });
    expect(hauled.hauling).toMatchObject({ volume: 120, anyUnknown: true });

    const known = buildVsBuy({
      ...inputs,
      hauling: rate(),
      blueprintAcquisition: { blueprintTypeID: 1000, line: { unitPrice: 5, owned: false } },
    });
    expect(known.hauling?.anyUnknown).toBe(false);
  });
});

describe('makeOrBuy with a hauling rate', () => {
  const ctx: MakeOrBuyContext = {
    facility: inputs.facility,
    rigFit: inputs.rigFit,
    security: inputs.security,
    systemCostIndex: 0,
    adjustedPrices: {},
    materialPrices: { 34: 5 },
    modifiers: inputs.modifiers,
  };
  const line: MaterialCostLine = {
    typeID: 50,
    baseQuantity: 8,
    quantity: 8,
    ownedQuantity: 0,
    remainingQuantity: 8,
    unitPrice: 40,
    lineCost: 320,
    unpriced: false,
  };

  it('compares both ways delivered, so a bulky part flips to build', () => {
    expect(makeOrBuy(line, partRecipe, ctx)).toMatchObject({ verdict: 'buy' });
    expect(makeOrBuy(line, partRecipe, { ...ctx, hauling: rate() })).toMatchObject({
      verdict: 'build',
      makeUnitPrice: 50 + 10,
      buyUnitPrice: 40 + 1000,
      savings: 980 * 8,
    });
  });

  it('never charges a part for hauling the product', () => {
    const advice = makeOrBuy(line, partRecipe, {
      ...ctx,
      hauling: rate({ includeProduct: true }),
    });
    expect(advice?.makeUnitPrice).toBe(60);
  });

  it('counts planetary inputs delivered too', () => {
    const planetary: MaterialRecipe = {
      method: 'planetary',
      outputQuantity: 1,
      inputs: [{ typeID: 34, quantity: 10 }],
    };
    expect(makeOrBuy(line, planetary, { ...ctx, hauling: rate() })?.makeUnitPrice).toBe(60);
  });
});

describe('rollUpBuildGroup with a hauling rate', () => {
  function member(planId: string, hauling: HaulingRate | undefined): BuildGroupMember {
    const result = buildVsBuy({ ...inputs, hauling });
    return {
      planId,
      planName: planId,
      hubId: 'jita',
      result,
      shoppingMaterials: result.materials,
      tableMaterials: result.materials,
    };
  }

  it('has no hauling line without a rate', () => {
    expect(rollUpBuildGroup([member('a', undefined)]).hauling).toBeUndefined();
  });

  it('adds up to its members', () => {
    const members = [member('a', rate()), member('b', rate())];
    const rollup = rollUpBuildGroup(members);
    expect(rollup.hauling).toMatchObject({ volume: 400, total: 40_000 });
    expect(rollup.totalCost).toBeCloseTo(
      members.reduce((sum, m) => sum + m.result.totalCost, 0),
      6
    );
    expect(rollup.profit).toBeCloseTo(
      members.reduce((sum, m) => sum + m.result.profit!, 0),
      6
    );
  });

  it('drops the hauling of stock the group owns, from cost and into profit', () => {
    const members = [member('a', rate()), member('b', rate())];
    const all = rollUpBuildGroup(members);
    const owned = rollUpBuildGroup(members, { ownedStock: new Map([[35, 100]]) });
    expect(owned.hauling?.volume).toBe(200);
    expect(owned.totalCost).toBeCloseTo(all.totalCost - 100 * 100 - 20_000, 6);
    expect(owned.profit).toBeCloseTo(all.profit! + 100 * 100 + 20_000, 6);
  });

  it('hauls no materials when the group owns them all', () => {
    const owned = rollUpBuildGroup([member('a', rate())], {
      ownedStock: new Map([
        [35, 1000],
        [50, 1000],
      ]),
    });
    expect(owned.hauling).toMatchObject({ volume: 0, total: 0 });
  });

  it('hauls nothing for a product the group buys', () => {
    const product = { typeID: 999, quantity: 2 };
    const both = rate({ includeProduct: true });
    const rollup = rollUpBuildGroup([member('a', both), boughtMember(member('b', both), product)]);
    expect(rollup.hauling).toMatchObject({ volume: 5200, productVolume: 5000 });
    expect(rollUpBuildGroup([boughtMember(member('b', both), product)]).hauling).toBeUndefined();
  });
});
