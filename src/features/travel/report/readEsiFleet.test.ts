import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EsiError } from '@/esi/errors';

const mocks = vi.hoisted(() => ({ fleet: vi.fn(), members: vi.fn() }));
vi.mock('@/esi/endpoints', () => ({
  getCharacterFleet: mocks.fleet,
  getFleetMembers: mocks.members,
}));
vi.mock('@/features/character/names', () => ({
  resolveNames: async () =>
    new Map([
      [1, 'Me'],
      [2, 'Vex Harrow'],
      [3, 'Mira Sol'],
    ]),
}));
vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystem: async (id: number) => (id === 30002537 ? { id, name: 'Amamake' } : null),
}));

import { readEsiFleet } from './readEsiFleet';

const member = (character_id: number, extra = {}) => ({
  character_id,
  ship_type_id: 11,
  solar_system_id: 30002537,
  ...extra,
});

describe('readEsiFleet', () => {
  beforeEach(() => {
    mocks.fleet.mockReset().mockResolvedValue({ data: { fleet_id: 9, fleet_boss_id: 1 } });
    mocks.members.mockReset().mockResolvedValue({ data: [member(1), member(2)] });
  });

  it('gives the boss every pilot with ship and system, and a docked one no system', async () => {
    mocks.members.mockResolvedValue({
      data: [member(1), member(2), member(3, { station_id: 60003760 })],
    });
    expect(await readEsiFleet(1)).toEqual({
      kind: 'boss',
      members: [
        { name: 'Me', system: 'Amamake', shipTypeId: 11 },
        { name: 'Vex Harrow', system: 'Amamake', shipTypeId: 11 },
        { name: 'Mira Sol', system: null, shipTypeId: 11 },
      ],
    });
  });

  it('never asks for the pilots when someone else is boss', async () => {
    expect(await readEsiFleet(2)).toEqual({ kind: 'member' });
    expect(mocks.members).not.toHaveBeenCalled();
  });

  it('reads no fleet and a fleet of one as none', async () => {
    mocks.members.mockResolvedValue({ data: [member(1)] });
    expect(await readEsiFleet(1)).toEqual({ kind: 'none' });
    mocks.fleet.mockRejectedValue(new EsiError(404, 'Character is not in a fleet'));
    expect(await readEsiFleet(1)).toEqual({ kind: 'none' });
  });

  it('says it does not know when EVE cannot be reached', async () => {
    mocks.fleet.mockRejectedValue(new EsiError(502, 'bad gateway'));
    expect(await readEsiFleet(1)).toBeNull();
  });
});
