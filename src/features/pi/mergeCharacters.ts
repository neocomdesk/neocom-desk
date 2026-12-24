import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import { sharedPlanetColonyId, type ColonyOwner } from './colonyOwners';
import type { CustomsOverrides } from './customsOverride';
import type { GoalPlannerSnapshot } from './goalPlannerSnapshot';
import type { PilotPiSkills } from './pilotPiSkills';
import { PLANET_SLOTS_MAX, planetSlots } from './planetSlotsModel';

export interface PlannerPilot {
  characterId: number;
  name: string;
  skills: PilotPiSkills;
  colonies: readonly { planet: CharacterPlanet; detail: CharacterPlanetDetail | null }[];
}

export interface PlaceFacts {
  planetNames: ReadonlyMap<number, string>;
  systemNames: ReadonlyMap<number, string>;
  securityBySystem: ReadonlyMap<number, number | null>;
}

function slotsOf({ skills, colonies }: PlannerPilot) {
  const { slots, assumed } = planetSlots(skills.interplanetaryConsolidation);
  const allowed = assumed ? Math.max(slots, colonies.length) : slots;
  return { allowed, assumed, free: allowed - colonies.length };
}

function nextBuilder(pilots: readonly PlannerPilot[]): PlannerPilot {
  const level = (pilot: PlannerPilot) => pilot.skills.commandCenterUpgrades ?? -1;
  return [...pilots].sort(
    (a, b) => Number(slotsOf(b).free > 0) - Number(slotsOf(a).free > 0) || level(b) - level(a)
  )[0];
}

export function mergeCharacters(
  own: GoalPlannerSnapshot,
  pilots: readonly PlannerPilot[],
  places: PlaceFacts
): GoalPlannerSnapshot {
  const turns = new Map<number, number>();
  const owners = new Map<number, ColonyOwner>();
  const colonies: CharacterPlanet[] = [];
  const details = new Map<number, CharacterPlanetDetail>();
  const planetNames = new Map([...places.planetNames, ...own.planetNames]);
  const planetRadiusKm = new Map(own.planetRadiusKm);
  const colonyRates: CustomsOverrides = {};

  for (const pilot of pilots) {
    const rates = own.colonyCustoms?.[pilot.characterId];
    for (const { planet, detail } of pilot.colonies) {
      const planetId = planet.planet_id;
      const turn = turns.get(planetId) ?? 0;
      turns.set(planetId, turn + 1);
      const id = sharedPlanetColonyId(planetId, turn);
      colonies.push(id === planetId ? planet : { ...planet, planet_id: id });
      if (detail) details.set(id, detail);
      owners.set(id, {
        characterId: pilot.characterId,
        characterName: pilot.name,
        planetId,
        customsSkill: pilot.skills.customs,
        commandCenterUpgrades: pilot.skills.commandCenterUpgrades,
      });
      if (rates?.[planetId] !== undefined) colonyRates[id] = rates[planetId];
      const name = planetNames.get(planetId);
      if (name !== undefined) planetNames.set(id, name);
      const radius = planetRadiusKm.get(planetId);
      if (radius !== undefined) planetRadiusKm.set(id, radius);
    }
  }

  const slots = pilots.map(slotsOf);
  const builder = nextBuilder(pilots);
  const accounting = pilots.flatMap(({ skills }) => skills.accounting ?? []);
  return {
    ...own,
    colonies,
    details,
    owners,
    planetNames,
    planetRadiusKm,
    colonyRates,
    systemNames: new Map([...places.systemNames, ...own.systemNames]),
    securityBySystem: new Map([...places.securityBySystem, ...own.securityBySystem]),
    customsSkill: builder.skills.customs,
    accountingLevel: accounting.length > 0 ? Math.max(...accounting) : null,
    crew: {
      commandCenterUpgrades: builder.skills.commandCenterUpgrades,
      slots: {
        allowed: slots.reduce((sum, each) => sum + each.allowed, 0),
        max: pilots.length * PLANET_SLOTS_MAX,
        assumed: slots.some((each) => each.assumed),
      },
    },
  };
}
