import {
  type OwnedQuantityFor,
  type OwnedStockWrite,
  type ScopedQuantityFor,
} from './ownedStockOffer';
import { reprocessingYield } from './reprocessing';
import { allocateOreToNeeds, type OreStack } from './oreDecision';
import {
  planOreBuy,
  type BuyableOre,
  type OreOrdering,
  type OrePurchase,
  type OreRoute,
} from './oreBuyPlan';
import { reprocessingTaxOn } from './refiningSetup';

export interface OwnedOreUse {
  typeId: number;
  unitsUsed: number;
  outputs: Record<number, number>;
}

export interface MineralSource {
  typeId: number;
  need: number;
  own: number;
  bought: number;
  asMineral: number;
  spare: number;
  ownSpare: number;
}

export interface MineralSourcing {
  owned: OwnedOreUse[];
  remaining: Record<number, number>;
  route: OreRoute;
  coverage: MineralSource[];
}

export function sourceMinerals(input: {
  needs: Readonly<Record<number, number>>;
  owned: readonly OreStack[];
  ores: readonly BuyableOre[];
  ordering: OreOrdering;
  mineralPrices?: Readonly<Record<number, number>>;
  stillToBuy?: Readonly<Record<number, number>>;
}): MineralSourcing {
  const { needs, ores, ordering, mineralPrices, stillToBuy } = input;
  const leftAfterOre = (typeId: number, need: number, own: number) =>
    Math.min(need - own, stillToBuy?.[typeId] ?? Infinity);
  const allocation = allocateOreToNeeds(needs, input.owned);
  const owned: OwnedOreUse[] = [];
  const ownOutput: Record<number, number> = {};
  allocation.ores.forEach((used, index) => {
    if (used.unitsUsed === 0) return;
    const stack = input.owned[index]!;
    const outputs: Record<number, number> = {};
    for (const o of reprocessingYield({ ...stack, units: used.unitsUsed }).outputs) {
      outputs[o.typeId] = o.quantity;
      ownOutput[o.typeId] = (ownOutput[o.typeId] ?? 0) + o.quantity;
    }
    owned.push({ typeId: used.typeId, unitsUsed: used.unitsUsed, outputs });
  });

  const remaining: Record<number, number> = {};
  for (const [id, need] of Object.entries(needs)) {
    const left = leftAfterOre(Number(id), need, allocation.covered[Number(id)] ?? 0);
    if (left > 0) remaining[Number(id)] = left;
  }
  const route = planOreBuy({ needs: remaining, ores, ordering, mineralPrices });

  const coverage = Object.entries(needs)
    .filter(([, need]) => need > 0)
    .map(([key, need]) => {
      const typeId = Number(key);
      const own = allocation.covered[typeId] ?? 0;
      const refined = route.refined[typeId] ?? 0;
      const left = leftAfterOre(typeId, need, own);
      const bought = Math.min(left, refined);
      return {
        typeId,
        need: own + left,
        own,
        bought,
        asMineral: left - bought,
        spare: (ownOutput[typeId] ?? 0) - own + refined - bought,
        ownSpare: (ownOutput[typeId] ?? 0) - own,
      };
    });

  return { owned, remaining, route, coverage };
}

export interface BuyLine {
  typeId: number;
  units: number;
  volume: number;
  cost: number | null;
  outputs?: Record<number, number>;
}

export interface SourcingOption {
  lines: BuyLine[];
  spend: number | null;
  volume: number;
  coverage: MineralSource[];
}

export interface SourcingSummary {
  ore: SourcingOption;
  minerals: SourcingOption;
  spareValue: number;
  saving: number | null;
  ownValue: number;
}

export function summarizeSourcing(input: {
  sourcing: MineralSourcing;
  mineralCost: Readonly<Record<number, number>>;
  mineralSellNow: Readonly<Record<number, number>>;
  mineralVolume: Readonly<Record<number, number>>;
  oreCost: (purchase: OrePurchase) => number;
  reprocessingTaxRate: number;
}): SourcingSummary {
  const { sourcing, mineralCost, mineralSellNow, mineralVolume, reprocessingTaxRate } = input;
  const { route, owned, remaining, coverage } = sourcing;
  const tax = (outputs: Readonly<Record<number, number>>) =>
    reprocessingTaxOn(outputs, mineralSellNow, reprocessingTaxRate);
  const ownTax = owned.reduce((sum, use) => sum + tax(use.outputs), 0);

  const mineralLine = (typeId: number): BuyLine => {
    const units = remaining[typeId]!;
    const price = mineralCost[typeId];
    return {
      typeId,
      units,
      volume: units * (mineralVolume[typeId] ?? 0),
      cost: price ? units * price : null,
    };
  };
  const option = (
    lines: BuyLine[],
    extraTax: number,
    optionCoverage: MineralSource[]
  ): SourcingOption => ({
    lines,
    spend: lines.reduce<number | null>(
      (sum, line) => (sum === null || line.cost === null ? null : sum + line.cost),
      ownTax + extraTax
    ),
    volume: lines.reduce((sum, line) => sum + line.volume, 0),
    coverage: optionCoverage,
  });

  const ore = option(
    [
      ...route.purchases.map((p) => ({ ...p, cost: input.oreCost(p) })),
      ...route.uncovered.map(mineralLine),
    ],
    tax(route.refined),
    coverage
  );
  const minerals = option(
    Object.keys(remaining).map((id) => mineralLine(Number(id))),
    0,
    coverage.map((c) => ({
      ...c,
      bought: 0,
      asMineral: c.asMineral + c.bought,
      spare: c.ownSpare,
    }))
  );
  const spareValue = Object.entries(route.leftovers).reduce(
    (sum, [id, qty]) => sum + qty * (mineralSellNow[Number(id)] ?? 0),
    0
  );

  return {
    ore,
    minerals,
    spareValue,
    saving:
      ore.spend !== null && minerals.spend !== null && route.purchases.length > 0
        ? minerals.spend - (ore.spend - spareValue)
        : null,
    ownValue: coverage.reduce((sum, c) => sum + c.own * (mineralCost[c.typeId] ?? 0), 0),
  };
}

export function splitHaveForOre(
  stillToBuy: Readonly<Record<number, number>>,
  haveFor: OwnedQuantityFor,
  assetsFor: ScopedQuantityFor
): { oreNeeds: Record<number, number>; inAssets: Record<number, number> } {
  const oreNeeds: Record<number, number> = {};
  const inAssets: Record<number, number> = {};
  for (const [key, left] of Object.entries(stillToBuy)) {
    const typeID = Number(key);
    const have = haveFor(typeID) ?? 0;
    inAssets[typeID] = Math.min(have, assetsFor(typeID));
    oreNeeds[typeID] = left + have - inAssets[typeID];
  }
  return { oreNeeds, inAssets };
}

export function oreHaveChanges(
  coverage: readonly Pick<MineralSource, 'typeId' | 'own'>[],
  inAssets: Readonly<Record<number, number>>,
  haveFor: OwnedQuantityFor
): OwnedStockWrite[] {
  return coverage.flatMap(({ typeId, own }) => {
    const from = haveFor(typeId);
    const to = (inAssets[typeId] ?? 0) + own;
    return own > 0 && to > (from ?? 0) ? [{ typeID: typeId, from, to }] : [];
  });
}
