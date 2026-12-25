import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';
import { dayKillsKey, latestKillsKey } from '../../../functions/src/killStoreKeys';
import {
  KILL_STORE_STALE_MS,
  readStoredKillsBetween,
  readStoredRegionKills,
  readStoredSystemKills,
  resetKillStoreCache,
} from './killStore';

const FORGE = 10000002;
const NEIGHBOUR_IN_SHARD = 10000010;
const JITA = 30000142;
const PERIMETER = 30000144;
const NOW = Date.UTC(2026, 11, 24, 12);
const HOUR = 3600;
const DAY = 86400;

vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystem: async (id: number) => (id === JITA ? { id, regionId: FORGE } : null),
}));

const fetchMock = vi.fn<(url: string) => Promise<Response>>();
let files: Map<string, unknown>;

function kill(id: number, agoMs: number, systemId = JITA, regionId = FORGE) {
  return {
    killmail_id: id,
    killmail_time: new Date(NOW - agoMs).toISOString(),
    solar_system_id: systemId,
    region_id: regionId,
    victim: { ship_type_id: 587 },
    attackers: [],
    zkb: { hash: `h${id}` },
  };
}

function latest(kills: unknown[], over: Record<string, unknown> = {}) {
  files.set(latestKillsKey(FORGE), {
    completeAt: NOW - 10 * MINUTE_MS,
    since: NOW - 48 * HOUR_MS,
    kills,
    ...over,
  });
}

beforeEach(() => {
  files = new Map();
  resetKillStoreCache();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    const file = files.get(url.replace('https://data.neocomdesk.com/', ''));
    return file === undefined ? new Response('', { status: 404 }) : Response.json(file);
  });
  vi.stubGlobal('fetch', fetchMock);
});

describe('readStoredRegionKills', () => {
  it("reads the last hour from the region's latest file alone", async () => {
    latest([
      kill(3, 5 * MINUTE_MS),
      kill(2, 20 * MINUTE_MS, PERIMETER),
      kill(1, 2 * HOUR_MS),
      kill(4, MINUTE_MS, 30000001, NEIGHBOUR_IN_SHARD),
    ]);
    const result = await readStoredRegionKills(FORGE, NOW, HOUR);
    expect(result).toMatchObject({ ok: true, capped: false });
    const bySystem = result?.ok ? result.bySystem : new Map();
    expect([...bySystem.keys()].sort()).toEqual([JITA, PERIMETER]);
    expect(bySystem.get(JITA)?.map((k: { killmailId: number }) => k.killmailId)).toEqual([3]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('adds both UTC days for the last 24 hours, counting a kill once', async () => {
    latest([kill(9, 5 * MINUTE_MS)]);
    files.set(dayKillsKey('2026-12-24', FORGE), {
      kills: [kill(9, 5 * MINUTE_MS), kill(8, 8 * HOUR_MS)],
    });
    files.set(dayKillsKey('2026-12-23', FORGE), {
      kills: [kill(7, 20 * HOUR_MS), kill(6, 30 * HOUR_MS)],
    });
    const result = await readStoredRegionKills(FORGE, NOW, DAY);
    const kills = result?.ok ? result.bySystem.get(JITA) : [];
    expect(kills?.map((k) => k.killmailId)).toEqual([9, 8, 7]);
  });

  it('reads a day file that does not exist as a day without kills', async () => {
    latest([kill(9, 5 * MINUTE_MS)]);
    const result = await readStoredRegionKills(FORGE, NOW, DAY);
    expect(result?.ok && result.bySystem.get(JITA)?.length).toBe(1);
  });

  it.each([
    ['is too old', { completeAt: NOW - KILL_STORE_STALE_MS - 1 }],
    ['does not go back far enough', { since: NOW - 30 * MINUTE_MS }],
    ['has never caught up', { completeAt: null, since: null }],
    ['is malformed', { kills: 'nope' }],
  ])('leaves it to zKillboard when the copy %s', async (_, over) => {
    latest([kill(1, MINUTE_MS)], over);
    expect(await readStoredRegionKills(FORGE, NOW, HOUR)).toBeNull();
  });

  it('leaves it to zKillboard when a file is missing or fails', async () => {
    expect(await readStoredRegionKills(FORGE, NOW, HOUR)).toBeNull();
    latest([]);
    resetKillStoreCache();
    fetchMock.mockImplementation(async (url) =>
      url.includes('/days/')
        ? new Response('', { status: 500 })
        : Response.json(files.get(latestKillsKey(FORGE)))
    );
    expect(await readStoredRegionKills(FORGE, NOW, DAY)).toBeNull();
  });

  it('leaves windows over a day to zKillboard', async () => {
    latest([kill(1, MINUTE_MS)]);
    expect(await readStoredRegionKills(FORGE, NOW, 2 * DAY)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('readStoredSystemKills', () => {
  it("keeps the system's own kills from its region", async () => {
    latest([kill(3, 5 * MINUTE_MS), kill(2, 20 * MINUTE_MS, PERIMETER)]);
    const result = await readStoredSystemKills(JITA, NOW, HOUR);
    expect(result?.ok && result.kills.map((k) => k.killmailId)).toEqual([3]);
  });

  it('leaves a system it cannot place to zKillboard', async () => {
    expect(await readStoredSystemKills(1, NOW, HOUR)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('readStoredKillsBetween', () => {
  const system = { id: JITA, regionId: FORGE };
  const ids = (read: { kills: { killmailId: number }[] } | null) =>
    read?.kills.map((k) => k.killmailId);

  it('reads an old fight from its day files alone', async () => {
    files.set(dayKillsKey('2026-12-22', FORGE), {
      kills: [
        kill(5, 45 * HOUR_MS),
        kill(4, 46 * HOUR_MS, PERIMETER),
        kill(3, 47 * HOUR_MS),
        kill(2, 49 * HOUR_MS),
      ],
    });
    const from = NOW - 48 * HOUR_MS;
    expect(ids(await readStoredKillsBetween(system, from, NOW - 42 * HOUR_MS, NOW))).toEqual([
      5, 3,
    ]);
    expect(fetchMock.mock.calls.some(([url]) => url.includes('latest'))).toBe(false);
  });

  it('adds the latest file for a fight that may still be going', async () => {
    latest([kill(9, 5 * MINUTE_MS)]);
    files.set(dayKillsKey('2026-12-24', FORGE), { kills: [kill(8, 30 * MINUTE_MS)] });
    const from = NOW - HOUR_MS;
    expect(ids(await readStoredKillsBetween(system, from, NOW + HOUR_MS, NOW))).toEqual([9, 8]);
    latest([], { since: NOW - 10 * MINUTE_MS });
    resetKillStoreCache();
    expect(await readStoredKillsBetween(system, from, NOW + HOUR_MS, NOW)).toBeNull();
    latest([], { completeAt: NOW - KILL_STORE_STALE_MS - 1 });
    resetKillStoreCache();
    expect(await readStoredKillsBetween(system, from, NOW + HOUR_MS, NOW)).toBeNull();
  });

  it('is null when a past day it needs was never stored, so the caller asks elsewhere', async () => {
    files.set(dayKillsKey('2026-12-22', FORGE), { kills: [kill(3, 47 * HOUR_MS)] });
    const from = NOW - 62 * HOUR_MS;
    expect(await readStoredKillsBetween(system, from, NOW - 42 * HOUR_MS, NOW)).toBeNull();
  });
});
