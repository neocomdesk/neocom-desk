import { useCallback, useMemo } from 'react';
import { estimatedItemValue, jobFee } from '@/engine/industry/jobCost';
import { FACILITY_PRESETS, type FacilityContext } from '@/engine/industry/types';
import type { AppraisalItem } from '@/engine/market/appraisal';
import { stackBuild, type BlueprintLookup } from '@/engine/market/appraisalBlueprints';
import { loadActivityFacilityDefaults } from '@/features/industry/facilityDefaults';
import { loadMarketSnapshot } from '@/features/industry/marketData';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadBlueprints, loadTypes } from '@/sde/loadSde';
import type { TradeHub } from '@/market/hubs';
import type { HaulingDemand } from './haulingDemand';
import { loadOwnedBlueprintCopies } from './ownedBlueprintCopies';

export interface BuildSite {
  facility: string;
  system: string;
}

export interface AppraisalBlueprints {
  lookup: BlueprintLookup;
  site: BuildSite;
}

async function loadBuilds(blueprintTypeIds: readonly number[], hub: TradeHub) {
  const [blueprints, types, held, { manufacturing: saved }] = await Promise.all([
    loadBlueprints(),
    loadTypes(),
    loadOwnedBlueprintCopies(),
    loadActivityFacilityDefaults(),
  ]);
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
  const system =
    saved.buildSystemId !== undefined && saved.buildSystemName !== undefined
      ? { id: saved.buildSystemId, name: saved.buildSystemName }
      : { id: hub.systemId, name: hub.systemName };
  const facility = FACILITY_PRESETS[saved.facility];
  const context: FacilityContext = {
    facility,
    rigFit: saved.rigFit,
    security: saved.security ?? 'highsec',
  };
  return {
    found,
    held,
    context,
    facilityTaxPct: facility.structure ? (saved.facilityTaxPct ?? undefined) : undefined,
    site: { facility: facility.name, system: system.name },
    nameOf: (typeId: number) => types[typeId]?.name ?? String(typeId),
    prices: await loadMarketSnapshot(hub, typeIds, system.id),
  };
}

export function useAppraisalBlueprints(
  items: readonly AppraisalItem[],
  hub: TradeHub,
  demand: HaulingDemand | null
): AppraisalBlueprints {
  const ids = idSetKey(items.filter((item) => item.contractOnly).map((item) => item.typeId));
  const load = useCallback(() => loadBuilds(ids.split(',').map(Number), hub), [ids, hub]);
  const { data } = useKeyedLoad(ids === '' ? null : `${hub.stationId}:${ids}`, load);
  const lookup = useCallback<BlueprintLookup>(
    (typeId, copies) => {
      const blueprint = data?.found.get(typeId);
      if (!data || !blueprint) return null;
      const { context, facilityTaxPct, nameOf, prices } = data;
      const { hubSellMin, hubBuyPrices, adjustedPrices, systemCostIndex, regionalTaxPct } = prices;
      const product = blueprint.products[0]!;
      const stack = stackBuild(blueprint, data.held.get(typeId) ?? [], copies, context);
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
          adjustedPrices === null || systemCostIndex === null
            ? null
            : jobFee(
                estimatedItemValue(blueprint, stack.runs, adjustedPrices),
                systemCostIndex,
                context.facility,
                facilityTaxPct,
                regionalTaxPct
              ).total,
        copy: stack.copy,
      };
    },
    [data, demand]
  );
  const npc = FACILITY_PRESETS.npcStation.name;
  const site = data?.site;
  return useMemo(
    () => ({ lookup, site: site ?? { facility: npc, system: hub.systemName } }),
    [lookup, site, npc, hub.systemName]
  );
}
