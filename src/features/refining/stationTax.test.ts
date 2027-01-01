import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadStationTax } from './stationTax';

const world = vi.hoisted(() => ({
  docked: null as number | null,
  located: true,
  marks: new Map<number, number>(),
}));

vi.mock('@/app/characterIdsWithScopes', () => ({
  characterIdsWithScopes: async () => (world.located ? [1] : []),
}));
vi.mock('@/features/character/location', () => ({
  loadCharacterPlaceRead: async () => ({ place: { stationId: world.docked } }),
}));
vi.mock('@/features/places', () => ({
  loadStationById: async () =>
    new Map([
      [10, { id: 10, name: 'Home', services: ['reprocessing'] }],
      [20, { id: 20, name: 'Far', services: ['reprocessing'] }],
      [30, { id: 30, name: 'No plant', services: [] }],
    ]),
}));
vi.mock('@/sde/npcStations', () => ({
  lookupNpcStation: async (id: number) => ({ id }),
  stationReprocessingTake: () => 0.05,
}));
vi.mock('@/features/standings/reprocessingTaxMarks', () => ({
  loadReprocessingTaxMarks: async () => world.marks,
}));

describe('loadStationTax', () => {
  beforeEach(() => {
    world.docked = 10;
    world.located = true;
    world.marks = new Map([
      [10, 2.75],
      [20, 1],
    ]);
  });

  it('takes the docked station at the pilot standing when none is picked', async () => {
    expect(await loadStationTax(1, 0)).toEqual({
      status: 'station',
      id: 10,
      name: 'Home',
      taxRate: 0.0275,
      atStanding: true,
      current: true,
    });
  });

  it('keeps a picked station over the docked one', async () => {
    expect(await loadStationTax(1, 20)).toMatchObject({ id: 20, taxRate: 0.01, current: false });
  });

  it('falls back to the base take without standings', async () => {
    world.marks = new Map();
    expect(await loadStationTax(1, 20)).toMatchObject({ taxRate: 0.05, atStanding: false });
  });

  it('says why there is no station', async () => {
    world.docked = null;
    expect(await loadStationTax(1, 0)).toEqual({ status: 'noStation' });
    world.docked = 10;
    world.located = false;
    expect(await loadStationTax(1, 0)).toEqual({ status: 'noLocation' });
    world.located = true;
    world.docked = 30;
    expect(await loadStationTax(1, 0)).toEqual({ status: 'noStation' });
  });
});
