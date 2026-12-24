import {
  KILLS_DAY_SECONDS,
  parseRegionKills,
  parseSystemKills,
  type RegionRecentKillsResult,
  type SystemRecentKillsResult,
} from '@/lib/zkillboard';
import { R2_SNAPSHOT_ORIGIN } from '@/features/contractSearch/r2OfferSnapshot';
import { MINUTE_MS } from '@/lib/age';
import { isPlainRecord } from '@/engine/guards';
import type { RecentKill } from '@/engine/route/recentKills';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';
import { createTtlCache } from '@/lib/ttlCache';
import { lookupSolarSystem } from '@/sde/solarSystems';
import {
  LATEST_KILLS_COVER_MS,
  dayKillsKey,
  latestKillsKey,
} from '../../../functions/src/killStoreKeys';

export const KILL_STORE_STALE_MS = 30 * MINUTE_MS;

const fileCache = createTtlCache<{ body: unknown }>({ ttlMs: MINUTE_MS, max: 40 });

async function readFile(key: string): Promise<unknown | null> {
  const file = await fileCache.get(key, async () => {
    const response = await fetchWithTimeout(`${R2_SNAPSHOT_ORIGIN}/${key}`);
    if (response.status === 404) return { body: null };
    if (!response.ok) throw new Error(`${key}: ${response.status}`);
    return { body: await response.json() };
  });
  if (file === null) throw new Error(`${key}: unreadable`);
  return file.body;
}

function killsOf(body: unknown): Record<string, unknown>[] | null {
  return isPlainRecord(body) && Array.isArray(body.kills) ? body.kills.filter(isPlainRecord) : null;
}

async function readLatest(
  regionId: number,
  now: number
): Promise<{
  completeAt: number;
  since: number | null;
  kills: Record<string, unknown>[];
} | null> {
  const body = await readFile(latestKillsKey(regionId));
  const kills = killsOf(body);
  if (!isPlainRecord(body) || kills === null) return null;
  const { completeAt, since } = body;
  if (typeof completeAt !== 'number' || now - completeAt > KILL_STORE_STALE_MS) return null;
  return { completeAt, since: typeof since === 'number' ? since : null, kills };
}

function readDays(
  regionId: number,
  from: number,
  to: number,
  mayBeMissing: (date: string) => boolean = () => true
): Promise<(Record<string, unknown>[] | null)[]> {
  const dates: string[] = [];
  for (let date = utcDay(from); date <= utcDay(to); date = shiftUtcDate(date, 1)) dates.push(date);
  return Promise.all(
    dates.map(async (date) => {
      const body = await readFile(dayKillsKey(date, regionId));
      if (body === null) return mayBeMissing(date) ? [] : null;
      return killsOf(body);
    })
  );
}

function mergeKills(
  lists: readonly (Record<string, unknown>[] | null)[],
  keep: (kill: Record<string, unknown>) => boolean
): Record<string, unknown>[] | null {
  const byId = new Map<unknown, Record<string, unknown>>();
  for (const kills of lists) {
    if (kills === null) return null;
    for (const kill of kills) if (keep(kill)) byId.set(kill.killmail_id, kill);
  }
  return [...byId.values()].sort((a, b) => Number(b.killmail_id) - Number(a.killmail_id));
}

const timeOf = (kill: Record<string, unknown>) => Date.parse(String(kill.killmail_time));

async function readRegionEntries(
  regionId: number,
  now: number,
  pastSeconds: number
): Promise<Record<string, unknown>[] | null> {
  const from = now - pastSeconds * 1000;
  const latest = await readLatest(regionId, now);
  if (latest === null || latest.since === null || latest.since > from) return null;
  const days = now - from > LATEST_KILLS_COVER_MS ? await readDays(regionId, from, now) : [];
  return mergeKills(
    [latest.kills, ...days],
    (kill) => kill.region_id === regionId && timeOf(kill) >= from
  );
}

async function storedEntries(
  regionId: number,
  now: number,
  pastSeconds: number
): Promise<Record<string, unknown>[] | null> {
  if (pastSeconds > KILLS_DAY_SECONDS) return null;
  return readRegionEntries(regionId, now, pastSeconds).catch(() => null);
}

export async function readStoredRegionKills(
  regionId: number,
  now: number,
  pastSeconds: number
): Promise<RegionRecentKillsResult | null> {
  const entries = await storedEntries(regionId, now, pastSeconds);
  return entries && { ok: true, bySystem: parseRegionKills(entries), capped: false };
}

export async function readStoredSystemKills(
  systemId: number,
  now: number,
  pastSeconds: number
): Promise<SystemRecentKillsResult | null> {
  const system = await lookupSolarSystem(systemId).catch(() => null);
  if (!system) return null;
  const entries = await storedEntries(system.regionId, now, pastSeconds);
  return (
    entries && {
      ok: true,
      kills: parseSystemKills(entries.filter((entry) => entry.solar_system_id === systemId)),
      capped: false,
    }
  );
}

export async function readStoredKillsBetween(
  system: { id: number; regionId: number },
  from: number,
  to: number,
  now: number
): Promise<{ kills: RecentKill[]; readAt: number } | null> {
  try {
    const latestFrom = Math.max(from, now - LATEST_KILLS_COVER_MS);
    const [latest, days] = await Promise.all([
      to > latestFrom ? readLatest(system.regionId, now) : undefined,
      readDays(system.regionId, from, Math.min(to, now), (date) => date === utcDay(now)),
    ]);
    if (latest === null) return null;
    if (latest && (latest.since === null || latest.since > latestFrom)) return null;
    const entries = mergeKills([latest?.kills ?? [], ...days], (kill) => {
      const time = timeOf(kill);
      return kill.solar_system_id === system.id && time >= from && time <= to;
    });
    return entries && { kills: parseSystemKills(entries), readAt: latest?.completeAt ?? now };
  } catch {
    return null;
  }
}

export function resetKillStoreCache(): void {
  fileCache.clear();
}
