import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { PARAGON_INDEX_URL, loadParagonIndex, loadParagonShip, paragonShipUrl } from './paragonHub';

const NOW = Date.UTC(2026, 11, 30, 12);
const RIFTER = 587;
const design = {
  id: 'ab'.repeat(32),
  name: 'Blood Wraith',
  tier: 7,
  creator: 9001,
  blend: 'normal',
  slots: [[1, 2142]],
  listings: [{ plex: 250, expires: NOW + DAY_MS, quantity: 1 }],
};

function serve(files: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) =>
    url in files ? Response.json(files[url]) : new Response('', { status: 404 })
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const index = (over = {}) => ({ updatedAt: NOW - HOUR_MS, ships: { [RIFTER]: 1 }, ...over });

afterEach(() => vi.unstubAllGlobals());

describe('loadParagonIndex', () => {
  it('counts the designs on sale per ship', async () => {
    serve({ [PARAGON_INDEX_URL]: index() });
    expect((await loadParagonIndex(NOW))?.ships.get(RIFTER)).toBe(1);
  });

  it.each([
    ['missing', undefined],
    ['malformed', { ships: 4 }],
    ['older than a day', index({ updatedAt: NOW - DAY_MS - 1 })],
  ])('is null when the index is %s', async (_, body) => {
    serve(body === undefined ? {} : { [PARAGON_INDEX_URL]: body });
    expect(await loadParagonIndex(NOW)).toBeNull();
  });
});

describe('loadParagonShip', () => {
  it('reads the designs on sale for one hull', async () => {
    serve({ [PARAGON_INDEX_URL]: index(), [paragonShipUrl(RIFTER)]: { designs: [design] } });
    const designs = await loadParagonShip(RIFTER, NOW);
    expect(designs?.map((d) => [d.name, d.design.ship_type_id])).toEqual([
      ['Blood Wraith', RIFTER],
    ]);
  });

  it('is empty, with no second request, for a hull with nothing on sale', async () => {
    const fetchMock = serve({ [PARAGON_INDEX_URL]: index() });
    expect(await loadParagonShip(588, NOW)).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('is null when the hub or the ship file cannot be read', async () => {
    serve({});
    expect(await loadParagonShip(RIFTER, NOW)).toBeNull();
    serve({ [PARAGON_INDEX_URL]: index() });
    expect(await loadParagonShip(RIFTER, NOW)).toBeNull();
  });
});
