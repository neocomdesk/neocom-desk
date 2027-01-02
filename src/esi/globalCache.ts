import { conditionalFetch, GLOBAL_CACHE_CHARACTER_ID, loadWithCache } from './cache';
import type { EsiResult } from './client';

export async function loadGlobalCached<T>(
  key: string,
  endpoint: (options: { etag?: string }) => Promise<EsiResult<T>>
) {
  const { fetchLive, conditional } = conditionalFetch(endpoint);
  const result = await loadWithCache(GLOBAL_CACHE_CHARACTER_ID, key, fetchLive, { conditional });
  if (result === null) throw new Error(`${key} unavailable`);
  return result;
}
