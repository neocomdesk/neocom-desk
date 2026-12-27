import { useCallback } from 'react';
import type { RecentKill } from '@/engine/route/recentKills';
import { summarizeSystemKills, type SystemKillsSummary } from '@/engine/route/systemKills';
import { KILLS_DAY_SECONDS, type ZkillRead } from '@/lib/zkillboard';
import { useWindowedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { loadSystemRecentKills, RECENT_KILLS_TTL_MS } from '@/features/travel/routeKillsData';

export type SystemKills = SystemKillsSummary & {
  capped: boolean;
  kills: readonly RecentKill[];
  readAt: number;
};
export type SystemKillsLoad = AsyncLoad<ZkillRead<SystemKills>>;

export function useSystemKills(systemId: number): SystemKillsLoad {
  const load = useCallback(async (): Promise<ZkillRead<SystemKills>> => {
    const now = Date.now();
    const result = await loadSystemRecentKills(systemId, now, KILLS_DAY_SECONDS);
    return result.ok
      ? {
          ok: true,
          value: {
            ...summarizeSystemKills(result.kills, now),
            capped: result.capped,
            kills: result.kills,
            readAt: now,
          },
        }
      : { ok: false, reason: result.reason };
  }, [systemId]);
  return useWindowedLoad(`system-kills:${systemId}`, load, RECENT_KILLS_TTL_MS);
}
