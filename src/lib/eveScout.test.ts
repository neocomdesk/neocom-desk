import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import fixture from './__fixtures__/eveScoutSignatures.json';
import {
  clearEveScoutCache,
  EVE_SCOUT_OBSERVATIONS_URL,
  EVE_SCOUT_SIGNATURES_URL,
  loadMetaliminalStorms,
  loadTheraConnections,
  parseEveScoutSignatures,
  parseEveScoutStorms,
} from './eveScout';

describe('parseEveScoutSignatures (recorded 2026-09-30 response)', () => {
  it('reads every wormhole in the recorded response', () => {
    expect(parseEveScoutSignatures(fixture)).toHaveLength(fixture.length);
  });

  it('maps the hub side and the exit side of a connection', () => {
    const dour = parseEveScoutSignatures(fixture).find((c) => c.id === '74709');
    expect(dour).toEqual({
      id: '74709',
      hub: 'turnur',
      hubSignature: 'BDT-638',
      exitSignature: 'WZB-228',
      exitSystemId: 30003807,
      exitSystemName: 'Dour',
      exitClass: 'ls',
      exitRegionName: 'Placid',
      wormholeType: 'N944',
      maxShipSize: 'capital',
      expiresAt: Date.parse('2026-09-30T13:20:08.000Z'),
    });
  });

  it('reads Thera as a hub and a wormhole-space exit class', () => {
    const j120704 = parseEveScoutSignatures(fixture).find((c) => c.id === '74721');
    expect(j120704?.hub).toBe('thera');
    expect(j120704?.exitClass).toBe('c2');
    expect(j120704?.maxShipSize).toBe('large');
  });

  it('drops malformed entries, non-wormholes and unknown hubs rather than guessing', () => {
    const [good] = fixture;
    const body = [
      good,
      null,
      'nope',
      { ...good, id: 'x1', signature_type: 'combat' },
      { ...good, id: 'x2', in_system_id: undefined },
      { ...good, id: 'x3', out_system_id: 30000142 },
      { ...good, id: 'x4', expires_at: 'not a date' },
    ];
    expect(parseEveScoutSignatures(body).map((c) => c.id)).toEqual(['74709']);
    expect(parseEveScoutSignatures({ not: 'an array' })).toEqual([]);
  });

  it('keeps a connection whose optional fields are missing or unrecognised', () => {
    const [good] = fixture;
    const [parsed] = parseEveScoutSignatures([
      {
        ...good,
        max_ship_size: 'enormous',
        wh_type: null,
        in_region_name: undefined,
        in_system_class: 7,
        in_signature: null,
      },
    ]);
    expect(parsed).toMatchObject({
      maxShipSize: null,
      wormholeType: null,
      exitRegionName: null,
      exitClass: null,
      exitSignature: null,
    });
  });
});

describe('loadTheraConnections', () => {
  let requests = 0;
  let status = 200;
  const server = setupServer(
    http.get(EVE_SCOUT_SIGNATURES_URL, () => {
      requests += 1;
      return status === 200 ? HttpResponse.json(fixture) : new HttpResponse(null, { status });
    })
  );
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  beforeEach(() => {
    requests = 0;
    status = 200;
    clearEveScoutCache();
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('fetches once and serves the answer from memory for five minutes', async () => {
    const first = await loadTheraConnections(1_000_000);
    const second = await loadTheraConnections(1_000_000 + 4 * 60_000);
    expect(first.kind).toBe('ok');
    expect(second).toBe(first);
    expect(requests).toBe(1);
    await loadTheraConnections(1_000_000 + 5 * 60_000 + 1);
    expect(requests).toBe(2);
  });

  it('shares one request between callers asking at the same time', async () => {
    const [a, b] = await Promise.all([loadTheraConnections(0), loadTheraConnections(0)]);
    expect(a).toBe(b);
    expect(requests).toBe(1);
  });

  it('records when the list was fetched', async () => {
    const result = await loadTheraConnections(1_234_000);
    expect(result.kind === 'ok' && result.fetchedAt.getTime()).toBe(1_234_000);
  });

  it('answers unavailable on a failed request, and does not cache the failure', async () => {
    status = 503;
    expect(await loadTheraConnections(0)).toEqual({ kind: 'unavailable' });
    status = 200;
    expect((await loadTheraConnections(1)).kind).toBe('ok');
    expect(requests).toBe(2);
  });

  it('keeps the last good list when a refresh fails', async () => {
    const good = await loadTheraConnections(0);
    status = 503;
    expect(await loadTheraConnections(10 * 60_000)).toBe(good);
  });
});

describe('loadTheraConnections when EVE-Scout never answers', () => {
  beforeEach(() => {
    clearEveScoutCache();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('answers unavailable after the timeout, and the next ask makes a fresh request', async () => {
    const hung = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        })
    );
    vi.stubGlobal('fetch', hung);
    const first = loadTheraConnections(0);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await first).toEqual({ kind: 'unavailable' });

    const second = loadTheraConnections(1);
    expect(hung).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await second).toEqual({ kind: 'unavailable' });
  });
});

const observation = (overrides: Record<string, unknown> = {}) => ({
  id: '6401',
  created_at: '2026-12-31T11:13:23.000Z',
  observation_type: 'electric_a',
  observation_category: 'storm',
  display_name: 'Electric Storm',
  system_id: 30000533,
  system_name: 'LP1M-Q',
  ...overrides,
});

describe('parseEveScoutStorms', () => {
  it('reads a storm, its type and where and when it was reported', () => {
    expect(parseEveScoutStorms([observation()])).toEqual([
      {
        id: '6401',
        kind: 'electric',
        name: 'Electric Storm',
        systemId: 30000533,
        systemName: 'LP1M-Q',
        reportedAt: Date.parse('2026-12-31T11:13:23.000Z'),
      },
    ]);
  });

  it("keeps a storm of an unknown type, under EVE-Scout's own name", () => {
    const [storm] = parseEveScoutStorms([
      observation({ observation_type: 'void_a', display_name: 'Void Storm' }),
    ])!;
    expect(storm).toMatchObject({ kind: null, name: 'Void Storm' });
  });

  it('leaves out observations that are not storms', () => {
    expect(parseEveScoutStorms([observation({ observation_category: 'other' })])).toEqual([]);
    expect(parseEveScoutStorms([])).toEqual([]);
  });

  it('refuses a body it cannot read, so it never reads as no storm', () => {
    expect(parseEveScoutStorms({ error: 'nope' })).toBeNull();
    expect(parseEveScoutStorms([observation({ system_id: 'LP1M-Q' })])).toBeNull();
  });
});

describe('loadMetaliminalStorms', () => {
  let requests = 0;
  let status = 200;
  const server = setupServer(
    http.get(EVE_SCOUT_OBSERVATIONS_URL, () => {
      requests += 1;
      return status === 200
        ? HttpResponse.json([observation()])
        : new HttpResponse(null, { status });
    })
  );
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  beforeEach(() => {
    requests = 0;
    status = 200;
    clearEveScoutCache();
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('serves the answer from memory for an hour', async () => {
    const first = await loadMetaliminalStorms(0);
    expect(first.kind === 'ok' && first.storms).toHaveLength(1);
    expect(await loadMetaliminalStorms(59 * 60_000)).toBe(first);
    expect(requests).toBe(1);
    await loadMetaliminalStorms(60 * 60_000 + 1);
    expect(requests).toBe(2);
  });

  it('answers unavailable on a failed request, and keeps the last good list after one', async () => {
    status = 503;
    expect(await loadMetaliminalStorms(0)).toEqual({ kind: 'unavailable' });
    status = 200;
    const good = await loadMetaliminalStorms(1);
    status = 503;
    expect(await loadMetaliminalStorms(2 * 60 * 60_000)).toBe(good);
  });
});
