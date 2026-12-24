import { R2_SNAPSHOT_ORIGIN } from '@/features/contractSearch/r2OfferSnapshot';
import { isPlainRecord } from '@/engine/guards';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { MINUTE_MS } from '@/lib/age';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';
import { createTtlCache } from '@/lib/ttlCache';
import {
  killIndexKey,
  type KillIndexCoverage,
  type KillIndexEntry,
  type KillIndexKind,
} from '../../../functions/src/killIndexKeys';

export const KILL_INDEX_STALE_DAYS = 7;

export interface KillIndexRead extends KillIndexCoverage {
  entry: KillIndexEntry;
}

const entryCache = createTtlCache<KillIndexRead>({ ttlMs: 10 * MINUTE_MS, max: 20 });

function isEntry(value: unknown): value is KillIndexEntry {
  return isPlainRecord(value) && Array.isArray(value.losses) && Array.isArray(value.kills);
}

export function readKillIndex(kind: KillIndexKind, id: number): Promise<KillIndexRead | null> {
  return entryCache.get(`${kind}:${id}`, async () => {
    const response = await fetchWithTimeout(`${R2_SNAPSHOT_ORIGIN}/${killIndexKey(kind, id)}`);
    if (!response.ok) return null;
    const body: unknown = await response.json();
    if (!isPlainRecord(body) || !isPlainRecord(body.entries)) return null;
    const { from, through, missing } = body;
    if (typeof from !== 'string' || typeof through !== 'string') return null;
    if (through < shiftUtcDate(utcDay(Date.now()), -KILL_INDEX_STALE_DAYS)) return null;
    const entry = body.entries[id] ?? { losses: [], kills: [] };
    if (!isEntry(entry)) return null;
    return { from, through, missing: Array.isArray(missing) ? missing : [], entry };
  });
}

export function resetKillIndexCache(): void {
  entryCache.clear();
}
