export interface ColonyOwner {
  characterId: number;
  characterName: string;
  planetId: number;
  customsSkill: number | null;
  commandCenterUpgrades: number | null;
}

export type ColonyOwners = ReadonlyMap<number, ColonyOwner>;

export type ColonyRef = Pick<ColonyOwner, 'characterId' | 'planetId'>;

export interface ColonyScope {
  characterIds: ReadonlySet<number>;
  refOf: (colonyId: number) => ColonyRef;
  keyOf: (colonyId: number) => string;
}

const SAME_PLANET_STEP = 1_000_000_000;

export function sharedPlanetColonyId(planetId: number, turn: number): number {
  return planetId + turn * SAME_PLANET_STEP;
}

export const colonyKey = (characterId: number, planetId: number): string =>
  `${characterId}:${planetId}`;

export function colonyScope(owners: ColonyOwners | undefined, characterId: number): ColonyScope {
  const others = [...(owners?.values() ?? [])].map((owner) => owner.characterId);
  const refOf = (colonyId: number): ColonyRef =>
    owners?.get(colonyId) ?? { characterId, planetId: colonyId };
  return {
    characterIds: new Set([characterId, ...others]),
    refOf,
    keyOf: (colonyId) => {
      const ref = refOf(colonyId);
      return colonyKey(ref.characterId, ref.planetId);
    },
  };
}
