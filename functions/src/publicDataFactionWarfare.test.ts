import { describe, expect, it, vi } from 'vitest';
import {
  FW_HISTORY_DAYS,
  changesSince,
  foldFactionWarfare,
  parseFactionWarfareState,
  parseInsurgencies,
  parseWarSystems,
} from './factionWarfareSnapshot.js';
import {
  FACTION_WARFARE_R2_KEY,
  FACTION_WARFARE_STATE_R2_KEY,
  publishFactionWarfare,
} from './publicDataFactionWarfare.js';
import type { R2Put } from './r2Client.js';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 24, 12);
const EMPTY = parseFactionWarfareState(null);

const fwRow = (id: number, occupier: number, points: number) => ({
  solar_system_id: id,
  occupier_faction_id: occupier,
  owner_faction_id: occupier,
  contested: 'contested',
  victory_points: points,
  victory_points_threshold: 1000,
});
const campaign = {
  state: 'ACTIVE',
  pirateFactionId: 500010,
  corruptionThresHold: 12,
  suppressionThresHold: 5,
  originSolarSystem: { id: 30045352, name: 'Nisuwa' },
  insurgencies: [
    {
      solarSystem: { id: 30045351 },
      corruptionState: 5,
      corruptionPercentage: 100,
      suppressionState: 1,
      suppressionPercentage: 12.04,
    },
  ],
};

function setup(esi: () => Response, feed: () => Response, state: unknown = null) {
  const put = vi.fn<R2Put>(async () => {});
  const run = () =>
    publishFactionWarfare({
      get: async () => state,
      put,
      now: () => NOW,
      fetchImpl: (async (url: string) =>
        String(url).includes('/fw/systems') ? esi() : feed()) as typeof fetch,
    });
  const written = (key: string) =>
    JSON.parse(String(put.mock.calls.find(([k]) => k === key)?.[1] ?? 'null'));
  return { put, run, written };
}

describe('parseWarSystems', () => {
  it('keeps the holder and the contested share to a tenth', () => {
    expect(parseWarSystems([fwRow(1, 500001, 944.4), { nope: 1 }])).toEqual({
      1: [500001, 94.4],
    });
  });
  it('reads an empty or broken answer as no answer', () => {
    expect(parseWarSystems([])).toBeNull();
    expect(parseWarSystems({})).toBeNull();
  });
});

describe('parseInsurgencies', () => {
  it('reads the active campaigns and drops ended ones', () => {
    expect(parseInsurgencies([campaign, { ...campaign, state: 'ENDED' }])).toEqual([
      {
        pirateFactionId: 500010,
        baseSystemId: 30045352,
        corruptionNeeded: 12,
        suppressionNeeded: 5,
        systems: [
          {
            id: 30045351,
            corruption: 5,
            corruptionPercent: 100,
            suppression: 1,
            suppressionPercent: 12,
          },
        ],
      },
    ]);
  });
  it('tells no insurgency from a broken answer', () => {
    expect(parseInsurgencies([])).toEqual([]);
    expect(parseInsurgencies({ error: 1 })).toBeNull();
  });
  it.each([
    ['a renamed field', { ...campaign, corruptionThresHold: undefined }],
    ['a broken system', { ...campaign, insurgencies: [{}] }],
    ['no state', { ...campaign, state: undefined }],
  ])('reads %s as a broken answer, never as no insurgency', (_name, broken) => {
    expect(parseInsurgencies([broken])).toBeNull();
  });
  it('never rounds up to fully corrupted', () => {
    const [system] = campaign.insurgencies;
    const nearly = {
      ...campaign,
      insurgencies: [{ ...system, corruptionPercentage: 99.98 }],
    };
    expect(parseInsurgencies([nearly])?.[0].systems[0].corruptionPercent).toBe(99.9);
  });
});

describe('parseFactionWarfareState', () => {
  it('drops broken entries and keeps the rest', () => {
    const day = { date: '2026-12-23', held: { 500001: 1 } };
    expect(parseFactionWarfareState({ hours: [null, { at: 1 }], days: [null, day] })).toEqual({
      ...EMPTY,
      days: [day],
    });
  });
  it.each([[{}], [[]], [{ hours: [], days: 1 }]])('refuses to start over from %j', (stored) => {
    expect(() => parseFactionWarfareState(stored)).toThrow(/nothing overwritten/);
  });
});

describe('foldFactionWarfare', () => {
  it('keeps one snapshot an hour for a day', () => {
    let state = EMPTY;
    for (let at = NOW; at <= NOW + 30 * HOUR; at += HOUR / 4)
      state = foldFactionWarfare(state, at, { 1: [500001, 1] }, null);
    expect(state.hours).toHaveLength(26);
  });
  it('counts held systems once a day, the last reading winning, and trims old days', () => {
    let state = foldFactionWarfare(EMPTY, NOW, { 1: [500001, 0], 2: [500001, 0] }, null);
    state = foldFactionWarfare(state, NOW + HOUR, { 1: [500001, 0], 2: [500004, 0] }, null);
    expect(state.days).toEqual([{ date: '2026-12-24', held: { 500001: 1, 500004: 1 } }]);
    for (let day = 1; day <= FW_HISTORY_DAYS; day++)
      state = foldFactionWarfare(state, NOW + day * 24 * HOUR, { 1: [500001, 0] }, null);
    expect(state.days).toHaveLength(FW_HISTORY_DAYS);
    expect(state.days[0].date).toBe('2026-12-25');
  });
});

describe('changesSince', () => {
  const base = { 1: [500001, 10], 2: [500001, 90] } as const;
  it('says nothing until a day of snapshots is stored', () => {
    expect(
      changesSince([{ at: NOW - 22 * HOUR, systems: { 1: [500001, 10] } }], NOW, {
        1: [500001, 20],
      })
    ).toBeNull();
  });
  it('compares with the snapshot nearest 24 hours ago and marks captures', () => {
    const hours = [
      { at: NOW - 25 * HOUR, systems: { 1: [500001, 99] as [number, number] } },
      { at: NOW - 24 * HOUR, systems: { 1: [...base[1]], 2: [...base[2]] } as never },
    ];
    expect(changesSince(hours, NOW, { 1: [500001, 18.8], 2: [500004, 0], 3: [500004, 5] })).toEqual(
      { 1: 8.8, 2: 'captured' }
    );
  });
});

describe('publishFactionWarfare', () => {
  it('publishes the page document and its state', async () => {
    const { run, written } = setup(
      () => Response.json([fwRow(1, 500001, 100)]),
      () => Response.json([campaign])
    );
    expect(await run()).toEqual([]);
    expect(written(FACTION_WARFARE_R2_KEY)).toMatchObject({
      updatedAt: NOW,
      changes: null,
      days: [{ date: '2026-12-24', held: { 500001: 1 } }],
      insurgencies: { updatedAt: NOW, active: [{ pirateFactionId: 500010 }] },
    });
    expect(written(FACTION_WARFARE_STATE_R2_KEY).hours).toHaveLength(1);
  });
  it('keeps the last insurgencies, with their own time, when only that feed fails', async () => {
    const insurgencies = { updatedAt: NOW - HOUR, active: [] };
    const { run, written } = setup(
      () => Response.json([fwRow(1, 500001, 100)]),
      () => new Response('', { status: 503 }),
      { hours: [], days: [], insurgencies }
    );
    expect(await run()).toEqual(['insurgency feed']);
    expect(written(FACTION_WARFARE_R2_KEY).insurgencies).toEqual(insurgencies);
  });
  it('keeps the last 24 hour changes, with their own time, when only ESI fails', async () => {
    const war = { updatedAt: NOW - HOUR, changes: { 1: 8.8 } };
    const { run, written } = setup(
      () => new Response('', { status: 503 }),
      () => Response.json([campaign]),
      { hours: [], days: [], war, insurgencies: null }
    );
    expect(await run()).toEqual(['ESI faction warfare systems']);
    expect(written(FACTION_WARFARE_R2_KEY)).toMatchObject({
      ...war,
      insurgencies: { updatedAt: NOW },
    });
    expect(written(FACTION_WARFARE_STATE_R2_KEY).war).toEqual(war);
  });
  it('overwrites nothing when the saved history is unreadable', async () => {
    const { run, put } = setup(
      () => Response.json([fwRow(1, 500001, 100)]),
      () => Response.json([campaign]),
      { days: 'gone' }
    );
    await expect(run()).rejects.toThrow(/nothing overwritten/);
    expect(put).not.toHaveBeenCalled();
  });
  it('writes nothing when both reads fail', async () => {
    const { run, put } = setup(
      () => new Response('', { status: 503 }),
      () => new Response('', { status: 503 })
    );
    expect(await run()).toHaveLength(2);
    expect(put).not.toHaveBeenCalled();
  });
});
