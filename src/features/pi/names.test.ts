import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { mswServer, sdeRecords, SDE_TEST_RELEASE } from '@/test/msw';
import { SDE_API_BASE } from '@/sde/sdeApi';
import { configureEsi } from '@/esi/client';
import { db } from '@/db';
import { loadPlanetSystems } from '@/sde/loadSde';
import { loadPlanetName } from './names';

vi.mock('@/sde/loadSde', () => ({
  loadPlanetSystems: vi.fn(),
  loadStargateSystems: vi.fn(),
}));

vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystem: vi.fn(async (id: number) => (id === 30000142 ? { name: 'Jita' } : undefined)),
}));

const server = mswServer();

beforeEach(async () => {
  vi.mocked(loadPlanetSystems).mockRejectedValue(new Error('no local data'));
  configureEsi({ getToken: vi.fn(async () => 'tok') });
  await db.esiCache.clear();
});
afterEach(() => {
  configureEsi({ getToken: null });
});

describe('loadPlanetName', () => {
  it('resolves a planet name from the SDE API', async () => {
    server.use(
      ...sdeRecords({
        'mapPlanets/40000001': { solarSystemID: 30000142, typeID: 11, celestialIndex: 4 },
        'mapSolarSystems/30000142': { name: { en: 'Jita' }, securityStatus: 0.9 },
      })
    );
    expect(await loadPlanetName(40000001)).toBe('Jita IV');
  });

  it('resolves a baked planet from the bake and the baked system name, without the SDE API', async () => {
    vi.mocked(loadPlanetSystems).mockResolvedValue({ '30000142': [40000001, 11, 4] });
    const calls = { n: 0 };
    server.use(
      http.get(`${SDE_API_BASE}/*`, () => {
        calls.n += 1;
        return HttpResponse.json({ error: 'Not found' }, { status: 404 });
      })
    );
    expect(await loadPlanetName(40000001)).toBe('Jita IV');
    expect(calls.n).toBe(0);
  });

  it('returns null when unresolvable and uncached', async () => {
    server.use(
      http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/mapPlanets/40000002.json`, () =>
        HttpResponse.error()
      ),
      ...sdeRecords({})
    );
    expect(await loadPlanetName(40000002)).toBeNull();
  });
});
