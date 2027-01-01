import { characterIdsWithScopes } from '@/app/characterIdsWithScopes';
import { LOCATION_SCOPE } from '@/features/character/characterWhereabouts';
import { loadCharacterPlaceRead } from '@/features/character/location';
import { loadStationById } from '@/features/places';
import { loadReprocessingTaxMarks } from '@/features/standings/reprocessingTaxMarks';
import { lookupNpcStation, stationReprocessingTake } from '@/sde/npcStations';

export interface StationTax {
  id: number;
  name: string;
  taxRate: number;
  atStanding: boolean;
  current: boolean;
}

export type StationTaxRead =
  ({ status: 'station' } & StationTax) | { status: 'noStation' | 'noLocation' | 'failed' };

export async function loadReprocessingStations(): Promise<{ id: number; name: string }[]> {
  const stations = await loadStationById();
  return [...stations.values()].filter((station) => station.services.includes('reprocessing'));
}

async function dockedStationId(characterId: number): Promise<number | null | undefined> {
  const located = await characterIdsWithScopes([LOCATION_SCOPE], [characterId]);
  if (located.length === 0) return undefined;
  const read = await loadCharacterPlaceRead(characterId).catch(() => null);
  return read?.place ? read.place.stationId : undefined;
}

export async function loadStationTax(
  characterId: number | null,
  pinnedStationId: number
): Promise<StationTaxRead> {
  const docked = characterId === null ? undefined : await dockedStationId(characterId);
  const stationId = pinnedStationId || docked;
  if (!stationId) return { status: docked === undefined ? 'noLocation' : 'noStation' };
  const station = (await loadStationById()).get(stationId);
  const entry = await lookupNpcStation(stationId);
  if (entry === undefined) return { status: 'failed' };
  if (!station?.services.includes('reprocessing') || !entry) return { status: 'noStation' };
  const marks =
    characterId === null
      ? null
      : await loadReprocessingTaxMarks(characterId, [stationId]).catch(() => null);
  const atStandingPct = marks?.get(stationId);
  return {
    status: 'station',
    id: stationId,
    name: station.name,
    taxRate: atStandingPct === undefined ? stationReprocessingTake(entry) : atStandingPct / 100,
    atStanding: atStandingPct !== undefined,
    current: stationId === docked,
  };
}
