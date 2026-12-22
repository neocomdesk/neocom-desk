import { useCallback } from 'react';
import { isId } from '@/engine/guards';
import { parseCharacterKeyedRecord } from '@/lib/characterKeyedRecord';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { createSyncedSetting } from '@/lib/useSyncedSetting';
import { loadCharacterPlanets } from './data';
import { readCachedPlanetNames } from './names';

export type CustomsOfficeLinks = Readonly<Record<number, number>>;

export function parseCustomsOfficeLinks(raw: unknown): CustomsOfficeLinks {
  return parseCharacterKeyedRecord(raw, (value) => (isId(value) ? value : null)) ?? {};
}

export const useCustomsOfficeLinks = createSyncedSetting<CustomsOfficeLinks>({
  key: 'sync.customsOfficeLinks',
  defaultValue: {},
  parse: parseCustomsOfficeLinks,
});

export async function saveCustomsOfficeLink(
  locationId: number,
  planetId: number | null
): Promise<void> {
  await useCustomsOfficeLinks.getState().hydrate();
  const { value, setValue } = useCustomsOfficeLinks.getState();
  const next = { ...value };
  if (planetId === null) delete next[locationId];
  else next[locationId] = planetId;
  await setValue(next);
}

export function useCustomsOfficeLinkMap(): CustomsOfficeLinks {
  useHydratedStore(useCustomsOfficeLinks);
  return useCustomsOfficeLinks((state) => state.value);
}

export interface PlanetChoice {
  planetId: number;
  planetType: string;
  name: string;
}

export interface PlanetChoices {
  planets: PlanetChoice[];
  incomplete: boolean;
}

export async function loadPlanetChoices(characterIds: readonly number[]): Promise<PlanetChoices> {
  const reads = await Promise.all(characterIds.map((id) => loadCharacterPlanets(id)));
  const typeById = new Map(
    reads.flatMap(({ cached }) =>
      (cached?.data ?? []).map((planet) => [planet.planet_id, planet.planet_type] as const)
    )
  );
  const names = await readCachedPlanetNames([...typeById.keys()]);
  const planets = [...typeById].map(([planetId, planetType]) => ({
    planetId,
    planetType,
    name: names.get(planetId) ?? `#${planetId}`,
  }));
  return {
    planets: planets.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    incomplete: reads.some(({ cached }) => !cached),
  };
}

export function useLinkedPlanetLabel(links: CustomsOfficeLinks): (planetId: number) => string {
  const key = [...new Set(Object.values(links))].sort((a, b) => a - b).join(',');
  const load = useCallback(() => readCachedPlanetNames(key.split(',').map(Number)), [key]);
  const names = useKeptLoad(useKeyedLoad(key || null, load)).data;
  return useCallback((planetId) => names?.get(planetId) ?? `#${planetId}`, [names]);
}
