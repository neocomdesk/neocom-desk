import { isFiniteNumber } from '@/engine/guards';
import { spaceOfSystem } from '@/engine/pilotList/grouping';
import type { KillRecord } from '@/engine/pilotList/killActivity';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { chunk } from '@/lib/chunk';
import { createTtlCache } from '@/lib/ttlCache';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { KILL_SUMMARY_WIDTH, killSummaryKey } from '../../../functions/src/killIndexKeys';
import { fetchKillFile } from './killIndex';

export interface DailyKills {
  kills: KillRecord[];
  lossTimesMs: number[];
  throughMs: number;
}

const summaryCache = createTtlCache<DailyKills>({ ttlMs: 10 * MINUTE_MS, max: 400 });

const isNumbers = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every(isFiniteNumber);

const midday = (day: number): number => (day + 0.5) * DAY_MS;

export function readDailyKills(characterId: number): Promise<DailyKills | null> {
  return summaryCache.get(String(characterId), async () => {
    const [file, systems] = await Promise.all([
      fetchKillFile(killSummaryKey(characterId)),
      loadSolarSystemsById(),
    ]);
    if (systems === null || file === null) return null;
    const entry = file.entries[characterId] ?? [[], []];
    if (!Array.isArray(entry) || !isNumbers(entry[0]) || !isNumbers(entry[1])) return null;
    const kills = chunk(entry[0], KILL_SUMMARY_WIDTH).flatMap(
      ([day, systemId, ship, attackerCount, count]): KillRecord[] =>
        new Array<KillRecord>(count).fill({
          timeMs: midday(day),
          space: spaceOfSystem(systems.get(systemId) ?? null),
          systemId,
          victimShipTypeId: null,
          ownShipTypeId: ship || null,
          attackerCount,
        })
    );
    return {
      kills: kills.sort((a, b) => b.timeMs - a.timeMs),
      lossTimesMs: entry[1].map(midday),
      throughMs: Date.parse(file.through) + DAY_MS,
    };
  });
}

export function resetDailyKillsCache(): void {
  summaryCache.clear();
}
