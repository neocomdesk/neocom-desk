import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSystemStats, parseSystemStats, resetPilotStatsCache } from './zkillboard';

const DAY = Array.from({ length: 24 }, (_, hour) => hour);

function body(overrides: Record<string, unknown> = {}) {
  return {
    type: 'solarSystemID',
    id: 30000142,
    soloRatio: 42.7,
    gangRatio: 74,
    avgGangSize: 2.1,
    activepvp: {
      characters: { type: 'Characters', count: 797 },
      corporations: { type: 'Corporations', count: 399 },
      alliances: { type: 'Alliances', count: 128 },
      ships: { type: 'Ships', count: 222 },
      kills: { type: 'Total Kills', count: 1575 },
    },
    activity: { '0': DAY, '1': DAY, '6': DAY, max: 666, days: [] },
    months: {
      '202611': { year: 2026, month: 11, shipsDestroyed: 8023 },
      '202610': { year: 2026, month: 10, shipsDestroyed: 6824 },
      '202612': { year: 2026, month: 12, shipsDestroyed: 747 },
    },
    ...overrides,
  };
}

describe('parseSystemStats', () => {
  it('reads the last week, the solo share and the gang size', () => {
    expect(parseSystemStats(body())).toMatchObject({
      week: { kills: 1575, pilots: 797, corporations: 399, alliances: 128, ships: 222 },
      soloRatio: 42.7,
      avgGangSize: 2.1,
    });
  });

  it('keeps every weekday apart, Sunday first, with a missing day as zeros', () => {
    const stats = parseSystemStats(body());
    expect(stats?.weekHours).toHaveLength(7);
    expect(stats?.weekHours?.[0]).toEqual(DAY);
    expect(stats?.weekHours?.[2]).toEqual(Array(24).fill(0));
    expect(stats?.weekHours?.[6]?.[5]).toBe(5);
  });

  it('reads a day sent as an object because it has quiet hours', () => {
    const stats = parseSystemStats(body({ activity: { '1': { '0': 8, '13': 5 }, max: 8 } }));
    expect(stats?.weekHours?.[1]?.[0]).toBe(8);
    expect(stats?.weekHours?.[1]?.[13]).toBe(5);
    expect(stats?.weekHours?.[1]?.[1]).toBe(0);
  });

  it('lists the months oldest first and keeps the last twelve', () => {
    const months = Object.fromEntries(
      Array.from({ length: 15 }, (_, i) => {
        const index = 2025 * 12 + i;
        const year = Math.floor(index / 12);
        const month = (index % 12) + 1;
        return [`${year}${String(month).padStart(2, '0')}`, { year, month, shipsDestroyed: i }];
      })
    );
    const stats = parseSystemStats(body({ months }));
    expect(stats?.months).toHaveLength(12);
    expect(stats?.months[0]?.ships).toBe(3);
    expect(stats?.months.at(-1)?.ships).toBe(14);
  });

  it('keeps what it can read when a part is missing', () => {
    const stats = parseSystemStats({ type: 'solarSystemID', id: 1 });
    expect(stats).toEqual({
      week: null,
      soloRatio: null,
      avgGangSize: null,
      weekHours: null,
      months: [],
    });
  });

  it('refuses a body that is not a system', () => {
    expect(parseSystemStats([])).toBeNull();
    expect(parseSystemStats({ type: 'characterID', id: 1 })).toBeNull();
  });
});

describe('fetchSystemStats', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetPilotStatsCache();
  });

  it('asks the stats API for the system and caches the answer', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body()) } as Response)
    );
    vi.stubGlobal('fetch', fetchMock);
    const first = await fetchSystemStats(30000142);
    await fetchSystemStats(30000142);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://zkillboard.com/api/stats/solarSystemID/30000142/kills/',
      { signal: expect.any(AbortSignal) }
    );
    expect(first.ok && first.value.week?.kills).toBe(1575);
  });

  it('fails with the cause on a rate limit', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({}) } as Response)
      )
    );
    expect(await fetchSystemStats(1)).toEqual({ ok: false, reason: 'rate-limited' });
  });
});
