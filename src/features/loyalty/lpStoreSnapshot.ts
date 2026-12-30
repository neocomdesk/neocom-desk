import { loadWithCache, GLOBAL_CACHE_CHARACTER_ID } from '@/esi/cache';
import type { R2Snapshot, R2SnapshotRead } from '@/features/contractSearch/r2Snapshot';
import { R2_SNAPSHOT_ORIGIN, fetchJson } from '@/features/contractSearch/r2OfferSnapshot';
import type { LoyaltyStoreOffer } from '@/esi/endpoints';
import { HOUR_MS } from '@/lib/age';

export type LpSnapshotOffer = [number, number, number, number, number, [number, number][]];

export interface LpSnapshotStore {
  corporationId: number;
  systemIds: number[];
  offers: LpSnapshotOffer[];
}

export interface NearestStation {
  systemId: number;
  jumps: number;
}

export function nearestStation(
  systemIds: readonly number[],
  jumps: ReadonlyMap<number, number> | null
): NearestStation | null {
  if (jumps === null) return null;
  let best: NearestStation | null = null;
  for (const systemId of systemIds) {
    const count = jumps.get(systemId);
    if (count !== undefined && (best === null || count < best.jumps)) {
      best = { systemId, jumps: count };
    }
  }
  return best;
}

export function toStoreOffer(offer: LpSnapshotOffer): LoyaltyStoreOffer {
  const [offer_id, type_id, quantity, isk_cost, lp_cost, required] = offer;
  return {
    offer_id,
    type_id,
    quantity,
    isk_cost,
    lp_cost,
    required_items: required.map(([requiredType, requiredQuantity]) => ({
      type_id: requiredType,
      quantity: requiredQuantity,
    })),
  };
}

const SNAPSHOT_URL = `${R2_SNAPSHOT_ORIGIN}/lp-store-offers/snapshot.json`;
const CACHE_KEY = 'lpStoreOffersR2';
const STALE_AFTER_MS = 12 * HOUR_MS;

function isStoreRow(value: unknown): value is LpSnapshotStore {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.corporationId === 'number' &&
    Array.isArray(row.systemIds) &&
    Array.isArray(row.offers)
  );
}

export function parseLpStoreSnapshot(raw: unknown): R2Snapshot<LpSnapshotStore> | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { lastSyncedAt, rows } = raw as Record<string, unknown>;
  if (typeof lastSyncedAt !== 'number' || !(lastSyncedAt > 0)) return null;
  if (!Array.isArray(rows) || !rows.every(isStoreRow)) return null;
  return { rows, lastSyncedAt };
}

async function fetchSnapshot(): Promise<R2Snapshot<LpSnapshotStore> | null> {
  try {
    return parseLpStoreSnapshot(await fetchJson(SNAPSHOT_URL));
  } catch {
    return null;
  }
}

export async function loadLpStoreSnapshot(): Promise<R2SnapshotRead<LpSnapshotStore>> {
  const cached = await loadWithCache(GLOBAL_CACHE_CHARACTER_ID, CACHE_KEY, fetchSnapshot, {
    staleAfterMs: STALE_AFTER_MS,
    allowStaleServe: true,
  });
  const lapsed = cached !== null && cached.fetchedAt.getTime() + STALE_AFTER_MS <= Date.now();
  return { cached, revalidating: lapsed && !cached.fromCache };
}

export interface LpRequiredUse {
  corporationId: number;
  offerId: number;
  productTypeId: number;
  quantity: number;
}

export function offersRequiring(rows: readonly LpSnapshotStore[], typeId: number): LpRequiredUse[] {
  return rows.flatMap(({ corporationId, offers }) =>
    offers.flatMap(([offerId, productTypeId, , , , required]) => {
      const need = required.find(([requiredType]) => requiredType === typeId);
      return need ? [{ corporationId, offerId, productTypeId, quantity: need[1] }] : [];
    })
  );
}

export interface LpRequiredProduct {
  productTypeId: number;
  quantity: number;
  stores: { corporationId: number; offerId: number }[];
}

export function groupByProduct(uses: readonly LpRequiredUse[]): LpRequiredProduct[] {
  const products = new Map<string, LpRequiredProduct>();
  for (const { productTypeId, quantity, corporationId, offerId } of uses) {
    const key = `${productTypeId}:${quantity}`;
    const product = products.get(key) ?? { productTypeId, quantity, stores: [] };
    products.set(key, product);
    if (!product.stores.some((store) => store.corporationId === corporationId)) {
      product.stores.push({ corporationId, offerId });
    }
  }
  return [...products.values()];
}
