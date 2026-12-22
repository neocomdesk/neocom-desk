import { describe, expect, it, vi } from 'vitest';
import { loadOwnedLocations } from './ownedScope';

const STRUCTURE = 1_000_000_000_001;

const { resolvePlace } = vi.hoisted(() => ({ resolvePlace: vi.fn() }));

vi.mock('@/features/places/resolve', () => ({ resolvePlace }));
vi.mock('@/features/places', () => ({ loadRegionName: async () => 'Domain' }));
vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystem: async (id: number) => ({ id, name: 'Ashab', regionId: 10000043 }),
}));
vi.mock('@/features/assets/assets', () => ({
  loadAllCharactersAssets: async () => ({
    entries: [
      {
        characterId: 7,
        assets: [
          {
            item_id: 1,
            type_id: 34,
            quantity: 5,
            location_id: STRUCTURE,
            location_type: 'other',
            location_flag: 'Hangar',
          },
        ],
      },
    ],
    skipped: [{ characterId: 8, name: 'Mira' }],
  }),
}));

describe('loadOwnedLocations', () => {
  it('names the Characters whose assets could not be read', async () => {
    resolvePlace.mockResolvedValue({ name: null, systemId: 30000007 });
    expect((await loadOwnedLocations()).unavailable).toEqual(['Mira']);
  });

  it('asks for a structure as the Character that holds assets there', async () => {
    resolvePlace.mockResolvedValue({ name: null, systemId: 30000007 });
    const locations = await loadOwnedLocations();
    expect(resolvePlace).toHaveBeenCalledWith(
      { locationId: STRUCTURE, kind: 'structure', characterId: 7 },
      undefined,
      { name: false, settle: true }
    );
    expect(locations.placeSystems.get(STRUCTURE)).toBe(30000007);
    expect(locations.systems).toEqual([{ id: 30000007, name: 'Ashab', regionName: 'Domain' }]);
  });
});
