import { describe, expect, it, vi } from 'vitest';
import { bakeMarketStructures, refreshMarketStructures } from './marketStructures.mjs';

const row = (structure_id, extra = {}) => ({
  structure_id,
  name: `Structure ${structure_id}`,
  solar_system_id: 30002537,
  is_market_structure: true,
  ...extra,
});

describe('bakeMarketStructures', () => {
  it('keeps market structures with a name and a system, sorted by id', () => {
    expect(
      bakeMarketStructures({
        a: row(3),
        b: row(1),
        c: row(2, { is_market_structure: false }),
        d: row(4, { solar_system_id: undefined }),
        e: row(5, { name: undefined }),
      })
    ).toEqual([
      { id: 1, name: 'Structure 1', systemId: 30002537 },
      { id: 3, name: 'Structure 3', systemId: 30002537 },
    ]);
  });
});

describe('refreshMarketStructures', () => {
  const respond = (rows, ok = true) =>
    vi.fn(async () => ({ ok, status: ok ? 200 : 503, json: async () => rows }));

  it('writes the baked list', async () => {
    const write = vi.fn(async () => {});
    const rows = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i, row(i + 1)]));
    expect(await refreshMarketStructures({ fetchImpl: respond(rows), write })).toBe(true);
    expect(JSON.parse(write.mock.calls[0][1])).toHaveLength(20);
  });

  it('leaves the old file alone when the source fails or looks empty', async () => {
    const write = vi.fn(async () => {});
    expect(await refreshMarketStructures({ fetchImpl: respond({}, false), write })).toBe(false);
    expect(await refreshMarketStructures({ fetchImpl: respond({ a: row(1) }), write })).toBe(false);
    expect(write).not.toHaveBeenCalled();
  });
});
