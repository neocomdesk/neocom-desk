import { findLpOfferMatches } from '@/features/market/appraisalLpAcquisition';
import {
  loadGlobalMarketOverrides,
  loadOrderBookView,
  orderBookLocationFor,
} from '@/features/market/orderBookView';
import type { TradeHub } from '@/market/hubs';
import type { MaterialSourcing } from '@/engine/industry/types';
import type { AcquisitionPickerFilters } from './AcquisitionFilterBar';
import { loadSellOrdersEverywhere, type SellOrders } from './originalSellers';

export type MarketSells = SellOrders & { overrideRegionName: string | null };

async function loadHubSells(blueprintTypeID: number, hub: TradeHub): Promise<MarketSells | null> {
  const view = await loadOrderBookView(
    blueprintTypeID,
    orderBookLocationFor('region', null, hub, await loadGlobalMarketOverrides())
  );
  return view.status === 'failed'
    ? null
    : {
        sell: view.sell,
        partial: false,
        overrideRegionName: view.region.override?.regionName ?? null,
      };
}

const TIER = {
  originalsOnly: false,
  titleKey: 'industry.blueprintAcquisitionModalTitle' as string,
  emptyKey: 'industry.bpAcqNoSources' as string,
  defaultFilters: { type: 'all', contractScope: 'hub' } as Pick<
    AcquisitionPickerFilters,
    'type' | 'contractScope'
  >,
  marketKey: (hub: TradeHub) => hub.id as string,
  loadSells: loadHubSells,
  loadLp: async (characterId: number, blueprintTypeID: number) =>
    (await findLpOfferMatches(characterId, [blueprintTypeID])).matchesByTypeId.get(
      blueprintTypeID
    ) ?? [],
  patch: (patch: MaterialSourcing) => patch,
};

const ORIGINALS: typeof TIER = {
  originalsOnly: true,
  titleKey: 'industry.bpAcqOriginalsTitle',
  emptyKey: 'industry.bpAcqNoOriginals',
  defaultFilters: { type: 'original', contractScope: 'all' },
  marketKey: () => 'all',
  loadSells: async (blueprintTypeID, hub) => {
    const orders = await loadSellOrdersEverywhere(blueprintTypeID, hub);
    return orders && { ...orders, overrideRegionName: null };
  },
  loadLp: async () => [],
  patch: (patch) =>
    patch.acquisitionTierOverride
      ? { ...patch, acquisitionTierOverride: { ...patch.acquisitionTierOverride, original: true } }
      : patch,
};

export function acquisitionPickerMode(originalsOnly: boolean) {
  return originalsOnly ? ORIGINALS : TIER;
}
