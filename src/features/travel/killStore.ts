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

async function readRegionEntries(
  regionId: number,
  now: number,
  pastSeconds: number
): Promise<Record<string, unknown>[] | null> {
  const from = now - pastSeconds * 1000;
  const latest = await readFile(latestKillsKey(regionId));
  const latestKills = killsOf(latest);
  if (!isPlainRecord(latest) || latestKills === null) return null;
  const { completeAt, since } = latest;
  if (typeof completeAt !== 'number' || now - completeAt > KILL_STORE_STALE_MS) return null;
  if (typeof since !== 'number' || since > from) return null;

  const dates: string[] = [];
  if (now - from > LATEST_KILLS_COVER_MS) {
    for (let date = utcDay(from); date <= utcDay(now); date = shiftUtcDate(date, 1)) {
      dates.push(date);
    }
  }
  const days = await Promise.all(
    dates.map(async (date) => {
      const body = await readFile(dayKillsKey(date, regionId));
      return body === null ? [] : killsOf(body);
    })
  );
  const byId = new Map<unknown, Record<string, unknown>>();
  for (const kills of [latestKills, ...days]) {
    if (kills === null) return null;
    for (const kill of kills) {
      if (kill.region_id === regionId && Date.parse(String(kill.killmail_time)) >= from) {
        byId.set(kill.killmail_id, kill);
      }
    }
  }
  return [...byId.values()].sort((a, b) => Number(b.killmail_id) - Number(a.killmail_id));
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

export function resetKillStoreCache(): void {
  fileCache.clear();
}
