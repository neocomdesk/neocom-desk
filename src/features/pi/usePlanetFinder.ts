import { useCurrentSystem } from '@/features/route/currentSystem';
import { useCallback, useMemo } from 'react';
import type { PlanetType } from '@/engine/pi/goalTypes';
import {
  nearestSystemsWithPlanetTypes,
  type NearestPlanetTypesResult,
} from '@/engine/pi/nearestPlanetTypes';
import { loadPiSystemPlanets } from '@/sde/loadSde';
import { loadJumpGraph } from '@/sde/jumpGraph';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { colonySystemsByPlanets, type ColonySystem } from './sellRoute';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useFinderOriginPicks, type FinderOriginPick } from './finderOriginPref';

export const FINDER_MAX_JUMPS = 12;
export const FINDER_LIMIT = 5;

export interface FinderOrigin {
  status: 'loading' | 'known' | 'unknown';
  systemId: number | null;
  name: string | null;
  security: number | null;
  colonySystems: ColonySystem[];
  currentSystemId: number | null;
  currentSystemName: string | null;
  pick: (origin: FinderOriginPick) => void;
}

export function finderOriginSystem(
  pick: FinderOriginPick | null,
  colonySystems: readonly ColonySystem[],
  currentSystemId: number | null
): number | null {
  if (typeof pick === 'number') return pick;
  const home = colonySystems[0]?.systemId ?? null;
  return pick === 'current' ? (currentSystemId ?? home) : (home ?? currentSystemId);
}

export function useFinderOrigin(
  characterId: number,
  colonySystemIds: readonly number[]
): FinderOrigin {
  const current = useCurrentSystem();
  const picks = useFinderOriginPicks((state) => state.value);
  const setPicks = useFinderOriginPicks((state) => state.setValue);
  const hydrated = useHydratedStore(useFinderOriginPicks);
  const stored = picks[String(characterId)] ?? null;
  const colonySystems = colonySystemsByPlanets(colonySystemIds);
  const needsCurrent = stored === 'current' || (stored === null && colonySystems.length === 0);
  const waiting = !hydrated || (needsCurrent && !current.loaded);
  const systemId = waiting ? null : finderOriginSystem(stored, colonySystems, current.systemId);
  const systems = useKeyedLoad('systems', loadSolarSystemsById);
  const loading = waiting || systems.status === 'loading';
  const entry = systemId === null ? undefined : systems.data?.get(systemId);
  return {
    status: loading ? 'loading' : systemId === null ? 'unknown' : 'known',
    systemId: loading ? null : systemId,
    name: entry?.name ?? null,
    security: entry?.security ?? null,
    colonySystems,
    currentSystemId: current.systemId,
    currentSystemName:
      current.systemId === null ? null : (systems.data?.get(current.systemId)?.name ?? null),
    pick: (origin) => void setPicks({ ...picks, [String(characterId)]: origin }),
  };
}

export interface FoundSystem extends NearestPlanetTypesResult {
  name: string | null;
}

export type FinderState =
  { status: 'loading' } | { status: 'failed' } | { status: 'ready'; systems: FoundSystem[] };

export function usePlanetFinder(args: {
  originSystemId: number | null;
  types: readonly PlanetType[];
  highsecOnly: boolean;
}): FinderState {
  const { originSystemId, highsecOnly } = args;
  const typesKey = args.types.join(',');
  const loader = useCallback(async (): Promise<FoundSystem[]> => {
    if (originSystemId === null) return [];
    const [graph, systemPlanets, systems] = await Promise.all([
      loadJumpGraph(),
      loadPiSystemPlanets(),
      loadSolarSystemsById(),
    ]);
    if (!graph || !systems || !systemPlanets) throw new Error('planet finder data unavailable');
    const found = nearestSystemsWithPlanetTypes({
      originSystemId,
      planetTypes: typesKey.split(',') as PlanetType[],
      maxJumps: FINDER_MAX_JUMPS,
      graph,
      securityOf: (id) => systems.get(id)?.security,
      systemPlanets,
      highsecOnly,
      limit: FINDER_LIMIT,
    });
    return found.map((system) => ({
      ...system,
      name: systems.get(system.systemId)?.name ?? null,
    }));
  }, [originSystemId, typesKey, highsecOnly]);
  const load = useKeyedLoad(
    `${originSystemId}|${typesKey}|${highsecOnly}`,
    loader,
    originSystemId === null || typesKey === ''
  );
  return useMemo<FinderState>(
    () =>
      load.status === 'ready'
        ? { status: 'ready', systems: load.data }
        : load.status === 'failed'
          ? { status: 'failed' }
          : { status: 'loading' },
    [load.status, load.data]
  );
}
