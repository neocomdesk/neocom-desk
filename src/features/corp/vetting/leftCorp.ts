import { useCallback } from 'react';
import type { VettingReviewSummary } from '@/engine/vetting';
import { resolveAffiliations } from '@/features/character/affiliations';
import { resolveNames } from '@/features/character/names';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';

export interface LeftFor {
  corporationName: string | null;
}

const NOBODY: ReadonlyMap<number, LeftFor> = new Map();

export async function loadLeftCorp(
  pilotIds: readonly number[],
  corporationId: number
): Promise<ReadonlyMap<number, LeftFor>> {
  const left = [...(await resolveAffiliations(pilotIds))].filter(
    ([, now]) => now.corporation_id !== corporationId
  );
  if (left.length === 0) return NOBODY;
  const names = await resolveNames(left.map(([, now]) => now.corporation_id)).catch(
    () => new Map<number, string>()
  );
  return new Map(
    left.map(([id, now]) => [id, { corporationName: names.get(now.corporation_id) ?? null }])
  );
}

export function useLeftCorp(
  reviews: readonly Pick<VettingReviewSummary, 'kind' | 'state' | 'pilot'>[],
  corporationId: number | null
): ReadonlyMap<number, LeftFor> {
  const ids = reviews
    .filter(
      (review) =>
        review.kind === 'promotion' && (review.state === 'requested' || review.state === 'open')
    )
    .map((review) => review.pilot.characterId)
    .sort((a, b) => a - b)
    .join(',');
  const loader = useCallback(
    () => loadLeftCorp(ids.split(',').map(Number), corporationId ?? 0),
    [ids, corporationId]
  );
  const key = corporationId === null || ids === '' ? null : `${corporationId}:${ids}`;
  return useKeptLoad(useKeyedLoad(key, loader), String(corporationId)).data ?? NOBODY;
}
