import { execFileSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import {
  FW_HISTORY_DAYS,
  parseFactionWarfareState,
  withPastDays,
} from './factionWarfareSnapshot.js';
import { addDays } from './marketOpenPrices.js';
import { FACTION_WARFARE_STATE_R2_KEY } from './publicDataFactionWarfare.js';
import {
  BACKFILL_DAYS,
  backfillFactionWarfare,
  factionWarfareDayIndexUrl,
} from './publicDataFactionWarfareHistory.js';
import type { R2Put } from './r2Client.js';

const NOW = Date.UTC(2026, 11, 24, 12);
const EMPTY = parseFactionWarfareState(null);
const FILE_URL = 'https://data.everef.net/file/';

const bz2 = (body: unknown) => execFileSync('bzip2', ['-c'], { input: JSON.stringify(body) });
const row = (id: number, occupier: number) => ({
  solar_system_id: id,
  occupier_faction_id: occupier,
  victory_points: 0,
  victory_points_threshold: 75000,
});
const SNAPSHOT = bz2([row(1, 500003), row(2, 500003), row(3, 500002)]);

function setup(state: unknown, archive: Record<string, Uint8Array>, status = 404) {
  const put = vi.fn<R2Put>(async () => {});
  const asked: string[] = [];
  const fetchImpl = (async (url: string) => {
    asked.push(url);
    const date = Object.keys(archive).find(
      (d) => url === factionWarfareDayIndexUrl(d) || url === `${FILE_URL}${d}`
    );
    if (!date) return new Response('', { status });
    if (url.startsWith(FILE_URL)) return new Response(new Uint8Array(archive[date]!));
    const name = `faction-warfare-systems-${date}_11-20-06.json.bz2`;
    return Response.json({
      files: [{ name, url: `${FILE_URL}${date}`, file_time: `${date}T11:20:06Z` }],
    });
  }) as typeof fetch;
  const run = () =>
    backfillFactionWarfare({ get: async () => state, put, fetchImpl, now: () => NOW });
  const written = () => JSON.parse(String(put.mock.calls[0]![1]));
  return { put, run, written, asked };
}

describe('backfillFactionWarfare', () => {
  it('adds past days from the archive and lists the ones it does not have', async () => {
    const today = { date: '2026-12-24', held: { 500003: 48 } };
    const { put, run, written } = setup(
      { ...EMPTY, days: [today] },
      { '2026-12-21': SNAPSHOT, '2026-12-23': SNAPSHOT }
    );
    const { added, missing } = await run();
    expect(added).toEqual(['2026-12-21', '2026-12-23']);
    expect(missing).toHaveLength(BACKFILL_DAYS - 3);
    expect(missing).toContain('2026-12-22');
    expect(put.mock.calls[0]![0]).toBe(FACTION_WARFARE_STATE_R2_KEY);
    expect(written().days).toEqual([
      { date: '2026-12-21', held: { 500002: 1, 500003: 2 } },
      { date: '2026-12-23', held: { 500002: 1, 500003: 2 } },
      today,
    ]);
  });

  it('neither asks for nor replaces a day we saved ourselves', async () => {
    const ours = { date: '2026-12-23', held: { 500003: 99 } };
    const { put, run, asked } = setup({ ...EMPTY, days: [ours] }, { '2026-12-23': SNAPSHOT });
    expect((await run()).added).toEqual([]);
    expect(asked).not.toContain(factionWarfareDayIndexUrl('2026-12-23'));
    expect(put).not.toHaveBeenCalled();
  });

  it('writes nothing when the archive is down or a file is unreadable', async () => {
    const down = setup(EMPTY, {}, 503);
    await expect(down.run()).rejects.toThrow(/HTTP 503/);
    expect(down.put).not.toHaveBeenCalled();
    const broken = setup(EMPTY, { '2026-12-23': bz2({ error: 'x' }) });
    await expect(broken.run()).rejects.toThrow(/unreadable 2026-12-23/);
    expect(broken.put).not.toHaveBeenCalled();
    const cut = setup(EMPTY, { '2026-12-23': SNAPSHOT.subarray(0, 40) });
    await expect(cut.run()).rejects.toThrow();
    expect(cut.put).not.toHaveBeenCalled();
  });
});

describe('withPastDays', () => {
  it('keeps the saved days, in date order, up to the history limit', () => {
    const day = (i: number, held: number) => ({
      date: addDays('2026-09-01', i),
      held: { 500003: held },
    });
    const past = Array.from({ length: FW_HISTORY_DAYS + 5 }, (_, i) => day(i, 1));
    const { days } = withPastDays({ ...EMPTY, days: [day(50, 2)] }, past);
    expect(days).toHaveLength(FW_HISTORY_DAYS);
    expect(days[0]!.date).toBe(addDays('2026-09-01', 5));
    expect(days.find((d) => d.date === day(50, 2).date)!.held).toEqual({ 500003: 2 });
  });
});
