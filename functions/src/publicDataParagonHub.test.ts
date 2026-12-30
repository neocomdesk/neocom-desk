import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { DAY_MS, HOUR_MS } from './timeConstants.js';
import { PARAGON_INDEX_KEY, paragonShipKey } from './paragonHubFiles.js';
import { PARAGON_STATE_KEY, publishParagonHub } from './publicDataParagonHub.js';

const NOW = Date.UTC(2026, 11, 30, 12);
const skin = (n: number) => n.toString(16).padStart(64, '0');

interface Row {
  n: number;
  state?: string;
  price?: unknown;
}

const esiListing = ({ n, state = 'listed', price = { plex: 100 + n } }: Row) => ({
  id: `listing-${n}`,
  state,
  seller_id: 7,
  skinr_id: skin(n),
  created: new Date(NOW - n * HOUR_MS).toISOString(),
  expires: new Date(NOW + 30 * DAY_MS).toISOString(),
  quantity: 1,
  price,
});

const design = (n: number) => ({
  id: skin(n),
  name: `Design ${n}`,
  creator_id: 7,
  ship_type_id: n % 2 === 0 ? 587 : 12019,
  tier: { level: 1 },
  layout: {
    slots: [{ id: 1, configuration: { nanocoating: { id: 2142 } } }],
    pattern_blend_mode: 'normal',
  },
});

function fakeEsi(events: Row[], pageSize = 2) {
  const esi = {
    calls: [] as string[],
    events,
    failPageAt: null as string | null,
    pageStatus: 503,
    remaining: null as string | null,
    missing: new Set<number>(),
    fetchImpl: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      esi.calls.push(url.pathname + url.search);
      expect(new Headers(init?.headers).get('x-compatibility-date')).toBeTruthy();
      expect(new Headers(init?.headers).get('x-user-agent')).toContain('Neocom Desk');
      const headers: Record<string, string> =
        esi.remaining === null ? {} : { 'x-ratelimit-remaining': esi.remaining };
      const id = /\/cosmetics\/skinr\/(\w+)$/.exec(url.pathname)?.[1];
      if (id) {
        const n = parseInt(id, 16);
        return esi.missing.has(n)
          ? new Response('{}', { status: 404 })
          : Response.json(design(n), { headers });
      }
      const after = url.searchParams.get('after') ?? '';
      if (after === esi.failPageAt) return new Response('{}', { status: esi.pageStatus });
      const from = Number(after);
      const listings = esi.events.slice(from, from + pageSize).map(esiListing);
      return Response.json(
        listings.length === 0
          ? { listings }
          : { listings, cursor: { after: String(from + listings.length) } },
        { headers }
      );
    }) as typeof fetch,
  };
  return esi;
}

function memoryR2() {
  const objects = new Map<string, string>();
  const puts: string[] = [];
  let failKey: string | null = null;
  return {
    objects,
    puts,
    failOn: (key: string | null) => (failKey = key),
    json: (key: string) => JSON.parse(objects.get(key) ?? 'null'),
    get: async (key: string) => JSON.parse(objects.get(key) ?? 'null') as unknown,
    put: async (key: string, body: Buffer | string) => {
      if (key === failKey) throw new Error(`R2 PUT ${key} failed: 500`);
      puts.push(key);
      objects.set(key, typeof body === 'string' ? body : gunzipSync(body).toString());
    },
    remove: async (key: string) => {
      objects.delete(key);
    },
  };
}

type Esi = ReturnType<typeof fakeEsi>;
type R2 = ReturnType<typeof memoryR2>;
const run = (esi: Esi, r2: R2, now = NOW) => {
  esi.calls.length = 0;
  r2.puts.length = 0;
  return publishParagonHub({ ...r2, fetchImpl: esi.fetchImpl, now: () => now });
};
const rows = (...ns: number[]): Row[] => ns.map((n) => ({ n }));

vi.spyOn(console, 'info').mockImplementation(() => {});
vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('publishParagonHub', () => {
  it('reads every page, names each design once and files listings by hull', async () => {
    const esi = fakeEsi([...rows(1, 2, 3, 4), { n: 5, state: 'expired' }]);
    const r2 = memoryR2();
    await run(esi, r2);
    expect(r2.json(PARAGON_INDEX_KEY)).toEqual({ updatedAt: NOW, ships: { 587: 2, 12019: 2 } });
    expect(r2.json(paragonShipKey(587)).designs.map((d: { name: string }) => d.name)).toEqual([
      'Design 2',
      'Design 4',
    ]);
    expect(r2.json(paragonShipKey(587)).designs[0]).toMatchObject({
      id: skin(2),
      creator: 7,
      listings: [{ plex: 102, quantity: 1 }],
    });
    expect(r2.json(paragonShipKey(587)).designs[0].listings[0]).not.toHaveProperty('seller');
    expect(esi.calls.filter((c) => c.includes(skin(5)))).toEqual([]);
  });

  it('writes the index after the ship files', async () => {
    const r2 = memoryR2();
    await run(fakeEsi(rows(1, 2)), r2);
    expect(r2.puts.slice(-2)).toEqual([PARAGON_INDEX_KEY, PARAGON_STATE_KEY]);
  });

  it('on the next run reads only what changed, and rewrites only the ships it touches', async () => {
    const esi = fakeEsi(rows(1, 2, 3, 4));
    const r2 = memoryR2();
    await run(esi, r2);
    esi.events.push({ n: 2, state: 'sold_out' }, { n: 6 });
    await run(esi, r2, NOW + HOUR_MS);
    expect(esi.calls.filter((c) => c.includes('paragon-hub'))).toHaveLength(2);
    expect(esi.calls.filter((c) => c.includes('cosmetics'))).toEqual([
      `/cosmetics/skinr/${skin(6)}`,
    ]);
    expect(r2.puts).toEqual([paragonShipKey(587), PARAGON_INDEX_KEY, PARAGON_STATE_KEY]);
    expect(r2.json(PARAGON_INDEX_KEY).updatedAt).toBe(NOW + HOUR_MS);
  });

  it('removes the file of a ship with nothing left on sale', async () => {
    const esi = fakeEsi(rows(1, 2, 3));
    const r2 = memoryR2();
    await run(esi, r2);
    esi.events.push({ n: 2, state: 'removed' });
    await run(esi, r2, NOW + HOUR_MS);
    expect(r2.objects.has(paragonShipKey(587))).toBe(false);
    expect(r2.json(PARAGON_INDEX_KEY).ships).toEqual({ 12019: 2 });
  });

  it('publishes nothing when a page fails, and carries on from there next time', async () => {
    const esi = fakeEsi(rows(1, 2, 3, 4, 5));
    const r2 = memoryR2();
    esi.failPageAt = '2';
    await expect(run(esi, r2)).rejects.toThrow(/listings/);
    expect(r2.puts).toEqual([PARAGON_STATE_KEY]);
    esi.failPageAt = null;
    await run(esi, r2);
    expect(esi.calls[0]).toContain('after=2');
    expect(r2.json(PARAGON_INDEX_KEY).ships).toEqual({ 587: 2, 12019: 3 });
  });

  it('stops asking when the rate budget runs low', async () => {
    const esi = fakeEsi(rows(1, 2, 3, 4, 5));
    esi.remaining = '1';
    const r2 = memoryR2();
    await expect(run(esi, r2)).rejects.toThrow(/listings/);
    expect(esi.calls).toHaveLength(1);
  });

  it('starts over when ESI refuses the stored cursor', async () => {
    const esi = fakeEsi(rows(1, 2, 3));
    const r2 = memoryR2();
    await run(esi, r2);
    esi.failPageAt = '3';
    esi.pageStatus = 422;
    esi.events.push(...rows(4, 6));
    await run(esi, r2, NOW + HOUR_MS);
    expect(esi.calls[1]).toContain('after=0');
    expect(r2.json(PARAGON_INDEX_KEY).ships).toEqual({ 587: 3, 12019: 2 });
  });

  it('reads everything again after a day, so a missed ending does not linger', async () => {
    const esi = fakeEsi(rows(1, 2, 3));
    const r2 = memoryR2();
    await run(esi, r2);
    esi.events = rows(1, 3);
    await run(esi, r2, NOW + 23 * HOUR_MS);
    expect(esi.calls[0]).toContain('after=3');
    expect(r2.json(PARAGON_INDEX_KEY).ships).toEqual({ 587: 1, 12019: 2 });
    await run(esi, r2, NOW + DAY_MS);
    expect(esi.calls[0]).toContain('after=0');
    expect(r2.json(PARAGON_INDEX_KEY).ships).toEqual({ 12019: 2 });
    expect(esi.calls.filter((c) => c.includes('cosmetics'))).toEqual([]);
  });

  it('carries on with a restarted read that was cut short', async () => {
    const esi = fakeEsi(rows(1, 2, 3, 4, 5));
    const r2 = memoryR2();
    await run(esi, r2);
    esi.failPageAt = '2';
    await expect(run(esi, r2, NOW + 7 * DAY_MS)).rejects.toThrow(/listings/);
    esi.failPageAt = null;
    await run(esi, r2, NOW + 7 * DAY_MS + HOUR_MS);
    expect(esi.calls[0]).toContain('after=2');
  });

  it('drops a half-done read that has waited longer than a day', async () => {
    const esi = fakeEsi(rows(1, 2, 3, 4, 5));
    esi.failPageAt = '2';
    const r2 = memoryR2();
    await expect(run(esi, r2)).rejects.toThrow(/listings/);
    esi.failPageAt = null;
    await run(esi, r2, NOW + 8 * DAY_MS);
    expect(esi.calls[0]).toContain('after=0');
  });

  it('publishes nothing while more than a few designs have no hull', async () => {
    const esi = fakeEsi(rows(1, 2, 3, 4));
    esi.missing.add(3);
    const r2 = memoryR2();
    await expect(run(esi, r2)).rejects.toThrow(/designs/);
    expect(r2.puts).toEqual([PARAGON_STATE_KEY]);
    esi.missing.clear();
    await run(esi, r2);
    expect(esi.calls.filter((c) => c.includes('cosmetics'))).toHaveLength(1);
    expect(r2.json(PARAGON_INDEX_KEY).ships).toEqual({ 587: 2, 12019: 2 });
  });

  it('keeps the published files when most listings vanish at once, and re-reads them all', async () => {
    const esi = fakeEsi(rows(1, 2, 3, 4, 5));
    const r2 = memoryR2();
    await run(esi, r2);
    const before = r2.objects.get(PARAGON_INDEX_KEY);
    esi.events.push(...[1, 2, 3].map((n) => ({ n, state: 'removed' })));
    await expect(run(esi, r2, NOW + HOUR_MS)).rejects.toThrow(/shrank/);
    expect(r2.objects.get(PARAGON_INDEX_KEY)).toBe(before);
    expect(Object.keys(r2.json(PARAGON_STATE_KEY).designs)).toHaveLength(5);
    esi.events = rows(1, 2, 3, 4, 5);
    await run(esi, r2, NOW + 2 * HOUR_MS);
    expect(esi.calls[0]).toContain('after=0');
    expect(r2.json(PARAGON_INDEX_KEY).ships).toEqual({ 587: 2, 12019: 3 });
  });

  it('never publishes an empty hub', async () => {
    const r2 = memoryR2();
    await expect(run(fakeEsi([]), r2)).rejects.toThrow(/shrank/);
    expect(r2.objects.has(PARAGON_INDEX_KEY)).toBe(false);
  });

  it('leaves the index alone when a ship file fails to upload, and retries only that one', async () => {
    const esi = fakeEsi(rows(1, 2, 3));
    const r2 = memoryR2();
    r2.failOn(paragonShipKey(587));
    await expect(run(esi, r2)).rejects.toThrow(/587/);
    expect(r2.objects.has(PARAGON_INDEX_KEY)).toBe(false);
    r2.failOn(null);
    await run(esi, r2);
    expect(r2.puts).toEqual([paragonShipKey(587), PARAGON_INDEX_KEY, PARAGON_STATE_KEY]);
  });

  it('publishes the listings it could read, then fails so a format change is seen', async () => {
    const esi = fakeEsi([...rows(1, 2, 3), { n: 4, price: { gold: 1 } }]);
    const r2 = memoryR2();
    await expect(run(esi, r2)).rejects.toThrow(/1 listing/);
    expect(r2.json(PARAGON_INDEX_KEY).ships).toEqual({ 587: 1, 12019: 2 });
  });

  it('does not start over from nothing when R2 cannot be read', async () => {
    const esi = fakeEsi(rows(1));
    const r2 = memoryR2();
    const get = async () => {
      throw new Error('R2 GET failed: 500');
    };
    await expect(run(esi, { ...r2, get })).rejects.toThrow(/R2 GET/);
    expect(r2.puts).toEqual([]);
  });
});
