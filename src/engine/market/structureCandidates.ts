export const STRUCTURE_CHECK_LIMIT = 20;

const MARKET_STRUCTURE_TYPE_IDS: ReadonlySet<number> = new Set([
  35826, 35827, 35833, 35834, 35836, 40340, 47512, 47513, 47514, 47515, 47516,
]);

export interface StructurePlace {
  id: number;
  name: string;
  systemId: number;
}

export interface StructureCandidate extends StructurePlace {
  added: boolean;
}

export interface StructureScope {
  regionId: number | null;
  allowedSystems: ReadonlySet<number> | null;
  systemRegions: ReadonlyMap<number, { regionId: number }>;
  distanceOf: (systemId: number) => number | null;
}

export interface StructureSources {
  added: readonly StructurePlace[];
  visited: readonly (StructurePlace & { typeId: number })[];
  known: readonly StructurePlace[];
}

export function inStructureScope(systemId: number, scope: StructureScope): boolean {
  if (scope.allowedSystems !== null && !scope.allowedSystems.has(systemId)) return false;
  return scope.regionId === null || scope.systemRegions.get(systemId)?.regionId === scope.regionId;
}

export function pickStructures(
  sources: StructureSources,
  scope: StructureScope
): { candidates: StructureCandidate[]; skipped: number } {
  const byId = new Map<number, StructureCandidate & { rank: number }>();
  const take = (places: readonly StructurePlace[], rank: number) => {
    for (const { id, name, systemId } of places) {
      if (byId.has(id) || !inStructureScope(systemId, scope)) continue;
      byId.set(id, { id, name, systemId, added: rank === 0, rank });
    }
  };
  take(sources.added, 0);
  take(
    sources.visited.filter((place) => MARKET_STRUCTURE_TYPE_IDS.has(place.typeId)),
    1
  );
  take(sources.known, 1);
  const distance = (systemId: number) => scope.distanceOf(systemId) ?? Number.POSITIVE_INFINITY;
  const sorted = [...byId.values()].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const [near, far] = [distance(a.systemId), distance(b.systemId)];
    return near === far ? a.id - b.id : near - far;
  });
  return {
    candidates: sorted
      .slice(0, STRUCTURE_CHECK_LIMIT)
      .map(({ id, name, systemId, added }) => ({ id, name, systemId, added })),
    skipped: Math.max(0, sorted.length - STRUCTURE_CHECK_LIMIT),
  };
}
