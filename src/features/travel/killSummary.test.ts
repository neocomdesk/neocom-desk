import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { GANG_MIN_ATTACKERS } from '@/engine/pilotList/threatContext';
import { DAY_MS } from '@/lib/age';
import { KILL_SUMMARY_MAX_ATTACKERS } from '../../../functions/src/killIndexKeys';
import { KILL_INDEX_STALE_DAYS } from './killIndex';
import { readDailyKills, resetDailyKillsCache } from './killSummary';

vi.mock('@/sde/solarSystems', () => ({
  loadSolarSystemsById: async () => new Map([[30000142, { id: 30000142, security: 0.9 }]]),
}));

const yesterday = shiftUtcDate(utcDay(Date.now()), -1);
const day = Date.parse(yesterday) / DAY_MS;
const shard = (over: object = {}) => ({
  through: yesterday,
  entries: { '5': [[day - 3, 30000142, 0, 1, 1, day, 30000142, 587, 4, 2], [day]] },
  ...over,
});
const answer = (body: unknown, status = 200) =>
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));

beforeEach(resetDailyKillsCache);
afterEach(() => vi.unstubAllGlobals());

describe('readDailyKills', () => {
  it('unfolds the grouped kills, newest first, with the space they were in', async () => {
    answer(shard());
    const read = await readDailyKills(5);
    expect(read?.kills).toHaveLength(3);
    expect(read?.kills[0]).toEqual({
      timeMs: (day + 0.5) * DAY_MS,
      space: 'highsec',
      systemId: 30000142,
      victimShipTypeId: null,
      ownShipTypeId: 587,
      attackerCount: 4,
    });
    expect(read?.kills[2].ownShipTypeId).toBeNull();
    expect(read?.lossTimesMs).toEqual([(day + 0.5) * DAY_MS]);
    expect(read?.throughMs).toBe((day + 1) * DAY_MS);
  });

  it('reads a pilot the file does not hold as no kills and no losses', async () => {
    answer(shard());
    expect(await readDailyKills(1029)).toMatchObject({ kills: [], lossTimesMs: [] });
  });

  it('gives nothing when the file is missing, unreadable or old', async () => {
    answer({}, 404);
    expect(await readDailyKills(5)).toBeNull();
    answer(shard({ entries: { '5': [['x'], []] } }));
    expect(await readDailyKills(5)).toBeNull();
    answer(shard({ through: shiftUtcDate(yesterday, -KILL_INDEX_STALE_DAYS) }));
    expect(await readDailyKills(5)).toBeNull();
  });

  it('keeps enough attackers to tell a gang kill', () => {
    expect(KILL_SUMMARY_MAX_ATTACKERS).toBeGreaterThanOrEqual(GANG_MIN_ATTACKERS);
  });
});
