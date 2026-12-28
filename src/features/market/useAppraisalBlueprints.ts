import { useCallback } from 'react';
import { estimatedItemValue, jobFee } from '@/engine/industry/jobCost';
import type { FacilityKind } from '@/engine/industry/types';
import type { AppraisalItem } from '@/engine/market/appraisal';
import {
  stackBuild,
  type BlueprintBuild,
  type BlueprintCopy,
  type BlueprintLookup,
} from '@/engine/market/appraisalBlueprints';
import { loadLatestBuildPlan } from '@/features/industry/buildPlanStore';
import { loadActivityFacilityDefaults } from '@/features/industry/facilityDefaults';
import { loadMarketSnapshot } from '@/features/industry/marketData';
import { startingLocation } from '@/features/industry/newBuildPlan';
import { facilityContextFor } from '@/features/industry/planFacilityContext';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadBlueprints, loadTypes } from '@/sde/loadSde';
import type { TradeHub } from '@/market/hubs';
import type { HaulingDemand } from './haulingDemand';
import { loadOwnedBlueprintCopies } from './ownedBlueprintCopies';

export interface BuildSite {
  facility: FacilityKind;
  system: string;
}

export interface AppraisalBlueprints {
  lookup: BlueprintLookup;
  site: BuildSite;
}

type Builds = Awaited<ReturnType<typeof loadBuilds>>;

async function loadBuilds(
  blueprintTypeIds: readonly number[],
  hub: TradeHub,
  characterId: number | null
) {
  const [blueprints, types] = await Promise.all([loadBlueprints(), loadTypes()]);
  const found = new Map(
    blueprintTypeIds.flatMap((typeId) => {
      const blueprint = blueprints[typeId];
      return blueprint?.activity === 'manufacturing' && blueprint.products[0]
        ? [[typeId, blueprint] as const]
        : [];
    })
  );
  const typeIds = [
    ...new Set(
      [...found.values()].flatMap(({ materials, products }) => [
        products[0]!.typeID,
        ...materials.map((material) => material.typeID),
      ])
    ),
  ];
  const [held, defaults, latestPlan] = await Promise.all([
    found.size === 0 ? new Map<number, BlueprintCopy[]>() : loadOwnedBlueprintCopies(),
    loadActivityFacilityDefaults(),
    characterId === null ? null : loadLatestBuildPlan(characterId),
  ]);
  const location = startingLocation('manufacturing', defaults, latestPlan);
  const system =
    location.buildSystemId !== undefined && location.buildSystemName !== undefined
      ? { id: location.buildSystemId, name: location.buildSystemName }
      : { id: hub.systemId, name: hub.systemName };
  return {
    found,
    held,
    context: facilityContextFor({
      facility: location.facility,
      rigFit: location.rigFit,
      security: location.security ?? 'highsec',
      facilityTaxPct: location.facilityTaxPct ?? undefined,
    }),
    site: { facility: location.facility, system: system.name },
    nameOf: (typeId: number) => types[typeId]?.name ?? String(typeId),
    prices: await loadMarketSnapshot(hub, typeIds, system.id),
  };
}

function buildOf(
  { found, held, context, nameOf, prices }: Builds,
  typeId: number,
  copies: number,
  demand: HaulingDemand | null
): BlueprintBuild | null {
  const blueprint = found.get(typeId);
  if (!blueprint) return null;
  const { hubSellMin, hubBuyPrices, adjustedPrices, systemCostIndex, regionalTaxPct } = prices;
  const product = blueprint.products[0]!;
  const stack = stackBuild(blueprint, held.get(typeId) ?? [], copies, context);
  return {
    product: {
      typeId: product.typeID,
      name: nameOf(product.typeID),
      quantity: product.quantity * stack.runs,
      buy: hubBuyPrices[product.typeID] ?? null,
      sell: hubSellMin?.[product.typeID] ?? null,
      recentSale: demand?.types.get(product.typeID)?.recentSalePrice ?? null,
    },
    materials: stack.materials.map((material) => ({
      typeId: material.typeID,
      name: nameOf(material.typeID),
      quantity: material.quantity,
      sell: hubSellMin?.[material.typeID] ?? null,
    })),
    jobFee:
      adjustedPrices === null || systemCostIndex === null || prices.systemCostIndexMissing
        ? null
        : jobFee(
            estimatedItemValue(blueprint, stack.runs, adjustedPrices),
            systemCostIndex,
            context.facility,
            context.facilityTaxPct,
            regionalTaxPct
          ).total,
    copy: stack.copy,
  };
}

export function useAppraisalBlueprints(
  items: readonly AppraisalItem[],
  hub: TradeHub,
  demand: HaulingDemand | null,
  characterId: number | null
): AppraisalBlueprints {
  const ids = idSetKey(items.filter((item) => item.contractOnly).map((item) => item.typeId));
  const load = useCallback(
    () => loadBuilds(ids.split(',').map(Number), hub, characterId),
    [ids, hub, characterId]
  );
  const { data } = useKeyedLoad(ids === '' ? null : `${hub.stationId}:${characterId}:${ids}`, load);
  const lookup = useCallback<BlueprintLookup>(
    (typeId, copies) => (data ? buildOf(data, typeId, copies, demand) : null),
    [data, demand]
  );
  return { lookup, site: data?.site ?? { facility: 'npcStation', system: hub.systemName } };
}
