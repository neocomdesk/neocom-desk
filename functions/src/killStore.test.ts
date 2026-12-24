import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FIRST_RUN_FILES,
  KILL_STORE_STATE_R2_KEY,
  MAX_FILES_PER_RUN,
  updateKillStore,
  type KillStoreState,
} from './killStore.js';
import {
  DAY_KILLS_SHARDS,
  dayKillsKey,
  dayKillsShardKey,
  latestKillsKey,
} from './killStoreKeys.js';
import { FIGHTS_R2_KEY, type FightList } from './fights.js';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './timeConstants.js';

const FORGE = 10000002;
const JITA = 30000142;
const START = Date.UTC(2026, 11, 24, 12);
const HEAD = 1_000_000;

function feedFile(sequence: number, killTime: number, uploadedAt: number, npc = false) {
  return {
    killmail_id: sequence * 10,
    uploaded_at: Math.floor(uploadedAt / 1000),
    sequence_id: sequence,
    esi: {
      killmail_id: sequence * 10,
      killmail_time: new Date(killTime).toISOString().replace('.000Z', 'Z'),
      solar_system_id: JITA,
      victim: { ship_type_id: 587, character_id: 9, items: [{ item_type_id: 34 }] },
      attackers: [{ character_id: 7, security_status: 1.5, final_blow: true, damage_done: 20 }],
    },
    zkb: { hash: 'abc', locationID: 50001248, totalValue: 12.5, npc, labels: ['pvp'] },
  };
}

function world() {
  const store = new Map<string, unknown>();
  const files = new Map<number, unknown>();
  const failing = new Map<number, number>();
  const clock = { now: START };
  let head = HEAD;
  const puts: string[] = [];
  const removed: string[] = [];
  const asked: number[] = [];
  const fetchImpl = (async (url: string) => {
    if (url.endsWith('/sequence.json')) return Response.json({ sequence: head });
    const sequence = Number(/(\d+)\.json$/.exec(url)?.[1]);
    asked.push(sequence);
    const status = failing.get(sequence);
    if (status) return new Response('', { status });
    const file = files.get(sequence);
    return file ? Response.json(file) : new Response('', { status: 404 });
  }) as typeof fetch;
  return {
    store,
    files,
    failing,
    clock,
    puts,
    removed,
    asked,
    setHead: (value: number) => {
      head = value;
    },
    state: () => store.get(KILL_STORE_STATE_R2_KEY) as KillStoreState,
    ids: (key: string) =>
      (store.get(key) as { kills: { killmail_id: number }[] } | undefined)?.kills.map(
        (kill) => kill.killmail_id
      ),
    run: () =>
      updateKillStore({
        get: async (key) => store.get(key) ?? null,
        put: async (key, body) => {
          puts.push(key);
          store.set(key, JSON.parse(gunzipSync(body as Buffer).toString()));
        },
        remove: async (key) => {
          removed.push(key);
        },
        fetchImpl,
        sleepImpl: async () => {},
        now: () => clock.now,
        regionOf: (systemId) => (systemId === JITA ? FORGE : undefined),
      }),
  };
}

function seeded(over: Partial<KillStoreState> = {}) {
  const w = world();
  w.store.set(KILL_STORE_STATE_R2_KEY, {
    cursor: HEAD - 2,
    since: START - 5 * DAY_MS,
    completeAt: START - 15 * MINUTE_MS,
    recentDaysWrittenAt: START - 15 * MINUTE_MS,
    lateDaysWrittenAt: START - 15 * MINUTE_MS,
    prunedThrough: '2026-09-24',
    held: [],
    ...over,
  });
  return w;
}

const LATEST = latestKillsKey(FORGE);
const TODAY = dayKillsKey('2026-12-24', FORGE);

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('updateKillStore', () => {
  it('adds the new kills to the latest file, without the fields nothing reads', async () => {
    const w = seeded();
    w.files.set(HEAD - 1, feedFile(HEAD - 1, START - 5 * MINUTE_MS, START - 4 * MINUTE_MS));
    w.files.set(HEAD, feedFile(HEAD, START - 2 * MINUTE_MS, START - MINUTE_MS));
    await w.run();
    expect(w.store.get(LATEST)).toEqual({
      completeAt: START,
      since: START - 5 * DAY_MS,
      kills: [
        expect.objectContaining({ killmail_id: HEAD * 10 }),
        {
          killmail_id: (HEAD - 1) * 10,
          killmail_time: '2026-12-24T11:55:00Z',
          solar_system_id: JITA,
          region_id: FORGE,
          victim: { character_id: 9, ship_type_id: 587 },
          attackers: [{ character_id: 7, damage_done: 20, final_blow: true }],
          zkb: { hash: 'abc', locationID: 50001248, totalValue: 12.5 },
        },
      ],
    });
    expect(w.state().cursor).toBe(HEAD);
  });

  it('reads past the published head, which lags the feed, until a file is missing', async () => {
    const w = seeded({ cursor: HEAD });
    w.files.set(HEAD + 1, feedFile(HEAD + 1, START - MINUTE_MS, START));
    await w.run();
    expect(w.state().cursor).toBe(HEAD + 1);
    expect(w.asked).toEqual([HEAD + 1, HEAD + 2]);
  });

  it('writes the day files about once an hour, and keeps kills in the latest file meanwhile', async () => {
    const w = seeded({ cursor: HEAD - 1 });
    w.files.set(HEAD, feedFile(HEAD, START - MINUTE_MS, START));
    await w.run();
    expect(w.puts).not.toContain(TODAY);
    expect(w.ids(LATEST)).toEqual([HEAD * 10]);

    w.clock.now = START + 45 * MINUTE_MS;
    await w.run();
    expect(w.ids(TODAY)).toEqual([HEAD * 10]);
    expect(w.ids(LATEST)).toEqual([HEAD * 10]);
  });

  it('files a kill under the day it happened and drops one older than 90 days', async () => {
    const w = seeded({ recentDaysWrittenAt: 0, lateDaysWrittenAt: 0 });
    w.files.set(HEAD - 1, feedFile(HEAD - 1, START - 3 * DAY_MS, START));
    w.files.set(HEAD, feedFile(HEAD, START - 100 * DAY_MS, START));
    await w.run();
    expect(w.ids(dayKillsKey('2026-12-21', FORGE))).toEqual([(HEAD - 1) * 10]);
    expect(w.puts.filter((key) => key.includes('/days/'))).toHaveLength(1);
  });

  it('holds kills uploaded days late for one daily write, out of the latest file', async () => {
    const w = seeded({ cursor: HEAD - 1, recentDaysWrittenAt: 0 });
    w.files.set(HEAD, feedFile(HEAD, START - 3 * DAY_MS, START));
    await w.run();
    expect(w.ids(LATEST)).toEqual([]);
    expect(w.puts.filter((key) => key.includes('/days/'))).toEqual([]);

    w.clock.now = START + DAY_MS;
    await w.run();
    expect(w.ids(dayKillsKey('2026-12-21', FORGE))).toEqual([HEAD * 10]);
    expect(w.ids(LATEST)).toEqual([]);
  });

  it('keeps one copy of a kill the feed sends twice', async () => {
    const w = seeded({ recentDaysWrittenAt: 0, lateDaysWrittenAt: 0 });
    const file = feedFile(HEAD - 1, START - MINUTE_MS, START);
    w.files.set(HEAD - 1, file);
    w.files.set(HEAD, file);
    w.store.set(TODAY, { kills: [{ killmail_id: 5 }] });
    await w.run();
    expect(w.ids(TODAY)).toEqual([(HEAD - 1) * 10, 5]);
    expect(w.ids(LATEST)).toEqual([(HEAD - 1) * 10]);
  });

  it('lets a kill leave the latest file an hour after its day file was written', async () => {
    const w = seeded({ cursor: HEAD - 1 });
    w.files.set(HEAD, feedFile(HEAD, START - 10 * HOUR_MS, START));
    w.clock.now = START + HOUR_MS;
    await w.run();
    expect(w.ids(TODAY)).toEqual([HEAD * 10]);
    expect(w.ids(LATEST)).toEqual([HEAD * 10]);
    w.clock.now = START + 2 * HOUR_MS;
    await w.run();
    expect(w.ids(LATEST)).toEqual([]);
  });

  it('keeps the last two hours in the latest file whatever the day files hold', async () => {
    const w = seeded({ cursor: HEAD - 1, recentDaysWrittenAt: 0 });
    w.files.set(HEAD, feedFile(HEAD, START, START));
    await w.run();
    w.clock.now = START + 119 * MINUTE_MS;
    await w.run();
    expect(w.ids(LATEST)).toEqual([HEAD * 10]);
  });

  it('starts 20,000 files back, a part each run, and says how far it got', async () => {
    const w = world();
    const first = HEAD - FIRST_RUN_FILES + 1;
    for (let i = 0; i < MAX_FILES_PER_RUN; i += 1) {
      w.files.set(
        first + i,
        feedFile(first + i, START - DAY_MS + i * 1000, START - DAY_MS + i * 1000)
      );
    }
    await w.run();
    expect(w.state().cursor).toBe(HEAD - FIRST_RUN_FILES + MAX_FILES_PER_RUN);
    expect(w.state().since).toBe(START - DAY_MS);
    expect(w.state().completeAt).toBe(START - DAY_MS + (MAX_FILES_PER_RUN - 1) * 1000);
  });

  it('stops at a refusal, keeps what came before it, and fails the run', async () => {
    const w = seeded();
    w.files.set(HEAD - 1, feedFile(HEAD - 1, START - 9 * MINUTE_MS, START - 8 * MINUTE_MS));
    w.failing.set(HEAD, 429);
    await expect(w.run()).rejects.toThrow(/HTTP 429/);
    expect(w.state().cursor).toBe(HEAD - 1);
    expect(w.state().completeAt).toBe(START - 8 * MINUTE_MS);
    expect(w.ids(LATEST)).toEqual([(HEAD - 1) * 10]);
  });

  it('restarts the covered period after a file it could not get', async () => {
    const w = seeded();
    w.files.set(HEAD, feedFile(HEAD, START - 2 * MINUTE_MS, START - MINUTE_MS));
    await w.run();
    expect(w.state().since).toBe(START - MINUTE_MS);
    expect(w.state().cursor).toBe(HEAD);
  });

  it('restarts the covered period after a file it cannot read', async () => {
    const w = seeded();
    w.files.set(HEAD - 1, { surprise: true });
    w.files.set(HEAD, feedFile(HEAD, START - 2 * MINUTE_MS, START - MINUTE_MS));
    await w.run();
    expect(w.state().since).toBe(START - MINUTE_MS);
  });

  it('keeps its place when the published head lags behind it', async () => {
    const w = seeded({ cursor: HEAD + 40 });
    await w.run();
    expect(w.asked).toEqual([HEAD + 41]);
    expect(w.state()).toMatchObject({ cursor: HEAD + 40, completeAt: START });
  });

  it('starts over when the feed is numbered from somewhere else', async () => {
    const w = seeded({ cursor: HEAD + 5_000 });
    await w.run();
    expect(w.state().cursor).toBe(HEAD - FIRST_RUN_FILES + MAX_FILES_PER_RUN);
    expect(w.state().since).toBeNull();
  });

  it('does nothing when another run finished minutes ago', async () => {
    const w = seeded({ completeAt: START - 5 * MINUTE_MS });
    await w.run();
    expect(w.asked).toEqual([]);
    expect(w.puts).toEqual([]);
  });

  it('drops a waiting late kill once its day is past 90', async () => {
    const w = seeded({ cursor: HEAD - 1 });
    w.files.set(HEAD, feedFile(HEAD, START - 90 * DAY_MS, START));
    await w.run();
    expect(w.state().held).toHaveLength(1);
    w.clock.now = START + DAY_MS;
    await w.run();
    expect(w.state().held).toEqual([]);
    expect(w.puts.filter((key) => key.includes('2026-09-25'))).toEqual([]);
  });

  it('deletes the days that passed 90', async () => {
    const w = seeded({ cursor: HEAD, prunedThrough: '2026-09-23' });
    await w.run();
    expect(w.removed).toHaveLength(DAY_KILLS_SHARDS);
    expect(w.removed).toContain(dayKillsShardKey('2026-09-24', 0));
    expect(w.state().prunedThrough).toBe('2026-09-24');
  });

  it('does not save its place when a write fails', async () => {
    const w = seeded({ cursor: HEAD - 1, recentDaysWrittenAt: 0, lateDaysWrittenAt: 0 });
    w.files.set(HEAD, feedFile(HEAD, START - MINUTE_MS, START));
    w.store.set(TODAY, { nope: true });
    await expect(w.run()).rejects.toThrow(/not a kill day/);
    expect(w.state().cursor).toBe(HEAD - 1);
  });

  it('lists a fight once per kill, and saves its place when the list cannot be read', async () => {
    const w = seeded();
    for (let n = 0; n < 6; n += 1) {
      w.files.set(HEAD - 1 + n, {
        ...feedFile(HEAD - 1 + n, START - 10 * MINUTE_MS, START),
        esi: {
          ...feedFile(HEAD - 1 + n, START - 10 * MINUTE_MS, START).esi,
          attackers: [1, 2, 3, 4, 5, 6].map((id) => ({
            character_id: id,
            alliance_id: 99000001,
          })),
        },
      });
    }
    w.files.set(HEAD + 5, w.files.get(HEAD - 1));
    w.setHead(HEAD + 5);
    await w.run();
    const list = w.store.get(FIGHTS_R2_KEY) as FightList;
    expect(list.fights).toMatchObject([{ systemId: JITA, ships: 6, isk: 75 }]);

    w.store.set(FIGHTS_R2_KEY, null);
    w.clock.now += HOUR_MS;
    w.setHead(HEAD + 6);
    w.files.set(HEAD + 6, feedFile(HEAD + 6, w.clock.now, w.clock.now));
    const broken = w.store.get.bind(w.store);
    w.store.get = (key) => {
      if (key === FIGHTS_R2_KEY) throw new Error('broken');
      return broken(key);
    };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(w.run()).resolves.toMatchObject({ completeAt: expect.any(Number) });
  });
});
