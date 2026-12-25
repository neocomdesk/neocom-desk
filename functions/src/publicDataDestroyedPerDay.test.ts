import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { DESTROYED_WINDOW_DAYS } from './destroyedPerDay.js';
import { killmailArchiveUrl } from './killmailArchive.js';
import {
  DESTROYED_STATE_R2_KEY,
  publishDestroyedPerDay,
  type PublicDestroyedPerDayDeps,
} from './publicDataDestroyedPerDay.js';

const NOW = Date.UTC(2026, 11, 3, 1, 30);
type Put = (key: string, body: Buffer | string, headers: Record<string, string>) => Promise<void>;

function setup(killmails: number, store: Record<string, unknown> = {}) {
  const put = vi.fn<Put>(async () => {});
  const foldUrlImpl = vi.fn<NonNullable<PublicDestroyedPerDayDeps['foldUrlImpl']>>(async () => ({
    tally: new Map([[34, 7]]),
    killmails,
  }));
  return {
    put,
    foldUrlImpl,
    d: { get: async (key: string) => store[key] ?? null, put, now: () => NOW, foldUrlImpl },
  };
}

describe('publishDestroyedPerDay', () => {
  it("writes the type's shard, then the state", async () => {
    const { d, put } = setup(12_000);
    expect(await publishDestroyedPerDay(d)).toBe(true);
    const [shardKey, body] = put.mock.calls[0];
    expect(shardKey).toBe('destroyed-per-day/shards/34.json');
    expect(JSON.parse(gunzipSync(body as Buffer).toString())).toEqual({
      types: { '34': { '2026-12-02': 7 } },
    });
    expect(put.mock.calls[1][0]).toBe(DESTROYED_STATE_R2_KEY);
    expect(put.mock.calls[1][1]).toBe(JSON.stringify({ date: '2026-12-02' }));
  });

  it('exits early once the day is published', async () => {
    const { d, put, foldUrlImpl } = setup(12_000, {
      [DESTROYED_STATE_R2_KEY]: { date: '2026-12-02' },
    });
    expect(await publishDestroyedPerDay(d)).toBe(false);
    expect(foldUrlImpl).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('publishes nothing from an implausibly small archive', async () => {
    const { d, put } = setup(3);
    await expect(publishDestroyedPerDay(d)).rejects.toThrow(/nothing published/);
    expect(put).not.toHaveBeenCalled();
  });

  it('publishes every day missed since the last one, oldest first', async () => {
    const { d, put, foldUrlImpl } = setup(12_000, {
      [DESTROYED_STATE_R2_KEY]: { date: '2026-11-29' },
    });
    expect(await publishDestroyedPerDay(d)).toBe(true);
    expect(foldUrlImpl.mock.calls.map(([url]) => url)).toEqual(
      ['2026-11-30', '2026-12-01', '2026-12-02'].map(killmailArchiveUrl)
    );
    const states = put.mock.calls.filter(([key]) => key === DESTROYED_STATE_R2_KEY);
    expect(states.map(([, body]) => JSON.parse(String(body)).date)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
  });

  it('goes back no further than the window it keeps', async () => {
    const { d, foldUrlImpl } = setup(12_000, { [DESTROYED_STATE_R2_KEY]: { date: '2025-01-01' } });
    await publishDestroyedPerDay(d);
    expect(foldUrlImpl).toHaveBeenCalledTimes(DESTROYED_WINDOW_DAYS);
  });

  it("waits quietly when yesterday's archive is not posted yet", async () => {
    const { d, put, foldUrlImpl } = setup(12_000, {
      [DESTROYED_STATE_R2_KEY]: { date: '2026-12-01' },
    });
    foldUrlImpl.mockResolvedValue(null);
    expect(await publishDestroyedPerDay(d)).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });

  it('publishes the days it has before yesterday is posted', async () => {
    const { d, put, foldUrlImpl } = setup(12_000, {
      [DESTROYED_STATE_R2_KEY]: { date: '2026-11-30' },
    });
    foldUrlImpl.mockImplementation(async (url) =>
      url === killmailArchiveUrl('2026-12-02')
        ? null
        : { tally: new Map([[34, 7]]), killmails: 12_000 }
    );
    expect(await publishDestroyedPerDay(d)).toBe(true);
    expect(put.mock.calls.at(-1)?.[1]).toBe(JSON.stringify({ date: '2026-12-01' }));
  });

  it('publishes the days after a missing older archive, then fails naming it', async () => {
    const { d, put, foldUrlImpl } = setup(12_000, {
      [DESTROYED_STATE_R2_KEY]: { date: '2026-11-30' },
    });
    foldUrlImpl.mockImplementation(async (url) =>
      url === killmailArchiveUrl('2026-12-01')
        ? null
        : { tally: new Map([[34, 7]]), killmails: 12_000 }
    );
    await expect(publishDestroyedPerDay(d)).rejects.toThrow(/2026-12-01: no archive/);
    expect(put.mock.calls.at(-1)?.[1]).toBe(JSON.stringify({ date: '2026-12-02' }));
  });

  it('leaves the run record alone when nothing is posted', async () => {
    const { d, put, foldUrlImpl } = setup(12_000, {
      [DESTROYED_STATE_R2_KEY]: { date: '2026-11-30' },
    });
    foldUrlImpl.mockResolvedValue(null);
    await expect(publishDestroyedPerDay(d)).rejects.toThrow(/2026-12-01/);
    expect(put).not.toHaveBeenCalled();
  });
});
