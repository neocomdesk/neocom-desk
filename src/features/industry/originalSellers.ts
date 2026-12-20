import type { BpcContractRow } from '@/engine/contracts/bpcSearch';
import type { RegionOrder } from '@/esi/endpoints';
import {
  fetchOrderBookAcross,
  loadGlobalMarketOverrides,
  orderBookLocationFor,
} from '@/features/market/orderBookView';
import { DEFAULT_TRADE_HUB, getTradeHub, type TradeHub } from '@/market/hubs';
import { loadMarketRegions } from '@/sde/loadMarketSde';
import { contractOfferRows, marketSellRows } from './blueprintAcquisitionSources';

export interface SellOrders {
  sell: readonly RegionOrder[];
  partial: boolean;
}

export async function loadSellOrdersEverywhere(
  blueprintTypeID: number,
  hub: TradeHub
): Promise<SellOrders | null> {
  const [regions, globalMarkets] = await Promise.all([
    loadMarketRegions(),
    loadGlobalMarketOverrides(),
  ]);
  const fetched = await fetchOrderBookAcross(
    blueprintTypeID,
    regions.map((region) => region.id),
    orderBookLocationFor('region', null, hub, globalMarkets)
  );
  if (fetched.status !== 'fetched') return null;
  return {
    sell: fetched.result.orders.filter((order) => !order.is_buy_order),
    partial: (fetched.failedRegionIds?.length ?? 0) > 0,
  };
}

export function cheapestOriginalPrice(
  orders: SellOrders | null,
  originals: readonly BpcContractRow[],
  blueprintTypeID: number,
  hubStationId: number
): number | null {
  if (orders === null) return null;
  const contracts = contractOfferRows({
    copies: [],
    originals: originals.filter((row) => !row.requestedPlex),
    blueprintTypeID,
    regionId: null,
  }).filter((row) => row.pickable && !row.isStartingBid);
  const prices = [
    ...marketSellRows(orders.sell, hubStationId).map((row) => row.price),
    ...contracts.map((row) => row.price),
  ];
  return prices.length === 0 ? null : Math.min(...prices);
}

export function cheapestCopyPerRun(
  rows: readonly BpcContractRow[],
  t2BlueprintTypeID: number,
  hubId: TradeHub['id'],
  t1ByT2: ReadonlyMap<number, number> | null
): number | null {
  const t1 = t1ByT2?.get(t2BlueprintTypeID);
  if (t1 === undefined) return null;
  const perRun = contractOfferRows({
    copies: rows.filter((row) => !row.requestedPlex),
    originals: [],
    blueprintTypeID: t1,
    regionId: (getTradeHub(hubId) ?? DEFAULT_TRADE_HUB).regionId,
  }).flatMap((row) =>
    row.pickable && !row.isStartingBid && row.iskPerRun !== null ? [row.iskPerRun] : []
  );
  return perRun.length === 0 ? null : Math.min(...perRun);
}
