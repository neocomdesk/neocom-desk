import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type PlanetRichnessRecord } from '@/db';
import { colonyKey, colonyScope, type ColonyOwners } from './colonyOwners';
import type { RichnessByPlanet } from './effectiveResources';

export { effectiveLocalResources, type RichnessByPlanet } from './effectiveResources';

export function usePlanetRichness(
  characterId: number | null,
  owners?: ColonyOwners
): RichnessByPlanet | null {
  const pilots = useMemo(
    () => (characterId === null ? [] : [...colonyScope(owners, characterId).characterIds]),
    [characterId, owners]
  );
  const wanted = pilots.join(',');
  const read = useLiveQuery(
    async (): Promise<{ of: string; rows: PlanetRichnessRecord[] }> => ({
      of: wanted,
      rows: await db.planetRichness.where('characterId').anyOf(pilots).toArray(),
    }),
    [wanted]
  );
  const rows = read?.of === wanted ? read.rows : undefined;
  return useMemo(() => {
    if (rows === undefined) return null;
    if (!owners) return new Map(rows.map((row) => [row.planetId, row.order]));
    const picks = new Map(rows.map((row) => [colonyKey(row.characterId, row.planetId), row.order]));
    return new Map(
      [...owners].flatMap(([id, owner]) => {
        const order = picks.get(colonyKey(owner.characterId, owner.planetId));
        return order ? [[id, order] as const] : [];
      })
    );
  }, [rows, owners]);
}
