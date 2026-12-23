import { salesTaxPct } from '@/engine/industry/fees';
import type { PlanAdvice, PlanAdviceInput } from '../planAdviceModel';
import { buildPlanAdvice } from '../planAdviceModel';
import { askAdvice } from '../planAdviceAsync';
import { UNKNOWN_PI_SKILLS, type PilotPiSkills } from '../pilotPiSkills';
import type { RosterColony, RosterSkills } from '../roster';
import type { RowAdvice } from './coloniesModel';

export interface AltCharacterAdvice {
  byPlanetId: ReadonlyMap<number, RowAdvice>;
  makesPerDay: number | null;
}

const UNKNOWN_ACCOUNTING_LEVEL = 0;
const NO_SKILLS: RosterSkills = new Map();

export function groupAltColonies(
  colonies: readonly RosterColony[],
  securityBySystem: ReadonlyMap<number, number | null>
): ReadonlyMap<number, readonly RosterColony[]> {
  const byCharacter = new Map<number, RosterColony[]>();
  for (const colony of colonies) {
    if (securityBySystem.get(colony.planet.solar_system_id) == null) continue;
    const list = byCharacter.get(colony.characterId);
    if (list) list.push(colony);
    else byCharacter.set(colony.characterId, [colony]);
  }
  return byCharacter;
}

function altInput(
  input: PlanAdviceInput,
  owned: readonly RosterColony[],
  securityBySystem: ReadonlyMap<number, number | null>,
  skills: PilotPiSkills
): PlanAdviceInput {
  const details = new Map(
    owned.flatMap((colony) => (colony.detail ? [[colony.planet.planet_id, colony.detail]] : []))
  );
  return {
    ...input,
    snapshot: {
      ...input.snapshot,
      colonies: owned.map((colony) => colony.planet),
      details,
      securityBySystem,
      customsSkill: skills.customs,
      colonyRates: input.snapshot.colonyCustoms?.[owned[0].characterId],
    },
    books: {
      ...input.books,
      salesTaxPct: salesTaxPct(skills.accounting ?? UNKNOWN_ACCOUNTING_LEVEL),
    },
    skills: {
      commandCenterUpgrades: skills.commandCenterUpgrades,
      interplanetaryConsolidation: skills.interplanetaryConsolidation,
    },
    whatIfTypes: undefined,
  };
}

function toAltAdvice(advice: PlanAdvice): AltCharacterAdvice {
  return {
    byPlanetId: new Map(
      advice.colonies.map((colony) => [
        colony.planetId,
        { quickWins: colony.quickWins, todayPerDay: colony.todayPerDay },
      ])
    ),
    makesPerDay: advice.totals.todayPerDay,
  };
}

const NO_FIGURE: AltCharacterAdvice = { byPlanetId: new Map(), makesPerDay: null };

export function buildOneAltAdvice(
  input: PlanAdviceInput,
  owned: readonly RosterColony[],
  securityBySystem: ReadonlyMap<number, number | null>,
  skills: PilotPiSkills = UNKNOWN_PI_SKILLS
): AltCharacterAdvice {
  try {
    return toAltAdvice(buildPlanAdvice(altInput(input, owned, securityBySystem, skills)));
  } catch {
    return NO_FIGURE;
  }
}

export async function askOneAltAdvice(
  input: PlanAdviceInput,
  owned: readonly RosterColony[],
  securityBySystem: ReadonlyMap<number, number | null>,
  skills: PilotPiSkills = UNKNOWN_PI_SKILLS
): Promise<AltCharacterAdvice> {
  try {
    return toAltAdvice(await askAdvice(altInput(input, owned, securityBySystem, skills)));
  } catch {
    return NO_FIGURE;
  }
}

export function buildAltAdvice(
  input: PlanAdviceInput,
  colonies: readonly RosterColony[],
  securityBySystem: ReadonlyMap<number, number | null>,
  rosterSkills: RosterSkills = NO_SKILLS
): ReadonlyMap<number, AltCharacterAdvice> {
  const result = new Map<number, AltCharacterAdvice>();
  for (const [characterId, owned] of groupAltColonies(colonies, securityBySystem)) {
    result.set(
      characterId,
      buildOneAltAdvice(input, owned, securityBySystem, rosterSkills.get(characterId))
    );
  }
  return result;
}
