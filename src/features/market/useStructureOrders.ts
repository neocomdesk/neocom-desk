import { useCallback, useMemo, useState } from 'react';
import { useEndpointsGranted } from '@/app/useGrantedScopes';
import {
  inStructureScope,
  pickStructures,
  type StructureCandidate,
  type StructurePlace,
  type StructureScope,
} from '@/engine/market/structureCandidates';
import { db } from '@/db';
import type { RegionOrder } from '@/esi/endpoints';
import type { EsiEndpointId } from '@/esi/registry';
import { UPWELL_STRUCTURE_ID_FLOOR } from '@/esi/locationIds';
import { listCachedStructurePlaces, loadStructureSummary } from '@/features/character/structures';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { loadMarketStructures } from '@/sde/loadMarketSde';
import { useAddedStructures } from './addedStructures';
import { ORDER_BOOK_FANOUT_CONCURRENCY } from './orderBook';
import { forgetStructureRefusals, loadStructureBook, type StructureBook } from './structureBooks';

export const STRUCTURE_MARKET_ENDPOINTS: readonly EsiEndpointId[] = ['getStructureMarketOrders'];

const NO_PLACES = { visited: [], known: [] };
const NO_BOOKS: StructureBooks = new Map();

type StructureBooks = ReadonlyMap<number, StructureBook>;

export interface StructureOrders {
  orders: readonly RegionOrder[];
  truncated: boolean;
  fetchedAt: number;
}

export interface CheckedStructure extends StructureCandidate {
  result: 'ok' | 'refused' | 'failed';
  sellCount: number;
}

export type StructureCheckStatus = 'off' | 'locked' | 'checking' | 'ready';

export interface StructureCheck {
  status: StructureCheckStatus;
  checked: readonly CheckedStructure[];
  skipped: number;
  found: StructureOrders | null;
  rechecking: boolean;
  recheck: () => void;
  isInScope: (place: StructurePlace) => boolean;
}

export async function loadStructureBooks(
  characterId: number,
  structureIds: readonly number[]
): Promise<StructureBooks> {
  const books = new Map<number, StructureBook>();
  await mapWithConcurrencyLimit(structureIds, ORDER_BOOK_FANOUT_CONCURRENCY, async (id) => {
    books.set(id, await loadStructureBook(characterId, id));
  });
  return books;
}

export function summarizeStructureBooks(
  candidates: readonly StructureCandidate[],
  books: StructureBooks,
  typeId: number | null
): { checked: CheckedStructure[]; found: StructureOrders | null } {
  const checked: CheckedStructure[] = [];
  const orders: RegionOrder[] = [];
  const read: Extract<StructureBook, { status: 'ok' }>[] = [];
  for (const candidate of candidates) {
    const book = books.get(candidate.id);
    if (book === undefined) continue;
    if (book.status !== 'ok') {
      checked.push({ ...candidate, result: book.status, sellCount: 0 });
      continue;
    }
    const mine = book.orders.filter((order) => order.type_id === typeId);
    read.push(book);
    orders.push(...mine.map((order) => ({ ...order, system_id: candidate.systemId })));
    checked.push({
      ...candidate,
      result: 'ok',
      sellCount: mine.filter((order) => !order.is_buy_order).length,
    });
  }
  return {
    checked,
    found:
      read.length === 0
        ? null
        : {
            orders,
            truncated: read.some((book) => book.truncated),
            fetchedAt: Math.min(...read.map((book) => book.fetchedAt)),
          },
  };
}

async function resolvePinnedStructures(characterId: number): Promise<void> {
  const pins = await db.stationPins.where('characterId').equals(characterId).toArray();
  const ids = pins.map((pin) => pin.locationId).filter((id) => id >= UPWELL_STRUCTURE_ID_FLOOR);
  await mapWithConcurrencyLimit([...new Set(ids)], ESI_FANOUT_CONCURRENCY, async (id) => {
    await loadStructureSummary(characterId, id).catch(() => null);
  });
}

async function loadPlaces(characterId: number) {
  const visited = resolvePinnedStructures(characterId)
    .then(listCachedStructurePlaces)
    .catch(() => []);
  const known = loadMarketStructures().catch(() => []);
  return { visited: await visited, known: await known };
}

export function useStructureOrders({
  characterId,
  typeId,
  enabled,
  waiting,
  scope,
  refreshTick,
}: {
  characterId: number | null;
  typeId: number | null;
  enabled: boolean;
  waiting: boolean;
  scope: StructureScope;
  refreshTick: number;
}): StructureCheck {
  const granted = useEndpointsGranted(STRUCTURE_MARKET_ENDPOINTS);
  const added = useAddedStructures((state) => state.value);
  const addedHydrated = useHydratedStore(useAddedStructures);
  const [recheckTick, setRecheckTick] = useState(0);
  const wanted = enabled && characterId !== null && typeId !== null && granted !== undefined;
  const active = wanted && granted;

  const loadOwnPlaces = useCallback(() => loadPlaces(characterId!), [characterId]);
  const places = useKeptLoad(
    useKeyedLoad(active ? `${characterId}|${refreshTick}` : null, loadOwnPlaces),
    String(characterId)
  );
  const placesReady = places.status === 'ready' && addedHydrated && !waiting;
  const { candidates, skipped } = useMemo(
    () => pickStructures({ added, ...(places.data ?? NO_PLACES) }, scope),
    [added, places.data, scope]
  );

  const idsKey = candidates
    .map(({ id }) => id)
    .sort((a, b) => a - b)
    .join(',');
  const load = useCallback(
    () => loadStructureBooks(characterId!, idsKey === '' ? [] : idsKey.split(',').map(Number)),
    [characterId, idsKey]
  );
  const latest = useKeyedLoad(
    active && placesReady
      ? `${characterId}|${idsKey}|${typeId}|${refreshTick}|${recheckTick}`
      : null,
    load
  );
  const books = useKeptLoad(latest, String(characterId)).data;
  const settled =
    active && placesReady && books !== undefined && candidates.every(({ id }) => books.has(id));

  const { checked, found } = useMemo(
    () => summarizeStructureBooks(active ? candidates : [], books ?? NO_BOOKS, typeId),
    [active, candidates, books, typeId]
  );
  const recheck = useCallback(() => {
    if (characterId === null) return;
    const refused = checked.filter(({ result }) => result === 'refused').map(({ id }) => id);
    void forgetStructureRefusals(characterId, refused).finally(() =>
      setRecheckTick((tick) => tick + 1)
    );
  }, [characterId, checked]);
  const isInScope = useCallback(
    (place: StructurePlace) => inStructureScope(place.systemId, scope),
    [scope]
  );

  const status: StructureCheckStatus = !wanted
    ? 'off'
    : !granted
      ? 'locked'
      : settled
        ? 'ready'
        : 'checking';
  const rechecking = status === 'ready' && latest.status === 'loading';
  return useMemo(
    () => ({ status, checked, skipped, found, rechecking, recheck, isInScope }),
    [status, checked, skipped, found, rechecking, recheck, isInScope]
  );
}
