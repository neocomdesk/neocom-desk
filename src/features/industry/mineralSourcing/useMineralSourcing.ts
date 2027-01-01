import { useCallback, useMemo } from 'react';
import type { BuildPlanRecord } from '@/db';
import type { OreStack } from '@/engine/industry/oreDecision';
import type { BuyableOre, OreOrdering, OrePurchase } from '@/engine/industry/oreBuyPlan';
import {
  chooseOwnOre,
  oreHaveChanges,
  sideToBuyDirect,
  sourceMinerals,
  splitHaveForOre,
  summarizeSourcing,
} from '@/engine/industry/mineralSourcing';
import { salesTaxPct } from '@/engine/industry/fees';
import { isIce } from '@/engine/industry/reprocessingPlan';
import { filterStockByScope } from '@/engine/industry/ownedStock';
import { offerableStock, type OwnedQuantityFor } from '@/engine/industry/ownedStockOffer';
import type { GroupStockClaims } from '@/engine/industry/groupStockClaims';
import { NO_CHARACTER_MODIFIERS, refiningEfficiency } from '@/engine/industry/characterModifiers';
import { loadCompressedOreTypeIds, loadReprocessing, loadTypes } from '@/sde/loadSde';
import { getHubPrices } from '@/market/prices';
import type { TradeHub } from '@/market/hubs';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { idSetKey } from '@/lib/idSetKey';
import { SKILL_IDS } from '@/engine/industry/types';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { loadCharacterModifiers } from '@/features/character/characterModifiers';
import { loadTypeNames } from '@/features/character/typeNames';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { loadDepthPrices } from '../depthPriceLoader';
import { typeIdsFromKey } from '../planMaterialsView';
import type { CorpOwnedStockState } from '../corpOwnedStock';
import { useOwnedStockSnapshot } from '../useDetectedOwnedStock';
import { EMPTY_OWNED_STOCK_SNAPSHOT } from '../ownedStockDetection';
import { usePlanStockDetection } from '../usePlanOwnedStock';

interface OreRecipe {
  typeId: number;
  compressed: boolean;
  portionSize: number;
  materials: { typeId: number; quantity: number }[];
  specialisationSkillId: number | undefined;
  unitVolume: number;
}

export interface OwnedOre {
  typeId: number;
  owned: number;
  unitsUsed: number;
  outputs: Record<number, number>;
  included: boolean;
  betterSold: boolean;
  where: string;
  morePlaces: number;
  sellsFor: number | null;
  sellGain: number;
}

const nothingHeld = () => undefined;
const NO_TYPE_IDS: readonly number[] = [];
const NO_TYPED: ReadonlySet<number> = new Set();

async function loadOreData(wanted: ReadonlySet<number>, characterId: number | null) {
  const [reprocessing, compressedByRaw, types, modifiers] = await Promise.all([
    loadReprocessing(),
    loadCompressedOreTypeIds(),
    loadTypes(),
    characterId === null
      ? Promise.resolve(NO_CHARACTER_MODIFIERS)
      : loadCharacterModifiers(characterId, Date.now()),
  ]);
  const compressed = new Set(Object.values(compressedByRaw));
  const recipes: OreRecipe[] = [];
  for (const typeId of new Set([...Object.keys(compressedByRaw).map(Number), ...compressed])) {
    const entry = reprocessing[String(typeId)];
    if (!entry || !entry.materials.some((m) => wanted.has(m.typeID))) continue;
    recipes.push({
      typeId,
      compressed: compressed.has(typeId),
      portionSize: entry.portionSize,
      materials: entry.materials.map((m) => ({ typeId: m.typeID, quantity: m.quantity })),
      specialisationSkillId: entry.specialisationSkillID,
      unitVolume: types[String(typeId)]?.volume ?? 0,
    });
  }
  const ids = [
    ...new Set([
      ...wanted,
      ...recipes.flatMap((r) => [r.typeId, ...r.materials.map((m) => m.typeId)]),
    ]),
  ];
  const mineralVolume: Record<number, number> = {};
  for (const id of wanted) mineralVolume[id] = types[String(id)]?.volume ?? 0;
  return {
    recipes,
    ids,
    mineralVolume,
    modifiers,
    names: await loadTypeNames(ids),
  };
}

export function useMineralSourcing({
  needs,
  required,
  hub,
  ordering,
  overrides,
  plan,
  corpOwnedStock,
  priced = true,
  haveFor = nothingHeld,
  claimsFor,
  scopeTypeIds = NO_TYPE_IDS,
  typed = NO_TYPED,
}: {
  needs: Readonly<Record<number, number>>;
  required?: Readonly<Record<number, number>>;
  hub: TradeHub;
  ordering: OreOrdering;
  overrides: ReadonlyMap<number, boolean>;
  plan: Pick<BuildPlanRecord, 'countOwnedOre' | 'includeCorpAssets' | 'ownedStockScope'>;
  corpOwnedStock: CorpOwnedStockState;
  priced?: boolean;
  haveFor?: OwnedQuantityFor;
  claimsFor?: (typeID: number) => GroupStockClaims | null;
  scopeTypeIds?: readonly number[];
  typed?: ReadonlySet<number>;
}) {
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const { setup, hydrated: refiningHydrated } = useRefiningSetup();
  const { stationRate, taxRate } = setup;
  const demand = required ?? needs;
  const needsKey = JSON.stringify([Object.entries(needs).sort(), Object.entries(demand).sort()]);
  const mineralKey = idSetKey(Object.keys(demand).map(Number));

  const oreLoader = useCallback(
    () => loadOreData(new Set(Object.keys(demand).map(Number)), characterId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mineralKey, characterId]
  );
  const ore = useKeyedLoad(mineralKey === '' ? null : `${mineralKey}|${characterId}`, oreLoader);
  const data = ore.data;

  const priceLoader = useCallback(() => getHubPrices(hub, data?.ids ?? []), [hub, data?.ids]);
  const priceLoad = useKeyedLoad(data ? `${hub.id}|${data.ids.join(',')}` : null, priceLoader);
  const prices = priceLoad.data;

  const oreIds = useMemo(() => data?.recipes.map((r) => r.typeId) ?? [], [data]);
  const detectedIds = useMemo(
    () => [...new Set([...oreIds, ...typeIdsFromKey(mineralKey), ...scopeTypeIds])],
    [oreIds, mineralKey, scopeTypeIds]
  );
  const snapshot = useOwnedStockSnapshot();
  const { detectedStock, detection } = usePlanStockDetection(
    plan,
    detectedIds,
    snapshot,
    corpOwnedStock
  );

  const market = useMemo(() => {
    if (!data || !prices) return null;
    const sellNow: Record<number, number> = {};
    const listed: Record<number, number> = {};
    for (const id of data.ids) {
      const price = prices.get(id);
      if (price?.buyMax && price.buyMax > 0) sellNow[id] = price.buyMax;
      if (price?.sellMin && price.sellMin > 0) listed[id] = price.sellMin;
    }
    const efficiency = (r: OreRecipe) =>
      refiningEfficiency(data.modifiers, r.specialisationSkillId, stationRate);
    const buyable: BuyableOre[] = data.recipes
      .filter((r) => r.compressed)
      .map((r) => ({ ...r, efficiency: efficiency(r), unitPrice: listed[r.typeId] ?? null }));
    const stacks: OreStack[] = data.recipes.flatMap((r) => {
      const units = detection.scopedQuantityFor(r.typeId);
      if (units < r.portionSize) return [];
      return [
        {
          ...r,
          units,
          efficiency: efficiency(r),
          rawUnitPrice: sellNow[r.typeId] ?? Number.MAX_SAFE_INTEGER,
        },
      ];
    });
    return { sellNow, listed, buyable, stacks };
  }, [data, prices, stationRate, detection]);

  const split = splitHaveForOre(
    demand,
    needs,
    haveFor,
    (id) => offerableStock(id, claimsFor, detection.scopedQuantityFor),
    (id) => !plan.countOwnedOre || typed.has(id)
  );
  const splitKey = JSON.stringify(split);
  const accounting = data?.modifiers.skills[SKILL_IDS.accounting] ?? 0;
  const choice = useMemo(
    () =>
      market
        ? chooseOwnOre({
            needs: split.oreNeeds,
            owned: market.stacks,
            overrides,
            salesTaxPct: salesTaxPct(accounting),
            mineralPrices: market.sellNow,
            directPrices: market.listed,
            reprocessingTaxRate: taxRate,
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [market, splitKey, overrides, accounting, taxRate]
  );
  const source = useCallback(
    (ores: readonly BuyableOre[]) =>
      sourceMinerals({
        needs: split.oreNeeds,
        stillToBuy: split.stillToBuy,
        owned: choice?.used ?? [],
        ores,
        ordering,
        mineralPrices: market?.sellNow,
        directPrices: market?.listed,
        directVolumes: data?.mineralVolume,
        reprocessingTaxRate: taxRate,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [market, choice, needsKey, splitKey, ordering, taxRate]
  );
  const compressed = useMemo(() => (market ? source(market.buyable) : null), [market, source]);

  const wanted = useMemo(
    () =>
      new Map<number, number>(
        compressed
          ? [
              ...compressed.route.purchases.map((p) => [p.typeId, p.units] as const),
              ...Object.entries(compressed.remaining).map(([id, q]) => [Number(id), q] as const),
            ]
          : []
      ),
    [compressed]
  );
  const wantedKey = [...wanted].map(([id, q]) => `${id}:${q}`).join(',');
  const depthLoader = useCallback(
    () => loadDepthPrices(hub, wanted),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hub, wantedKey]
  );
  const depthLoad = useKeyedLoad(
    priced && wanted.size > 0 ? `${hub.id}|${wantedKey}` : null,
    depthLoader
  );
  const depth = depthLoad.data;
  const pricing = depthLoad.status === 'loading';

  const unitCost = useCallback(
    (p: OrePurchase) => {
      const walk = depth?.get(p.typeId);
      return walk ? walk.avg : p.cost / p.units;
    },
    [depth]
  );

  const mineralCost = useMemo(() => {
    const cost: Record<number, number> = {};
    for (const key of Object.keys(demand)) {
      const id = Number(key);
      const price = depth?.get(id)?.avg ?? market?.listed[id];
      if (price) cost[id] = price;
    }
    return cost;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsKey, depth, market]);

  const shortage = useCallback(
    (typeId: number) => {
      const walk = depth?.get(typeId);
      return walk && !walk.covered ? { listed: walk.listed, need: walk.need } : null;
    },
    [depth]
  );

  const { direct, sourcing, summary } = useMemo(() => {
    if (!compressed || !market || !data) return { direct: null, sourcing: null, summary: null };
    const pricesNow = {
      mineralCost,
      mineralSellNow: market.sellNow,
      mineralVolume: data.mineralVolume,
      oreCost: (p: OrePurchase) => unitCost(p) * p.units,
      reprocessingTaxRate: taxRate,
    };
    const direct = sideToBuyDirect({
      ...pricesNow,
      sourcing: compressed,
      ordering,
      isShort: (typeId) => shortage(typeId) !== null,
    });
    const ores = direct ? market.buyable.filter((o) => isIce(o) !== direct.ice) : market.buyable;
    const sourcing = direct ? source(ores) : compressed;
    return { direct, sourcing, summary: summarizeSourcing({ ...pricesNow, sourcing }) };
  }, [compressed, market, data, mineralCost, unitCost, taxRate, ordering, shortage, source]);

  const ownedOres: OwnedOre[] = useMemo(() => {
    if (!market || !sourcing || !choice) return [];
    const scoped = filterStockByScope(detectedStock, plan.ownedStockScope);
    const uses = new Map(sourcing.owned.map((u) => [u.typeId, u]));
    const better = new Map(choice.betterSold.map((b) => [b.typeId, b]));
    return market.stacks.map((stack) => {
      const sold = better.get(stack.typeId);
      const use = sold?.use ?? uses.get(stack.typeId);
      const placements = scoped.get(stack.typeId)?.placements ?? [];
      const price = market.sellNow[stack.typeId];
      return {
        typeId: stack.typeId,
        owned: stack.units,
        unitsUsed: use?.unitsUsed ?? 0,
        outputs: use?.outputs ?? {},
        included: overrides.get(stack.typeId) ?? !sold,
        betterSold: !!sold,
        where: placements[0] ? detection.locationLabelFor(placements[0]) : '',
        morePlaces: Math.max(0, placements.length - 1),
        sellsFor: price && use ? price * use.unitsUsed : null,
        sellGain: sold?.gain ?? choice.gains.get(stack.typeId) ?? 0,
      };
    });
  }, [market, sourcing, choice, detectedStock, plan.ownedStockScope, overrides, detection]);

  const compareInput = useMemo(
    () =>
      data && market && sourcing
        ? {
            needs: sourcing.remaining,
            ores: market.buyable,
            ids: data.ids,
            mineralVolume: data.mineralVolume,
            reprocessingTaxRate: taxRate,
            direct: direct && { hubId: hub.id, ice: direct.ice },
          }
        : null,
    [data, market, sourcing, taxRate, direct, hub.id]
  );

  return {
    compareInput,
    failed: ore.status === 'failed' || priceLoad.status === 'failed',
    retry: () => {
      ore.retry();
      priceLoad.retry();
    },
    ready:
      refiningHydrated &&
      !!(data && sourcing && summary) &&
      snapshot !== EMPTY_OWNED_STOCK_SNAPSHOT,
    sourcing,
    summary,
    salesTaxPct: salesTaxPct(accounting),
    available: (typeId: number) => offerableStock(typeId, claimsFor, detection.scopedQuantityFor),
    ownedOres,
    detectedStock,
    detection,
    haveChanges: sourcing ? oreHaveChanges(sourcing.coverage, split.inAssets, haveFor) : [],
    pricing,
    direct,
    shortage,
    incompleteCharacters: detection.incompleteCharacters,
    name: (id: number) => data?.names.get(id) ?? `#${id}`,
  };
}
