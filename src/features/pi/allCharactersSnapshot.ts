import { createElement, useCallback, useMemo, useState, type ReactNode } from 'react';
import { loadSystemNameAndSecurity } from '@/features/character/systemSecurity';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { EMPTY_ROSTER, type Snapshot } from './colonies/coloniesSnapshot';
import type { GoalPlannerSnapshot } from './goalPlannerSnapshot';
import { mergeCharacters, type PlannerPilot } from './mergeCharacters';
import { loadPilotPiSkills, UNKNOWN_PI_SKILLS } from './pilotPiSkills';
import type { PiRosterSnapshot, RosterRefresh } from './roster';
import { markReRead } from './snapshotLineage';
import { SharedPiSnapshot, usePiSnapshot } from './usePiSnapshot';
import { PiAdviceInputsProvider } from './usePiAdviceInputs';

export type AllColonies = Pick<
  Snapshot,
  'roster' | 'rosterRefresh' | 'planetNames' | 'activeCharacterName'
>;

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

const NOTHING_READ: AllColonies = {
  roster: EMPTY_ROSTER,
  rosterRefresh: null,
  planetNames: new Map(),
  activeCharacterName: null,
};

async function loadSystems(ids: readonly number[]) {
  const systems = await Promise.all(
    ids.map((id) => loadSystemNameAndSecurity(id).catch(() => ({ name: null, security: null })))
  );
  return {
    systemNames: new Map(ids.flatMap((id, i) => (systems[i].name ? [[id, systems[i].name]] : []))),
    securityBySystem: new Map(ids.map((id, i) => [id, systems[i].security])),
  };
}

function useSettled(data: AllColonies | null, loading: boolean): AllColonies | null {
  const ready = data?.rosterRefresh || !loading ? (data ?? NOTHING_READ) : null;
  const [last, setLast] = useState(ready);
  if (ready && ready !== last) setLast(ready);
  return ready ?? last;
}

function useMergedSnapshot(
  characterId: number,
  own: GoalPlannerSnapshot | null,
  data: AllColonies | null,
  loading: boolean
): GoalPlannerSnapshot | null {
  const all = useSettled(data, loading);
  const [lineage] = useState(() => ({}));
  const nowMs = own?.nowMs ?? 0;
  const loadSkills = useCallback(
    () => loadPilotPiSkills(characterId, nowMs).catch(() => UNKNOWN_PI_SKILLS),
    [characterId, nowMs]
  );
  const skills = useKeyedLoad(own ? String(characterId) : null, loadSkills).data;

  const others = useMemo(() => (all ? otherPilots(all.roster, all.rosterRefresh) : null), [all]);
  const systemKey = useMemo(() => {
    const ids = (others ?? []).flatMap(({ colonies }) =>
      colonies.map(({ planet }) => planet.solar_system_id)
    );
    return [...new Set(ids)].sort((a, b) => a - b).join(',');
  }, [others]);
  const loadPlaces = useCallback(
    () => loadSystems(systemKey === '' ? [] : systemKey.split(',').map(Number)),
    [systemKey]
  );
  const places = useKeptLoad(useKeyedLoad(others ? `systems:${systemKey}` : null, loadPlaces)).data;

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
    const merged = mergeCharacters(own, [active, ...others], {
      ...places,
      planetNames: all.planetNames,
    });
    markReRead(merged, lineage);
    return merged;
  }, [own, all, others, skills, places, characterId, lineage]);
}

export function AllCharactersProvider({
  characterId,
  data,
  loading,
  reloadKey,
  children,
}: {
  characterId: number;
  data: AllColonies | null;
  loading: boolean;
  reloadKey: number;
  children: ReactNode;
}) {
  const own = usePiSnapshot(characterId, reloadKey);
  const snapshot = useMergedSnapshot(characterId, own.snapshot, data, loading);
  const value = useMemo(
    () => ({ characterId, state: { ...own, snapshot } }),
    [characterId, own, snapshot]
  );
  return createElement(
    SharedPiSnapshot.Provider,
    { value },
    createElement(PiAdviceInputsProvider, { characterId, reloadKey, children })
  );
}
