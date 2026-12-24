import { Readable } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import { pack } from 'tar-stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  killIndexKey,
  type KillIndexEntry,
  type KillIndexKind,
  type KillIndexShard,
} from './killIndexKeys.js';
import { emptyKillIndexRows, indexKillmail } from './killIndexRows.js';
import { addDays, dateRange } from './marketOpenPrices.js';
import {
  KILL_INDEX_STATE_R2_KEY,
  MAX_NEW_DAYS_PER_RUN,
  publishKillIndex,
  type KillIndexState,
} from './publicDataKillIndex.js';

const LATEST = '2026-12-24';
const VICTIM = 91;
const ATTACKER = 77;
const VICTIM_CORP = 98_000_001;
const ATTACKER_CORP = 98_000_002;
const ALLIANCE = 99_000_005;

function kill(id: number, date: string, overrides: Record<string, unknown> = {}) {
  return {
    killmail_id: id,
    killmail_time: `${date}T10:30:40Z`,
    solar_system_id: 30000142,
    victim: {
      character_id: VICTIM,
      corporation_id: VICTIM_CORP,
      ship_type_id: 587,
      items: [
        { flag: 27, item_type_id: 484, quantity_destroyed: 1 },
        { flag: 27, item_type_id: 185, quantity_dropped: 50 },
        { flag: 11, item_type_id: 2046, quantity_destroyed: 1 },
        { flag: 5, item_type_id: 34, quantity_dropped: 9 },
        { flag: 27, item_type_id: 185, quantity_destroyed: 20 },
      ],
    },
    attackers: [
      {
        character_id: ATTACKER,
        corporation_id: ATTACKER_CORP,
        alliance_id: ALLIANCE,
        ship_type_id: 622,
      },
      { character_id: 78, corporation_id: ATTACKER_CORP, alliance_id: ALLIANCE, ship_type_id: 622 },
      { character_id: 79, corporation_id: ATTACKER_CORP, ship_type_id: 11985 },
      { corporation_id: 1000125, ship_type_id: 3 },
    ],
    ...overrides,
  };
}

function tarOf(killmails: readonly unknown[]): Readable {
  const archive = pack();
  killmails.forEach((body, i) => archive.entry({ name: `k/${i}.json` }, JSON.stringify(body)));
  archive.finalize();
  return Readable.from(archive);
}

function world() {
  const store = new Map<string, unknown>();
  const days = new Map<string, unknown[]>();
  const clock = { today: addDays(LATEST, 1) };
  const opened: string[] = [];
  const puts: string[] = [];
  return {
    store,
    days,
    clock,
    opened,
    puts,
    state: () => store.get(KILL_INDEX_STATE_R2_KEY) as KillIndexState,
    shard: (kind: KillIndexKind, id: number) => store.get(killIndexKey(kind, id)) as KillIndexShard,
    entry(kind: KillIndexKind, id: number): KillIndexEntry | undefined {
      return this.shard(kind, id)?.entries[id];
    },
    run: () =>
      publishKillIndex({
        get: async (key) => store.get(key) ?? null,
        put: async (key, body) => {
          puts.push(key);
          store.set(key, JSON.parse(typeof body === 'string' ? body : gunzipSync(body).toString()));
        },
        now: () => Date.parse(`${clock.today}T12:40:00Z`),
        openArchive: async (url) => {
          const date = /killmails-(.+)\.tar/.exec(url)![1];
          opened.push(date);
          const killmails = days.get(date);
          return killmails ? tarOf(killmails) : null;
        },
        minKillmails: 1,
      }),
  };
}

const filler = (date: string) => [kill(Date.parse(date) / 1000, date, { attackers: [] })];

function upToDate(w: ReturnType<typeof world>, through: string) {
  const from = addDays(LATEST, -179);
  for (const date of dateRange(from, LATEST)) w.days.set(date, filler(date));
  w.store.set(KILL_INDEX_STATE_R2_KEY, { from, through, missing: [] });
}

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('indexKillmail', () => {
  it('files the loss with its fitted modules under the victim, their corporation and alliance', () => {
    const rows = emptyKillIndexRows();
    expect(indexKillmail(kill(1, LATEST), rows)).toBe(true);
    const minute = Date.parse(`${LATEST}T10:30:00Z`) / 60_000;
    const loss = [1, minute, 30000142, 587, 3, [11, 2046, 27, 185, 27, 484], VICTIM];
    expect(rows.pilots.get(VICTIM)).toEqual({ losses: [loss], kills: [] });
    expect(rows.corporations.get(VICTIM_CORP)?.losses).toEqual([loss]);
    expect(rows.alliances.size).toBe(1);
  });

  it('files one kill per attacking pilot and one per group, counting the ships it brought', () => {
    const rows = emptyKillIndexRows();
    indexKillmail(kill(1, LATEST), rows);
    expect(rows.pilots.get(ATTACKER)?.kills[0].slice(3)).toEqual([
      587,
      VICTIM_CORP,
      0,
      3,
      [622, 1],
    ]);
    expect(rows.corporations.get(ATTACKER_CORP)?.kills).toHaveLength(1);
    expect(rows.corporations.get(ATTACKER_CORP)?.kills[0][7]).toEqual([622, 2, 11985, 1]);
    expect(rows.alliances.get(ALLIANCE)?.kills[0][7]).toEqual([622, 2]);
    expect(rows.corporations.has(1000125)).toBe(false);
  });

  it('keeps an NPC kill as a loss with no pilot attackers, and leaves out a structure loss', () => {
    const rows = emptyKillIndexRows();
    indexKillmail(kill(1, LATEST, { attackers: [{ ship_type_id: 3 }] }), rows);
    expect(rows.pilots.get(VICTIM)?.losses[0][4]).toBe(0);
    indexKillmail(kill(2, LATEST, { victim: { corporation_id: 55, ship_type_id: 35832 } }), rows);
    expect(rows.corporations.has(55)).toBe(false);
    expect(rows.corporations.get(ATTACKER_CORP)?.kills).toHaveLength(1);
  });

  it('refuses a record it cannot read', () => {
    expect(indexKillmail({ killmail_id: 1, victim: {} }, emptyKillIndexRows())).toBe(false);
  });
});

describe('publishKillIndex', () => {
  it('adds a new day to what the shard holds, and says which days it covers', async () => {
    const w = world();
    upToDate(w, addDays(LATEST, -1));
    const held = kill(5, addDays(LATEST, -20));
    const rows = emptyKillIndexRows();
    indexKillmail(held, rows);
    w.store.set(killIndexKey('pilots', ATTACKER), {
      from: '',
      through: '',
      missing: [],
      entries: { [ATTACKER]: rows.pilots.get(ATTACKER) },
    });
    w.days.set(LATEST, [kill(9, LATEST)]);
    await w.run();
    expect(w.entry('pilots', ATTACKER)?.kills.map((row) => row[0])).toEqual([9, 5]);
    expect(w.shard('pilots', ATTACKER)).toMatchObject({
      from: addDays(LATEST, -179),
      through: LATEST,
      missing: [],
    });
    expect(w.shard('corporations', VICTIM_CORP).from).toBe(addDays(LATEST, -89));
  });

  it('reads the last days again, so a killmail uploaded late is added once', async () => {
    const w = world();
    upToDate(w, addDays(LATEST, -1));
    const late = addDays(LATEST, -3);
    w.days.set(late, [kill(3, late), kill(3, late)]);
    await w.run();
    expect(w.opened[0]).toBe(addDays(LATEST, -7));
    expect(w.entry('pilots', ATTACKER)?.kills.map((row) => row[0])).toEqual([3]);
  });

  it('drops rows older than the window, and a pilot with none left', async () => {
    const w = world();
    upToDate(w, addDays(LATEST, -1));
    const rows = emptyKillIndexRows();
    indexKillmail(kill(1, addDays(LATEST, -180)), rows);
    w.store.set(killIndexKey('pilots', ATTACKER), {
      entries: { [ATTACKER]: rows.pilots.get(ATTACKER) },
    });
    await w.run();
    expect(w.entry('pilots', ATTACKER)).toBeUndefined();
  });

  it('fills the window oldest first over several runs, groups only for their own window', async () => {
    const w = world();
    const first = addDays(LATEST, -179);
    for (const date of dateRange(first, LATEST)) w.days.set(date, filler(date));
    w.days.set(first, [kill(1, first)]);
    await w.run();
    expect(w.state()).toEqual({
      from: first,
      through: addDays(first, MAX_NEW_DAYS_PER_RUN - 1),
      missing: [],
    });
    expect(w.entry('pilots', ATTACKER)?.kills).toHaveLength(1);
    expect(w.entry('corporations', ATTACKER_CORP)).toBeUndefined();
    for (let run = 0; run < 5; run += 1) await w.run();
    expect(w.state()).toEqual({ from: first, through: LATEST, missing: [] });
    expect(w.entry('pilots', ATTACKER)?.kills).toHaveLength(1);
  });

  it('does nothing when up to date, or when only yesterday is not posted yet', async () => {
    const w = world();
    upToDate(w, LATEST);
    await w.run();
    expect(w.opened).toEqual([]);
    upToDate(w, addDays(LATEST, -1));
    w.days.delete(LATEST);
    await w.run();
    expect(w.puts).toEqual([]);
    expect(w.state().through).toBe(addDays(LATEST, -1));
  });

  it('publishes around a missing day, names it, and clears it once it can be read', async () => {
    const w = world();
    upToDate(w, addDays(LATEST, -1));
    const gap = addDays(LATEST, -2);
    w.days.delete(gap);
    await expect(w.run()).rejects.toThrow(gap);
    expect(w.shard('pilots', VICTIM)).toMatchObject({ through: LATEST, missing: [gap] });
    w.days.set(gap, filler(gap));
    w.days.set(addDays(LATEST, 1), filler(addDays(LATEST, 1)));
    w.clock.today = addDays(LATEST, 2);
    await w.run();
    expect(w.state()).toMatchObject({ through: addDays(LATEST, 1), missing: [] });
  });

  it('starts over when the last run is older than the whole window', async () => {
    const w = world();
    upToDate(w, addDays(LATEST, -400));
    await w.run();
    expect(w.state().from).toBe(addDays(LATEST, -179));
  });

  it('refuses a run record or shard it cannot read instead of overwriting it', async () => {
    const w = world();
    w.store.set(KILL_INDEX_STATE_R2_KEY, { nope: true });
    await expect(w.run()).rejects.toThrow('run record');
    upToDate(w, addDays(LATEST, -1));
    w.store.set(killIndexKey('pilots', ATTACKER), []);
    await expect(w.run()).rejects.toThrow('not a kill index shard');
    expect(w.state().through).toBe(addDays(LATEST, -1));
  });
});
