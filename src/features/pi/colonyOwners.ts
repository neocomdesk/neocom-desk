export interface ColonyOwner {
  characterId: number;
  characterName: string;
  planetId: number;
  customsSkill: number | null;
  commandCenterUpgrades: number | null;
}

export type ColonyOwners = ReadonlyMap<number, ColonyOwner>;

export interface ColonyScope {
  characterIds: ReadonlySet<number>;
  keyOf: (colonyId: number) => string;
}

const SAME_PLANET_STEP = 1_000_000_000;

export function sharedPlanetColonyId(planetId: number, turn: number): number {
  return planetId + turn * SAME_PLANET_STEP;
}

export const colonyKey = (characterId: number, planetId: number): string =>
  `${characterId}:${planetId}`;

export function colonyScope(owners: ColonyOwners | undefined, characterId: number): ColonyScope {
  const pilots = [...(owners?.values() ?? [])].map((owner) => owner.characterId);
  return {
    characterIds: new Set([characterId, ...pilots]),
    keyOf: (colonyId) => {
      const owner = owners?.get(colonyId);
      return owner
        ? colonyKey(owner.characterId, owner.planetId)
        : colonyKey(characterId, colonyId);
    },
  };
}
