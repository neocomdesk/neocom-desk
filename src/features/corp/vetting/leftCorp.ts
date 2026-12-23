import { useCallback } from 'react';
import type { VettingReviewSummary } from '@/engine/vetting';
import { resolveCurrentAffiliations } from '@/features/character/affiliations';
import { resolveNames } from '@/features/character/names';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { isLive } from './vettingView';

export interface LeftFor {
  corporationName: string | null;
}

export type LeftCorp = ReadonlyMap<string, LeftFor>;

type Watched = readonly [reviewId: string, pilotId: number];

const NOBODY: LeftCorp = new Map();

async function loadLeftCorp(watched: readonly Watched[], corporationId: number): Promise<LeftCorp> {
  const now = await resolveCurrentAffiliations(watched.map(([, pilotId]) => pilotId));
  const left = watched.flatMap(([reviewId, pilotId]) => {
    const current = now.get(pilotId)?.corporation_id;
    return current === undefined || current === corporationId ? [] : [{ reviewId, current }];
  });
  if (left.length === 0) return NOBODY;
  const names = await resolveNames(left.map(({ current }) => current)).catch(
    () => new Map<number, string>()
  );
  return new Map(
    left.map(({ reviewId, current }) => [reviewId, { corporationName: names.get(current) ?? null }])
  );
}

export function useLeftCorp(
  reviews: readonly Pick<VettingReviewSummary, 'id' | 'kind' | 'state' | 'pilot'>[],
  corporationId: number | null
): LeftCorp {
  const watched = JSON.stringify(
    reviews
      .filter((review) => review.kind === 'promotion' && isLive(review.state))
      .map((review): Watched => [review.id, review.pilot.characterId])
  );
  const loader = useCallback(
    () => loadLeftCorp(JSON.parse(watched) as Watched[], corporationId ?? 0),
    [watched, corporationId]
  );
  const key = corporationId === null || watched === '[]' ? null : `${corporationId}:${watched}`;
  return useKeptLoad(useKeyedLoad(key, loader), String(corporationId)).data ?? NOBODY;
}
