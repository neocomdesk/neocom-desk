import { useCallback } from 'react';
import { estimatedItemValue, jobFee } from '@/engine/industry/jobCost';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import type { AppraisalItem } from '@/engine/market/appraisal';
import type { BlueprintBuild, BlueprintLookup } from '@/engine/market/appraisalBlueprints';
import { loadMarketSnapshot } from '@/features/industry/marketData';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadBlueprints, loadTypes } from '@/sde/loadSde';
import type { TradeHub } from '@/market/hubs';
import type { HaulingDemand } from './haulingDemand';

async function loadBuilds(
  blueprintTypeIds: readonly number[],
  hub: TradeHub
): Promise<ReadonlyMap<number, BlueprintBuild>> {
  const [blueprints, types] = await Promise.all([loadBlueprints(), loadTypes()]);
  const found = blueprintTypeIds.flatMap((typeId) => {
    const blueprint = blueprints[typeId];
    const product = blueprint?.products[0];
    return blueprint?.activity === 'manufacturing' && product
      ? [{ typeId, blueprint, product }]
      : [];
  });
  const typeIds = [
    ...new Set(
      found.flatMap(({ blueprint, product }) => [
        product.typeID,
        ...blueprint.materials.map((material) => material.typeID),
      ])
    ),
  ];
  const { hubSellMin, hubBuyPrices, adjustedPrices, systemCostIndex, regionalTaxPct } =
    await loadMarketSnapshot(hub, typeIds, hub.systemId);
  const nameOf = (typeId: number) => types[typeId]?.name ?? String(typeId);
  const feeOf = (blueprint: (typeof found)[number]['blueprint']) =>
    adjustedPrices === null || systemCostIndex === null
      ? null
      : jobFee(
          estimatedItemValue(blueprint, 1, adjustedPrices),
          systemCostIndex,
          FACILITY_PRESETS.npcStation,
          undefined,
          regionalTaxPct
        ).total;
  return new Map(
    found.map(({ typeId, blueprint, product }) => [
      typeId,
      {
        product: {
          typeId: product.typeID,
          name: nameOf(product.typeID),
          quantity: product.quantity,
          buy: hubBuyPrices[product.typeID] ?? null,
          sell: hubSellMin?.[product.typeID] ?? null,
          recentSale: null,
        },
        materials: blueprint.materials.map((material) => ({
          typeId: material.typeID,
          name: nameOf(material.typeID),
          quantity: material.quantity,
          sell: hubSellMin?.[material.typeID] ?? null,
        })),
        jobFee: feeOf(blueprint),
      },
    ])
  );
}

export function useAppraisalBlueprints(
  items: readonly AppraisalItem[],
  hub: TradeHub,
  demand: HaulingDemand | null
): BlueprintLookup {
  const ids = idSetKey(items.filter((item) => item.contractOnly).map((item) => item.typeId));
  const load = useCallback(() => loadBuilds(ids.split(',').map(Number), hub), [ids, hub]);
  const { data } = useKeyedLoad(ids === '' ? null : `${hub.stationId}:${ids}`, load);
  return useCallback(
    (typeId: number) => {
      const build = data?.get(typeId);
      if (!build) return null;
      const recentSale = demand?.types.get(build.product.typeId)?.recentSalePrice ?? null;
      return { ...build, product: { ...build.product, recentSale } };
    },
    [data, demand]
  );
}
