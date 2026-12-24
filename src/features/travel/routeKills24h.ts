import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { KILLS_DAY_SECONDS } from '@/lib/zkillboard';
import { loadRecentKillsOf } from './routeKillsData';

const CONCURRENCY = 3;

export interface DayKills {
  times: number[];
  capped: boolean;
}

export async function loadRouteKills24h(
  systemIds: readonly number[],
  now: number = Date.now()
): Promise<Map<number, DayKills | null>> {
  const out = new Map<number, DayKills | null>();
  const systems = await loadSolarSystemsById().catch(() => null);
  const byRegion = new Map<number, number[]>();
  for (const systemId of new Set(systemIds)) {
    const regionId = systems?.get(systemId)?.regionId;
    if (regionId === undefined) out.set(systemId, null);
    else byRegion.set(regionId, [...(byRegion.get(regionId) ?? []), systemId]);
  }
  await mapWithConcurrencyLimit([...byRegion], CONCURRENCY, async ([regionId, ids]) => {
    const results = await loadRecentKillsOf(regionId, ids, now, KILLS_DAY_SECONDS);
    for (const [id, result] of results) {
      out.set(
        id,
        result.ok ? { times: result.kills.map((kill) => kill.time), capped: result.capped } : null
      );
    }
  });
  return out;
}
