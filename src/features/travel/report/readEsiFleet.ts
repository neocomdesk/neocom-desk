import type { FleetMember } from '@/engine/pilotList/fleetPaste';
import { getCharacterFleet, getFleetMembers } from '@/esi/endpoints';
import { EsiError } from '@/esi/errors';
import { resolveNames } from '@/features/character/names';
import { lookupSolarSystem } from '@/sde/solarSystems';

export type EsiFleet =
  { kind: 'none' } | { kind: 'member' } | { kind: 'boss'; members: FleetMember[] };

export async function readEsiFleet(characterId: number): Promise<EsiFleet | null> {
  try {
    const { data: fleet } = await getCharacterFleet(characterId);
    if (!fleet) return null;
    if (fleet.fleet_boss_id !== characterId) return { kind: 'member' };
    const { data: read } = await getFleetMembers(characterId, fleet.fleet_id);
    if (!read) return null;
    if (read.every((member) => member.character_id === characterId)) return { kind: 'none' };
    const systemIds = [...new Set(read.map((member) => member.solar_system_id))];
    const [names, systems] = await Promise.all([
      resolveNames(read.map((member) => member.character_id)),
      Promise.all(systemIds.map(async (id) => [id, (await lookupSolarSystem(id))?.name] as const)),
    ]);
    const systemNames = new Map(systems);
    return {
      kind: 'boss',
      members: read.flatMap((member) => {
        const name = names.get(member.character_id);
        if (name === undefined) return [];
        const system =
          member.station_id === undefined ? systemNames.get(member.solar_system_id) : undefined;
        return [{ name, system: system ?? null, shipTypeId: member.ship_type_id }];
      }),
    };
  } catch (error) {
    return error instanceof EsiError && error.status === 404 ? { kind: 'none' } : null;
  }
}
