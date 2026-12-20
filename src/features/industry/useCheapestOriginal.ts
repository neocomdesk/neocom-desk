import { useCallback } from 'react';
import { loadPublicBpcContracts } from '@/features/bpcContracts/syncedContracts';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import type { TradeHub } from '@/market/hubs';
import { cheapestOriginalPrice, loadSellOrdersEverywhere } from './originalSellers';

export function useCheapestOriginal(
  blueprintTypeID: number | null,
  hub: TradeHub
): AsyncLoad<number | null> {
  const load = useCallback(async () => {
    if (blueprintTypeID === null) return null;
    const [orders, contracts] = await Promise.all([
      loadSellOrdersEverywhere(blueprintTypeID, hub),
      loadPublicBpcContracts().catch(() => null),
    ]);
    if (orders === null) throw new Error('market unavailable');
    const price = cheapestOriginalPrice(
      orders,
      contracts?.data.originals ?? [],
      blueprintTypeID,
      hub.stationId
    );
    if (price === null && (orders.partial || !contracts)) throw new Error('search incomplete');
    return price;
  }, [blueprintTypeID, hub]);
  return useKeyedLoad(blueprintTypeID === null ? null : `${blueprintTypeID}:${hub.id}`, load);
}
