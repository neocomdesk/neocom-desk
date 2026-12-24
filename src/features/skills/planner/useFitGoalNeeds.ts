import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type FittingRecord } from '@/db';
import { decodeFittingShare } from '@/engine/fittings/fittingShare';
import { fittingNeededSkills } from '@/engine/fitGoal';
import { fittingRequirementTypeIds } from '@/engine/fittings/skillGaps';
import { shareToFitting } from '@/engine/fittings/shareMapper';
import type { PlanEntry } from '@/engine/types';
import { loadRequirementsForTypes } from '@/features/fittings/skillRequirements';
import { useReconnectCount } from '@/stores/network';

export interface FitGoalNeed {
  id: string;
  name: string;
  needed: PlanEntry[];
}

async function loadNeed(record: FittingRecord): Promise<FitGoalNeed | null> {
  const decoded = await decodeFittingShare(record.code);
  if (!decoded.ok) return null;
  const fitting = shareToFitting(decoded.value, record.name);
  const { byType, unknownTypeIds } = await loadRequirementsForTypes(
    fittingRequirementTypeIds(fitting)
  );
  if (unknownTypeIds.length > 0) return null;
  return { id: record.id, name: record.name, needed: fittingNeededSkills(fitting, byType) };
}

export function useFitGoalNeeds(characterId: number | null, trackedFittingIds: readonly string[]) {
  const records = useLiveQuery(
    () =>
      characterId === null
        ? Promise.resolve([] as FittingRecord[])
        : db.fittings.where('characterId').equals(characterId).toArray(),
    [characterId]
  );
  const trackedKey = trackedFittingIds.join('|');
  const wanted = useMemo(
    () => (records ?? []).filter((r) => trackedKey.split('|').includes(r.id)),
    [records, trackedKey]
  );
  const [loaded, setLoaded] = useState<FitGoalNeed[]>([]);
  const wantedKey = wanted.map((r) => `${r.id}:${r.code}:${r.name}`).join('|');

  const reconnects = useReconnectCount();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const results = await Promise.all(wanted.map((record) => loadNeed(record).catch(() => null)));
      if (!cancelled) setLoaded(results.filter((need) => need !== null));
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedKey, reconnects]);

  const needs = useMemo(() => new Map(loaded.map((need) => [need.id, need])), [loaded]);
  return {
    needs,
    savedIds: useMemo(
      () => (records && characterId !== null ? new Set(records.map((r) => r.id)) : null),
      [records, characterId]
    ),
  };
}
