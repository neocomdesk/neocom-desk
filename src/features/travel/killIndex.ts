import { fetchJson, R2_SNAPSHOT_ORIGIN } from '@/features/contractSearch/r2OfferSnapshot';
import { isPlainRecord } from '@/engine/guards';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { MINUTE_MS } from '@/lib/age';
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

function isKillIndexStale(through: string): boolean {
  return through < shiftUtcDate(utcDay(Date.now()), -KILL_INDEX_STALE_DAYS);
}

export interface KillFile extends KillIndexCoverage {
  entries: Record<string, unknown>;
}

export async function fetchKillFile(key: string): Promise<KillFile | null> {
  const body = await fetchJson(`${R2_SNAPSHOT_ORIGIN}/${key}`);
  if (!isPlainRecord(body) || !isPlainRecord(body.entries)) return null;
  const { from, through, missing, entries } = body;
  if (typeof through !== 'string' || isKillIndexStale(through)) return null;
  return {
    from: typeof from === 'string' ? from : through,
    through,
    missing: Array.isArray(missing) ? missing : [],
    entries,
  };
}

export function readKillIndex(kind: KillIndexKind, id: number): Promise<KillIndexRead | null> {
  return entryCache.get(`${kind}:${id}`, async () => {
    const file = await fetchKillFile(killIndexKey(kind, id));
    if (file === null) return null;
    const { entries, ...coverage } = file;
    const entry = entries[id] ?? { losses: [], kills: [] };
    return isEntry(entry) ? { ...coverage, entry } : null;
  });
}

export function resetKillIndexCache(): void {
  entryCache.clear();
}
