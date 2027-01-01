import type { HubAggregate } from '@/market/fuzzwork';
import { getStationPricesWithStatus, invalidateHubPrices } from '@/market/prices';
import { getOrderBook } from './orderBook';
import { loadStructureBook } from './structureBooks';
import type { CompetingOrder } from '@/engine/market/undercut';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { stationPriceKey } from './stationPriceKey';
import type { StructureCompetitor } from './openOrdersModel';

export async function loadStationBestPrices(
  requests: readonly { stationId: number; typeIds: readonly number[] }[]
): Promise<Map<string, HubAggregate>> {
  const result = new Map<string, HubAggregate>();

  await mapWithConcurrencyLimit(
    requests,
    ESI_FANOUT_CONCURRENCY,
    async ({ stationId, typeIds }) => {
      const uniqueTypeIds = Array.from(new Set(typeIds));
      if (uniqueTypeIds.length === 0) return;

      try {
        const { prices, unreachable } = await getStationPricesWithStatus(
          stationId,
          uniqueTypeIds,
          Date.now,
          { allowStale: false }
        );
        if (unreachable) return;
        for (const typeId of uniqueTypeIds) {
          const aggregate = prices.get(typeId);
          if (aggregate) result.set(stationPriceKey(stationId, typeId), aggregate);
        }
      } catch {}
    }
  );

  return result;
}

export function invalidateStationBestPrices(loaded: ReadonlyMap<string, HubAggregate>): void {
  const typesByStation = new Map<number, number[]>();
  for (const key of loaded.keys()) {
    const [stationId, typeId] = key.split(':').map(Number);
    const ids = typesByStation.get(stationId) ?? [];
    ids.push(typeId);
    typesByStation.set(stationId, ids);
  }
  for (const [stationId, ids] of typesByStation) invalidateHubPrices(stationId, ids);
}

export interface RegionCompetition {
  competitors: CompetingOrder[];
  fetchedAt: number;
  truncated: boolean;
}

export async function loadRegionCompetition(
  regionId: number,
  typeId: number
): Promise<RegionCompetition> {
  const { orders, truncated, fetchedAt } = await getOrderBook(regionId, typeId);
  const competitors: CompetingOrder[] = orders.map((o) => ({
    orderId: o.order_id,
    price: o.price,
    locationId: o.location_id,
    systemId: o.system_id,
    volumeRemain: o.volume_remain,
    isBuyOrder: o.is_buy_order,
    range: o.range,
    minVolume: o.min_volume,
  }));
  return { competitors, fetchedAt, truncated };
}

export interface StructureCompetition {
  competitors: StructureCompetitor[];
  truncated: boolean;
}

export async function loadStructureCompetition(
  characterId: number,
  structureId: number
): Promise<StructureCompetition | null> {
  const book = await loadStructureBook(characterId, structureId);
  if (book.status !== 'ok') return null;
  const competitors: StructureCompetitor[] = book.orders.map((o) => ({
    orderId: o.order_id,
    typeId: o.type_id,
    price: o.price,
    locationId: o.location_id,
    systemId: 0,
    volumeRemain: o.volume_remain,
    isBuyOrder: o.is_buy_order,
  }));
  return { competitors, truncated: book.truncated };
}
