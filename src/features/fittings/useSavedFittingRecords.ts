import { useLiveQuery } from 'dexie-react-hooks';
import { db, type FittingRecord } from '@/db';

export function useSavedFittingRecords(characterId: number | null): FittingRecord[] | undefined {
  const result = useLiveQuery(
    async () => ({
      characterId,
      records:
        characterId === null
          ? []
          : await db.fittings.where('characterId').equals(characterId).toArray(),
    }),
    [characterId]
  );
  return result?.characterId === characterId ? result.records : undefined;
}
