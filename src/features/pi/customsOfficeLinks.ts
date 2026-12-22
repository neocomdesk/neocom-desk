import { useCallback } from 'react';
import { isId } from '@/engine/guards';
import { parseCharacterKeyedRecord } from '@/lib/characterKeyedRecord';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { createSyncedSetting } from '@/lib/useSyncedSetting';
import { loadCharacterPlanets } from './data';
import { loadPlanetName } from './names';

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
  name: string | null;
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
  const planets = await Promise.all(
    [...typeById].map(async ([planetId, planetType]) => ({
      planetId,
      planetType,
      name: await loadPlanetName(planetId).catch(() => null),
    }))
  );
  return {
    planets: planets.sort((a, b) =>
      (a.name ?? '').localeCompare(b.name ?? '', undefined, { numeric: true })
    ),
    incomplete: reads.some(({ cached }) => !cached),
  };
}

async function loadPlanetNames(planetIds: readonly number[]): Promise<ReadonlyMap<number, string>> {
  const names = new Map<number, string>();
  await Promise.all(
    planetIds.map(async (id) => {
      const name = await loadPlanetName(id).catch(() => null);
      if (name) names.set(id, name);
    })
  );
  return names;
}

export function useLinkedPlanetLabel(links: CustomsOfficeLinks): (planetId: number) => string {
  const key = [...new Set(Object.values(links))].sort((a, b) => a - b).join(',');
  const load = useCallback(() => loadPlanetNames(key.split(',').map(Number)), [key]);
  const names = useKeptLoad(useKeyedLoad(key || null, load)).data;
  return useCallback((planetId) => names?.get(planetId) ?? `#${planetId}`, [names]);
}
