import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { readKillReport, resetKillReportCache } from './groupReport';

const yesterday = shiftUtcDate(utcDay(Date.now()), -1);
const report = { kills: [4, 2], losses: [1, 0], ships: [], systems: [], hours: [] };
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

describe('readKillReport', () => {
  it("reads a group's report from its shard", async () => {
    const fetchMock = answer(shard(report));
    expect(await readKillReport('alliances', 300)).toMatchObject({ through: yesterday, report });
    expect(String((fetchMock.mock.calls as unknown[][])[0][0])).toMatch(
      /\/kills\/index\/alliances-reports\/44\.json$/
    );
  });

  it('gives nothing for a group with no killmails, or a file it cannot read', async () => {
    answer(shard(report));
    expect(await readKillReport('corporations', 301)).toBeNull();
    answer(shard({ kills: [1, 2] }));
    expect(await readKillReport('corporations', 300)).toBeNull();
    answer({}, 404);
    expect(await readKillReport('corporations', 300)).toBeNull();
  });
});
