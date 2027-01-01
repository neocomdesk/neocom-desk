import { useCallback, useMemo, useState } from 'react';
import { useEndpointsGranted } from '@/app/useGrantedScopes';
import {
  pickStructures,
  type StructureCandidate,
  type StructurePlace,
  type StructureScope,
} from '@/engine/market/structureCandidates';
import type { RegionOrder } from '@/esi/endpoints';
import type { EsiEndpointId } from '@/esi/registry';
import { listCachedStructurePlaces } from '@/features/character/structures';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { loadMarketStructures } from '@/sde/loadMarketSde';
import { useAddedStructures } from './addedStructures';
import { ORDER_BOOK_FANOUT_CONCURRENCY } from './orderBook';
import { forgetStructureRefusals, loadStructureBook } from './structureBooks';

export const STRUCTURE_MARKET_ENDPOINTS: readonly EsiEndpointId[] = ['getStructureMarketOrders'];

const NO_PLACES = { visited: [], known: [] };
const NO_ORDERS: StructureOrders = { orders: [], truncated: false, fetchedAt: null };

export interface StructureOrders {
  orders: readonly RegionOrder[];
  truncated: boolean;
  fetchedAt: number | null;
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
  found: StructureOrders;
  rechecking: boolean;
  recheck: () => void;
  isInScope: (place: StructurePlace) => boolean;
}

export async function loadStructureOrders(
  characterId: number,
  typeId: number,
  candidates: readonly StructureCandidate[]
): Promise<{ checked: CheckedStructure[]; found: StructureOrders }> {
  const orders: RegionOrder[] = [];
  const results = new Map<number, CheckedStructure>();
  let truncated = false;
  let fetchedAt: number | null = null;
  await mapWithConcurrencyLimit(candidates, ORDER_BOOK_FANOUT_CONCURRENCY, async (candidate) => {
    const book = await loadStructureBook(characterId, candidate.id).catch(
      () => ({ status: 'failed' }) as const
    );
    if (book.status !== 'ok') {
      results.set(candidate.id, { ...candidate, result: book.status, sellCount: 0 });
      return;
    }
    const mine = book.orders.filter((order) => order.type_id === typeId);
    orders.push(...mine.map((order) => ({ ...order, system_id: candidate.systemId })));
    truncated ||= book.truncated;
    fetchedAt = Math.min(fetchedAt ?? book.fetchedAt, book.fetchedAt);
    results.set(candidate.id, {
      ...candidate,
      result: 'ok',
      sellCount: mine.filter((order) => !order.is_buy_order).length,
    });
  });
  return {
    checked: candidates.map((candidate) => results.get(candidate.id)!),
    found: { orders, truncated, fetchedAt },
  };
}

async function loadPlaces() {
  const [visited, known] = await Promise.all([
    listCachedStructurePlaces().catch(() => []),
    loadMarketStructures().catch(() => []),
  ]);
  return { visited, known };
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

  const places = useKeptLoad(
    useKeyedLoad(active ? `${characterId}|${refreshTick}` : null, loadPlaces)
  );
  const placesReady = places.status === 'ready' && addedHydrated && !waiting;
  const { candidates, skipped } = useMemo(
    () => pickStructures({ added, ...(places.data ?? NO_PLACES) }, scope),
    [added, places.data, scope]
  );

  const question = `${characterId}|${typeId}|${candidates
    .map(({ id }) => id)
    .sort((a, b) => a - b)
    .join(',')}`;
  const load = useCallback(
    () => loadStructureOrders(characterId!, typeId!, candidates),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `question` names the Character, the item and the candidate ids; a re-sorted candidate list asks the same thing.
    [question]
  );
  const latest = useKeyedLoad(
    active && placesReady ? `${question}|${refreshTick}|${recheckTick}` : null,
    load
  );
  const answer = useKeptLoad(latest, question);

  const checked = useMemo(() => answer.data?.checked ?? [], [answer.data]);
  const recheck = useCallback(() => {
    if (characterId === null) return;
    const refused = checked.filter(({ result }) => result === 'refused').map(({ id }) => id);
    void forgetStructureRefusals(characterId, refused).finally(() =>
      setRecheckTick((tick) => tick + 1)
    );
  }, [characterId, checked]);
  const isInScope = useCallback(
    (place: StructurePlace) =>
      pickStructures({ added: [place], ...NO_PLACES }, scope).candidates.length > 0,
    [scope]
  );

  const status: StructureCheckStatus = !wanted
    ? 'off'
    : !granted
      ? 'locked'
      : answer.status === 'ready'
        ? 'ready'
        : 'checking';
  const rechecking = status === 'ready' && latest.status === 'loading';
  return useMemo(
    () => ({
      status,
      checked,
      skipped,
      found: status === 'ready' ? (answer.data?.found ?? NO_ORDERS) : NO_ORDERS,
      rechecking,
      recheck,
      isInScope,
    }),
    [status, checked, skipped, answer.data, rechecking, recheck, isInScope]
  );
}
