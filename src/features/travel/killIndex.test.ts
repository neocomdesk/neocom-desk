import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { KILL_INDEX_STALE_DAYS, readKillIndex, resetKillIndexCache } from './killIndex';

const today = utcDay(Date.now());
const shard = (over: object = {}) => ({
  from: shiftUtcDate(today, -180),
  through: shiftUtcDate(today, -1),
  missing: [],
  entries: { '5': { losses: [], kills: [[1, 2, 3, 587, 5, 0, 1, [22456, 1]]] } },
  ...over,
});
const answer = (body: unknown, status = 200) => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

beforeEach(resetKillIndexCache);
afterEach(() => vi.unstubAllGlobals());

describe('readKillIndex', () => {
  it("reads one pilot's rows from their shard, once", async () => {
    const fetchMock = answer(shard());
    expect((await readKillIndex('pilots', 5))?.entry.kills).toHaveLength(1);
    await readKillIndex('pilots', 5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls as unknown[][])[0][0])).toMatch(
      /\/kills\/index\/pilots\/5\.json$/
    );
  });

  it('answers with no rows for a pilot the shard does not hold', async () => {
    answer(shard());
    expect((await readKillIndex('pilots', 1029))?.entry).toEqual({ losses: [], kills: [] });
  });

  it('gives nothing when the file is missing, unreadable or too old to call recent', async () => {
    answer({}, 404);
    expect(await readKillIndex('pilots', 5)).toBeNull();
    answer({ nope: true });
    expect(await readKillIndex('pilots', 5)).toBeNull();
    answer(shard({ through: shiftUtcDate(today, -KILL_INDEX_STALE_DAYS - 1) }));
    expect(await readKillIndex('pilots', 5)).toBeNull();
    answer(shard({ entries: { '5': [] } }));
    expect(await readKillIndex('pilots', 5)).toBeNull();
  });
});
