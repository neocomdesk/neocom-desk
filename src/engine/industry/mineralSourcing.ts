import {
  type OwnedQuantityFor,
  type OwnedStockWrite,
  type ScopedQuantityFor,
} from './ownedStockOffer';
import { reprocessingYield } from './reprocessing';
import { allocateOreToNeeds, type OreStack } from './oreDecision';
import {
  ICE_PRODUCT_TYPE_IDS,
  type BuyableOre,
  type OreOrdering,
  type OrePurchase,
} from './oreBuyPlan';
import { pickSide, planReprocessing, type ReprocessingRoute } from './reprocessingPlan';
import { reprocessingTaxOn } from './refiningSetup';

export interface OwnedOreUse {
  typeId: number;
  unitsUsed: number;
  outputs: Record<number, number>;
  credited: Record<number, number>;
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
  route: ReprocessingRoute;
  coverage: MineralSource[];
}

function allocateOwnOre(
  needs: Readonly<Record<number, number>>,
  stacks: readonly OreStack[],
  replacementPrices?: Readonly<Record<number, number>>
): { owned: OwnedOreUse[]; covered: Record<number, number> } {
  const allocation = allocateOreToNeeds(needs, stacks, replacementPrices);
  const owned = allocation.ores.flatMap((used, index): OwnedOreUse[] => {
    if (used.unitsUsed === 0) return [];
    const stack = stacks[index]!;
    const outputs: Record<number, number> = {};
    for (const o of reprocessingYield({ ...stack, units: used.unitsUsed }).outputs) {
      outputs[o.typeId] = o.quantity;
    }
    return [{ typeId: used.typeId, unitsUsed: used.unitsUsed, outputs, credited: used.credited }];
  });
  return { owned, covered: allocation.covered };
}

export interface BetterSoldOre {
  typeId: number;
  use: OwnedOreUse;
  gain: number;
}

export function chooseOwnOre(input: {
  needs: Readonly<Record<number, number>>;
  owned: readonly OreStack[];
  overrides: ReadonlyMap<number, boolean>;
  salesTaxPct: number;
  mineralPrices: Readonly<Record<number, number>>;
  directPrices: Readonly<Record<number, number>>;
  reprocessingTaxRate?: number;
}): { used: OreStack[]; betterSold: BetterSoldOre[]; gains: Map<number, number> } {
  const { needs, overrides, directPrices } = input;
  let used = input.owned.filter((s) => overrides.get(s.typeId) !== false);
  const betterSold: BetterSoldOre[] = [];
  for (;;) {
    let worst: BetterSoldOre | null = null;
    const gains = new Map<number, number>();
    for (const use of allocateOwnOre(needs, used, directPrices).owned) {
      const gain = oreSoldGain({
        use,
        rawSellNow: input.mineralPrices[use.typeId],
        salesTaxPct: input.salesTaxPct,
        mineralCost: directPrices,
        mineralSellNow: input.mineralPrices,
        reprocessingTaxRate: input.reprocessingTaxRate ?? 0,
      });
      gains.set(use.typeId, gain);
      if (!overrides.get(use.typeId) && gain > (worst?.gain ?? 0))
        worst = { typeId: use.typeId, use, gain };
    }
    if (!worst) return { used, betterSold, gains };
    const { typeId } = worst;
    betterSold.push(worst);
    used = used.filter((s) => s.typeId !== typeId);
  }
}

export function sourceMinerals(input: {
  needs: Readonly<Record<number, number>>;
  owned: readonly OreStack[];
  ores: readonly BuyableOre[];
  ordering: OreOrdering;
  mineralPrices?: Readonly<Record<number, number>>;
  directPrices?: Readonly<Record<number, number>>;
  directVolumes?: Readonly<Record<number, number>>;
  reprocessingTaxRate?: number;
  stillToBuy?: Readonly<Record<number, number>>;
}): MineralSourcing {
  const { needs, ores, ordering, mineralPrices, stillToBuy } = input;
  const leftAfterOre = (typeId: number, need: number, own: number) =>
    Math.min(need - own, stillToBuy?.[typeId] ?? Infinity);
  const { owned, covered } = allocateOwnOre(needs, input.owned, input.directPrices);
  const ownOutput: Record<number, number> = {};
  for (const use of owned) {
    for (const [id, quantity] of Object.entries(use.outputs)) {
      ownOutput[Number(id)] = (ownOutput[Number(id)] ?? 0) + quantity;
    }
  }

  const remaining: Record<number, number> = {};
  for (const [id, need] of Object.entries(needs)) {
    const left = leftAfterOre(Number(id), need, covered[Number(id)] ?? 0);
    if (left > 0) remaining[Number(id)] = left;
  }
  const route = planReprocessing({
    needs: remaining,
    ores,
    ordering,
    mineralPrices,
    directPrices: input.directPrices,
    directVolumes: input.directVolumes,
    reprocessingTaxRate: input.reprocessingTaxRate,
  });

  const coverage = Object.entries(needs)
    .filter(([, need]) => need > 0)
    .map(([key, need]) => {
      const typeId = Number(key);
      const own = covered[typeId] ?? 0;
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
}

interface SourcingPrices {
  mineralCost: Readonly<Record<number, number>>;
  mineralSellNow: Readonly<Record<number, number>>;
  mineralVolume: Readonly<Record<number, number>>;
  oreCost: (purchase: OrePurchase) => number;
  reprocessingTaxRate: number;
}

export function summarizeSourcing(
  input: SourcingPrices & { sourcing: MineralSourcing }
): SourcingSummary {
  const { sourcing, mineralCost, mineralSellNow, mineralVolume, reprocessingTaxRate } = input;
  const { route, owned, remaining, coverage } = sourcing;
  const tax = (outputs: Readonly<Record<number, number>>) =>
    reprocessingTaxOn(outputs, mineralSellNow, reprocessingTaxRate);
  const ownTax = owned.reduce((sum, use) => sum + tax(use.outputs), 0);

  const mineralLine = ([key, units]: [string, number]): BuyLine => {
    const typeId = Number(key);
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
      ...Object.entries(route.topUp).map(mineralLine),
    ],
    tax(route.refined),
    coverage
  );
  const minerals = option(
    Object.entries(remaining).map(mineralLine),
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
  };
}

export interface DirectSide {
  ice: boolean;
  reason: 'cheaper' | 'short';
  typeIds: number[];
}

function sideOf(sourcing: MineralSourcing, ice: boolean): MineralSourcing {
  const onSide = (typeId: number) => ICE_PRODUCT_TYPE_IDS.has(typeId) === ice;
  const { route } = sourcing;
  return {
    owned: [],
    remaining: pickSide(sourcing.remaining, ice),
    coverage: [],
    route: {
      ...route,
      purchases: route.purchases.filter((p) => Object.keys(p.outputs).map(Number).some(onSide)),
      refined: pickSide(route.refined, ice),
      leftovers: pickSide(route.leftovers, ice),
      topUp: pickSide(route.topUp, ice),
      uncovered: route.uncovered.filter(onSide),
    },
  };
}

export function sideToBuyDirect(
  input: SourcingPrices & {
    sourcing: MineralSourcing;
    ordering: OreOrdering;
    isShort: (typeId: number) => boolean;
  }
): DirectSide | null {
  const sides = [false, true].map((ice) => {
    const side = sideOf(input.sourcing, ice);
    const { purchases, uncovered } = side.route;
    const { saving } = summarizeSourcing({ ...input, sourcing: side });
    const reason: DirectSide['reason'] | null = purchases.some((p) => input.isShort(p.typeId))
      ? 'short'
      : input.ordering === 'cost' && saving !== null && saving < 0
        ? 'cheaper'
        : null;
    const typeIds = Object.keys(side.remaining)
      .map(Number)
      .filter((id) => !uncovered.includes(id));
    return { ice, reason, typeIds, buys: purchases.length > 0 };
  });
  if (!sides.every((side) => side.buys)) return null;
  const direct = sides.filter((side) => side.reason !== null);
  if (direct.length !== 1) return null;
  const { ice, reason, typeIds } = direct[0]!;
  return { ice, reason: reason!, typeIds };
}

export function splitHaveForOre(
  required: Readonly<Record<number, number>>,
  stillToBuy: Readonly<Record<number, number>>,
  haveFor: OwnedQuantityFor,
  assetsFor: ScopedQuantityFor,
  isOwnSupply: (typeID: number) => boolean = () => false
): {
  oreNeeds: Record<number, number>;
  stillToBuy: Record<number, number>;
  inAssets: Record<number, number>;
} {
  const oreNeeds: Record<number, number> = {};
  const left: Record<number, number> = {};
  const inAssets: Record<number, number> = {};
  for (const [key, need] of Object.entries(required)) {
    const typeID = Number(key);
    left[typeID] = stillToBuy[typeID] ?? 0;
    const have = Math.min(haveFor(typeID) ?? 0, Math.max(0, need - left[typeID]));
    inAssets[typeID] = isOwnSupply(typeID) ? have : Math.min(have, assetsFor(typeID));
    oreNeeds[typeID] = left[typeID] + have - inAssets[typeID];
  }
  return { oreNeeds, stillToBuy: left, inAssets };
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

export interface SupplyRow {
  typeId: number;
  need: number;
  have: number;
  fromOre: number;
  toBuy: number;
  spare: number;
}

export function supplyRows(
  required: Readonly<Record<number, number>>,
  coverage: readonly MineralSource[]
): SupplyRow[] {
  const sources = new Map(coverage.map((c) => [c.typeId, c]));
  const typeIds = new Set([...Object.keys(required).map(Number), ...sources.keys()]);
  return [...typeIds].map((typeId) => {
    const source = sources.get(typeId);
    const fromOre = source?.own ?? 0;
    const toBuy = source ? source.bought + source.asMineral : 0;
    const need = Math.max(required[typeId] ?? 0, fromOre + toBuy);
    return {
      typeId,
      need,
      have: need - fromOre - toBuy,
      fromOre,
      toBuy,
      spare: source?.spare ?? 0,
    };
  });
}

export function oreSoldGain({
  use,
  rawSellNow,
  salesTaxPct,
  mineralCost,
  mineralSellNow,
  reprocessingTaxRate,
}: {
  use: OwnedOreUse;
  rawSellNow: number | undefined;
  salesTaxPct: number;
  mineralCost: Readonly<Record<number, number>>;
  mineralSellNow: Readonly<Record<number, number>>;
  reprocessingTaxRate: number;
}): number {
  const credited = Object.entries(use.credited);
  if (rawSellNow === undefined || credited.some(([id]) => !mineralCost[Number(id)])) return 0;
  const sold = rawSellNow * use.unitsUsed * (1 - salesTaxPct / 100);
  const replaced = credited.reduce(
    (sum, [id, quantity]) => sum + quantity * mineralCost[Number(id)]!,
    0
  );
  const tax = reprocessingTaxOn(use.outputs, mineralSellNow, reprocessingTaxRate);
  const spare = Object.entries(use.outputs).reduce(
    (sum, [id, quantity]) =>
      sum + (quantity - (use.credited[Number(id)] ?? 0)) * (mineralSellNow[Number(id)] ?? 0),
    0
  );
  return Math.max(0, sold - (replaced + spare * (1 - salesTaxPct / 100) - tax));
}
