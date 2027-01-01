import {
  conditionalPagedFetch,
  loadPaginatedWithCache,
  readCachedEntries,
  STALE_AFTER,
  writeCached,
} from '@/esi/cache';
import { EsiError, isCredentialFailure } from '@/esi/client';
import { getStructureMarketOrders, type StructureMarketOrder } from '@/esi/endpoints';
import { HOUR_MS } from '@/lib/age';
import { ORDER_BOOK_TTL_MS } from './orderBook';

const MAX_BOOK_AGE_MS = HOUR_MS;

export type StructureBook =
  | { status: 'ok'; orders: StructureMarketOrder[]; truncated: boolean; fetchedAt: number }
  | { status: 'refused' | 'failed' };

function bookKey(structureId: number): string {
  return `structure-market:${structureId}`;
}

function refusedKey(structureId: number): string {
  return `${bookKey(structureId)}:refused`;
}

async function isRefusalRemembered(characterId: number, structureId: number): Promise<boolean> {
  const key = refusedKey(structureId);
  const row = (await readCachedEntries<boolean>(characterId, [key])).get(key);
  return row?.value === true && Date.now() - row.fetchedAt < STALE_AFTER.static;
}

export async function forgetStructureRefusals(
  characterId: number,
  structureIds: readonly number[]
): Promise<void> {
  await Promise.all(
    structureIds.map((id) => writeCached(characterId, refusedKey(id), false, Date.now()))
  );
}

export async function loadStructureBook(
  characterId: number,
  structureId: number
): Promise<StructureBook> {
  if (await isRefusalRemembered(characterId, structureId)) return { status: 'refused' };
  let refused = false;
  const { fetchLive, conditional } = conditionalPagedFetch(async (options) => {
    try {
      return await getStructureMarketOrders(characterId, structureId, options);
    } catch (error) {
      if (
        error instanceof EsiError &&
        (error.status === 403 || error.status === 404) &&
        !isCredentialFailure(error)
      ) {
        refused = true;
        await writeCached(characterId, refusedKey(structureId), true, Date.now());
      }
      throw error;
    }
  });
  const result = await loadPaginatedWithCache<StructureMarketOrder>(
    characterId,
    bookKey(structureId),
    fetchLive,
    {
      conditional,
      staleAfterMs: ORDER_BOOK_TTL_MS,
      detectAuthFailure: isCredentialFailure,
    }
  );
  if (refused) return { status: 'refused' };
  if (!result || Date.now() - result.fetchedAt.getTime() > MAX_BOOK_AGE_MS) {
    return { status: 'failed' };
  }
  return {
    status: 'ok',
    orders: result.data,
    truncated: result.truncated,
    fetchedAt: result.fetchedAt.getTime(),
  };
}
