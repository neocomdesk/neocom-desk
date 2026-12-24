import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY_MS } from '@/lib/age';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import type { KillGroupReport } from '../../../functions/src/killIndexKeys';
import { killsOf, readGroupReport, resetKillReportCache } from './groupReport';

const yesterday = shiftUtcDate(utcDay(Date.now()), -1);
const report: KillGroupReport = {
  kills: [4, 2],
  losses: [1, 0],
  ships: [],
  systems: [[30002537, 4]],
  hours: new Array<number>(168).fill(1),
};
const answer = (body: unknown, status = 200) => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};
const shard = (entry: unknown) => ({
  from: shiftUtcDate(yesterday, -89),
  through: yesterday,
  missing: [],
  entries: { '300': entry },
});

beforeEach(resetKillReportCache);
afterEach(() => vi.unstubAllGlobals());

describe('readGroupReport', () => {
  it("reads a group's report from its shard", async () => {
    const fetchMock = answer(shard(report));
    expect(await readGroupReport('alliances', 300)).toMatchObject({ through: yesterday, report });
    expect(String((fetchMock.mock.calls as unknown[][])[0][0])).toMatch(
      /\/kills\/index\/alliances-reports\/44\.json$/
    );
  });

  it('gives nothing for a group with no killmails, or a file it cannot read', async () => {
    answer(shard(report));
    expect(await readGroupReport('corporations', 301)).toBeNull();
    for (const broken of [
      { kills: [] },
      { hours: [1, 2, 3] },
      { ships: [null] },
      { ships: [[587, 1, 1, [5]]] },
      { systems: [null] },
      { victims: [98000001, 2] },
    ]) {
      answer(shard({ ...report, ...broken }));
      expect(await readGroupReport('corporations', 300)).toBeNull();
    }
    answer({}, 404);
    expect(await readGroupReport('corporations', 300)).toBeNull();
  });
});

describe('killsOf', () => {
  const day = Date.parse('2026-12-03T00:00:00Z') / DAY_MS;

  it('finds the kills of one group and their latest day', () => {
    const read = { ...report, victims: [5, 1, day - 9, 98000001, 12, day] };
    expect(killsOf(read, 98000001)).toEqual({ kills: 12, lastDay: '2026-12-03' });
    expect(killsOf(read, 12)).toEqual({ kills: 0, lastDay: null });
  });
});
