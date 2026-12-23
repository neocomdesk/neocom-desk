import { createElement, useCallback, useMemo, useState, type ReactNode } from 'react';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { EMPTY_ROSTER, type Snapshot } from './colonies/coloniesSnapshot';
import type { GoalPlannerSnapshot } from './goalPlannerSnapshot';
import { mergeCharacters, type PlaceFacts, type PlannerPilot } from './mergeCharacters';
import { loadPlanetNames } from './names';
import { loadPilotPiSkills, UNKNOWN_PI_SKILLS } from './pilotPiSkills';
import type { PiRosterSnapshot, RosterRefresh } from './roster';
import { loadSystemFacts } from './systemFacts';
import { markReRead } from './snapshotLineage';
import { SharedPiSnapshot, usePiSnapshot } from './usePiSnapshot';
import { PiAdviceInputsProvider } from './usePiAdviceInputs';

export type AllColonies = Pick<Snapshot, 'roster' | 'rosterRefresh' | 'activeCharacterName'>;

export function otherPilots(
  roster: PiRosterSnapshot,
  refresh: RosterRefresh | null
): PlannerPilot[] {
  const pilots = new Map<number, PlannerPilot & { colonies: PlannerPilot['colonies'][number][] }>();
  const pilot = (characterId: number, name: string) => {
    let hit = pilots.get(characterId);
    if (!hit) {
      const skills = refresh?.skills.get(characterId) ?? UNKNOWN_PI_SKILLS;
      pilots.set(characterId, (hit = { characterId, name, skills, colonies: [] }));
    }
    return hit;
  };
  for (const { characterId, characterName, planet, detail } of roster.colonies) {
    pilot(characterId, characterName).colonies.push({ planet, detail });
  }
  for (const { characterId, name } of roster.noColonies) pilot(characterId, name);
  return [...pilots.values()].sort((a, b) => a.characterId - b.characterId);
}

const NO_PLACES = '[[],[]]';

const NOTHING_READ: AllColonies = {
  roster: EMPTY_ROSTER,
  rosterRefresh: null,
  activeCharacterName: null,
};

const uniqueIds = (ids: number[]) => [...new Set(ids)].sort((a, b) => a - b);

async function loadPlaces(key: string): Promise<PlaceFacts> {
  const [systemIds, planetIds] = JSON.parse(key) as [number[], number[]];
  const [systems, planetNames] = await Promise.all([
    loadSystemFacts(systemIds),
    loadPlanetNames(planetIds),
  ]);
  return { ...systems, planetNames };
}

function useSettled(data: AllColonies | null, failed: boolean): AllColonies | null {
  const ready = data?.rosterRefresh || failed ? (data ?? NOTHING_READ) : null;
  const [last, setLast] = useState(ready);
  if (ready && ready !== last) setLast(ready);
  return ready ?? last;
}

function useMergedSnapshot(
  characterId: number,
  own: GoalPlannerSnapshot | null,
  data: AllColonies | null,
  failed: boolean
): GoalPlannerSnapshot | null {
  const all = useSettled(data, failed);
  const [lineage] = useState(() => ({}));
  const nowMs = own?.nowMs ?? 0;
  const loadSkills = useCallback(
    () => loadPilotPiSkills(characterId, nowMs).catch(() => UNKNOWN_PI_SKILLS),
    [characterId, nowMs]
  );
  const skills = useKeyedLoad(own ? String(characterId) : null, loadSkills).data;

  const others = useMemo(() => (all ? otherPilots(all.roster, all.rosterRefresh) : null), [all]);
  const placesKey = useMemo(() => {
    if (!others) return null;
    const planets = others.flatMap(({ colonies }) => colonies.map(({ planet }) => planet));
    return JSON.stringify([
      uniqueIds(planets.map((planet) => planet.solar_system_id)),
      uniqueIds(planets.map((planet) => planet.planet_id)),
    ]);
  }, [others]);
  const load = useCallback(() => loadPlaces(placesKey ?? NO_PLACES), [placesKey]);
  const places = useKeptLoad(useKeyedLoad(placesKey, load)).data;

  return useMemo(() => {
    if (!own || !all || !others || !skills || !places) return null;
    const active: PlannerPilot = {
      characterId,
      name: all.activeCharacterName ?? String(characterId),
      skills,
      colonies: own.colonies.map((planet) => ({
        planet,
        detail: own.details.get(planet.planet_id) ?? null,
      })),
    };
    const merged = mergeCharacters(own, [active, ...others], places);
    markReRead(merged, lineage);
    return merged;
  }, [own, all, others, skills, places, characterId, lineage]);
}

export function AllCharactersProvider({
  characterId,
  data,
  failed,
  reloadKey,
  children,
}: {
  characterId: number;
  data: AllColonies | null;
  failed: boolean;
  reloadKey: number;
  children: ReactNode;
}) {
  const own = usePiSnapshot(characterId, reloadKey);
  const snapshot = useMergedSnapshot(characterId, own.snapshot, data, failed);
  return createElement(
    SharedPiSnapshot.Provider,
    { value: { characterId, state: { ...own, snapshot } } },
    createElement(PiAdviceInputsProvider, { characterId, reloadKey, children })
  );
}
