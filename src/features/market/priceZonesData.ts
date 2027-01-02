import { isSellableStack } from '@/engine/market/sellableStack';
import { db } from '@/db';
import type { CharacterAsset } from '@/esi/endpoints';
import { EsiError } from '@/esi/errors';
import { ownedAnywhere } from '@/engine/market/appraisalOwned';
import {
  PRICE_ZONE_ITEM_LIMIT,
  readPriceZone,
  selectZoneTypes,
  type PriceZoneReading,
} from '@/engine/market/priceZones';
import { loadCharacterAssets } from '@/features/assets/assets';
import { getHubPrices } from '@/market/prices';
import type { TradeHub } from '@/market/hubs';
import { loadMarketTypes } from '@/sde/loadMarketSde';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { loadPriceHistory } from './priceHistory';
import { DAILY_HISTORY_STALE_MS } from './priceVsMedian';

export interface PriceZoneItem {
  typeId: number;
  name: string;
  pinned: boolean;
  held: number;
  reading: PriceZoneReading | null;
}

export interface PriceZoneItems {
  items: PriceZoneItem[];
  assetsRead: boolean;
}

async function sellableQuantities(
  characterId: number,
  tradable: ReadonlyMap<number, string>
): Promise<Map<number, number> | null> {
  let assets: CharacterAsset[];
  try {
    const { cached } = await loadCharacterAssets(characterId);
    if (!cached) return null;
    assets = cached.data;
  } catch {
    return null;
  }
  const loose = assets.map((asset) => (isSellableStack(asset) ? asset : { ...asset, quantity: 0 }));
  return new Map(
    [...ownedAnywhere([loose])].filter(([typeId, qty]) => qty > 0 && tradable.has(typeId))
  );
}

async function byHoldingValue(
  hub: TradeHub,
  held: ReadonlyMap<number, number>,
  needed: boolean
): Promise<{ typeId: number; value: number }[]> {
  const prices = needed ? await getHubPrices(hub, [...held.keys()]).catch(() => null) : null;
  return [...held].map(([typeId, qty]) => ({
    typeId,
    value: qty * (prices?.get(typeId)?.sellMin ?? 0),
  }));
}

export async function loadPriceZoneItems(
  characterId: number,
  hub: TradeHub,
  nowMs: number = Date.now()
): Promise<PriceZoneItems> {
  const [record, types] = await Promise.all([
    db.quickbars.get(String(characterId)),
    loadMarketTypes(),
  ]);
  const names = new Map(types.map((type) => [type.typeId, type.name]));
  const pinned = (record?.items ?? []).map((item) => item.typeId).filter((id) => names.has(id));
  const held = await sellableQuantities(characterId, names);
  const overLimit = new Set([...pinned, ...(held?.keys() ?? [])]).size > PRICE_ZONE_ITEM_LIMIT;
  const owned = await byHoldingValue(hub, held ?? new Map(), overLimit);
  const { typeIds } = selectZoneTypes(pinned, owned);

  const pinnedIds = new Set(pinned);
  const items: PriceZoneItem[] = [];
  let failed = 0;
  await mapWithConcurrencyLimit(typeIds, ESI_FANOUT_CONCURRENCY, async (typeId) => {
    let reading: PriceZoneReading | null = null;
    try {
      const { points } = await loadPriceHistory(hub.regionId, typeId, {
        staleAfterMs: DAILY_HISTORY_STALE_MS,
      });
      reading = readPriceZone(points, nowMs);
    } catch (err) {
      if (!(err instanceof EsiError && err.status === 400)) failed += 1;
    }
    items.push({
      typeId,
      name: names.get(typeId)!,
      pinned: pinnedIds.has(typeId),
      held: held?.get(typeId) ?? 0,
      reading,
    });
  });
  if (failed > 0 && failed === typeIds.length) throw new Error('Price history unavailable');
  return { items, assetsRead: held !== null };
}
