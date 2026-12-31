import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { writeCached } from '@/esi/cache';
import type { CharacterPlanetDetail } from '@/esi/endpoints';
import { HOUR_MS } from '@/lib/age';
import { seedCharacter, seedGrant } from '@/test/seed';
import { loadColonyMakers } from './colonyMakers';

vi.mock('@/sde/loadSde', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  return {
    loadPi: vi.fn(async () =>
      JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8'))
    ),
  };
});
vi.mock('./names', () => ({
  readCachedPlanetNames: vi.fn(async () => new Map([[101, 'Efa III']])),
}));

const PLANETS_SCOPE = 'esi-planets.manage_planets.v1';
const ACTIVE = 90;
const ALT = 91;
const pi = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8'));
const OXYGEN = 3683;
const NOBLE_GAS = 2310;
const OXYGEN_SCHEMATIC: number = pi.schematics[OXYGEN].schematicId;

const planet = (planetId: number) => ({
  solar_system_id: 30000142,
  planet_id: planetId,
  planet_type: 'gas' as const,
  owner_id: 1,
  last_update: '2026-08-30T00:00:00Z',
  upgrade_level: 3,
  num_pins: 2,
});

function detail(expiresInHours: number): CharacterPlanetDetail {
  return {
    links: [],
    routes: [],
    pins: [
      {
        pin_id: 1,
        type_id: 2848,
        latitude: 0,
        longitude: 0,
        install_time: new Date(Date.now() - 500 * HOUR_MS).toISOString(),
        expiry_time: new Date(Date.now() + expiresInHours * HOUR_MS).toISOString(),
        extractor_details: {
          heads: [{ head_id: 0, latitude: 0, longitude: 0 }],
          product_type_id: NOBLE_GAS,
          qty_per_cycle: 6000,
          cycle_time: 1800,
        },
      },
      { pin_id: 2, type_id: 2492, latitude: 0, longitude: 0, schematic_id: OXYGEN_SCHEMATIC },
    ],
  };
}

async function cacheColony(characterId: number, planetId: number, expiresInHours = 40) {
  await writeCached(characterId, 'planets', [planet(planetId)], Date.now());
  await writeCached(characterId, `planet:${planetId}`, detail(expiresInHours), Date.now());
}

async function character(characterId: number, name: string) {
  await seedCharacter(characterId, name);
  await seedGrant(characterId, [PLANETS_SCOPE]);
}

beforeEach(async () => {
  await db.characters.clear();
  await db.tokens.clear();
  await db.esiCache.clear();
  await character(ACTIVE, 'Active Pilot');
  await character(ALT, 'Alt Pilot');
});

describe('loadColonyMakers', () => {
  it('names the planet whose factory makes the product', async () => {
    await cacheColony(ACTIVE, 101);
    const makers = await loadColonyMakers(ACTIVE, false);
    expect(makers.get(OXYGEN)).toEqual([{ planetId: 101, planetName: 'Efa III', owner: null }]);
    expect(makers.has(NOBLE_GAS)).toBe(false);
  });

  it('still counts a colony whose extractor has expired, as the PI Map does', async () => {
    await cacheColony(ACTIVE, 101, -200);
    const makers = await loadColonyMakers(ACTIVE, false);
    expect(makers.get(OXYGEN)).toHaveLength(1);
  });

  it('adds other Characters only when the PI scope covers them', async () => {
    await cacheColony(ACTIVE, 101);
    await cacheColony(ALT, 102);
    expect((await loadColonyMakers(ACTIVE, false)).get(OXYGEN)).toHaveLength(1);
    expect((await loadColonyMakers(ACTIVE, true)).get(OXYGEN)).toEqual([
      { planetId: 101, planetName: 'Efa III', owner: null },
      { planetId: 102, planetName: null, owner: 'Alt Pilot' },
    ]);
  });

  it('is empty when no colony is cached', async () => {
    await expect(loadColonyMakers(ACTIVE, true)).resolves.toEqual(new Map());
  });

  it('skips a colony whose detail is not cached', async () => {
    await writeCached(ACTIVE, 'planets', [planet(101)], Date.now());
    await expect(loadColonyMakers(ACTIVE, false)).resolves.toEqual(new Map());
  });
});
