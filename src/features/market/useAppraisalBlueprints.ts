import { useCallback } from 'react';
import type { AppraisalItem } from '@/engine/market/appraisal';
import type { BlueprintBuild, BlueprintLookup } from '@/engine/market/appraisalBlueprints';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { getHubPrices } from '@/market/prices';
import { loadBlueprints, loadTypes } from '@/sde/loadSde';
import type { TradeHub } from '@/market/hubs';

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
  const prices = await getHubPrices(hub, [
    ...new Set(
      found.flatMap(({ blueprint, product }) => [
        product.typeID,
        ...blueprint.materials.map((material) => material.typeID),
      ])
    ),
  ]);
  const nameOf = (typeId: number) => types[typeId]?.name ?? String(typeId);
  return new Map(
    found.map(({ typeId, blueprint, product }) => [
      typeId,
      {
        product: {
          typeId: product.typeID,
          name: nameOf(product.typeID),
          quantity: product.quantity,
          buy: prices.get(product.typeID)?.buyMax ?? null,
          sell: prices.get(product.typeID)?.sellMin ?? null,
        },
        materials: blueprint.materials.map((material) => ({
          typeId: material.typeID,
          name: nameOf(material.typeID),
          quantity: material.quantity,
          sell: prices.get(material.typeID)?.sellMin ?? null,
        })),
      },
    ])
  );
}

export function useAppraisalBlueprints(
  items: readonly AppraisalItem[],
  hub: TradeHub
): BlueprintLookup {
  const ids = idSetKey(items.filter((item) => item.contractOnly).map((item) => item.typeId));
  const load = useCallback(() => loadBuilds(ids.split(',').map(Number), hub), [ids, hub]);
  const { data } = useKeyedLoad(ids === '' ? null : `${hub.stationId}:${ids}`, load);
  return useCallback((typeId: number) => data?.get(typeId) ?? null, [data]);
}
