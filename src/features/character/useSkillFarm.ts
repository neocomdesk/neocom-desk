import { useCallback, useMemo } from 'react';
import { extractionProfitHistory } from '@/engine/skills/skillFarm';
import type { OrderFeeContext } from '@/engine/market/orderFees';
import { priceVsMedianPct } from '@/engine/market/priceVsMedian';
import { classifySkillQueue } from '@/engine/skills/queueStatus';
import {
  LARGE_SKILL_INJECTOR_TYPE_ID,
  SKILL_EXTRACTOR_TYPE_ID,
} from '@/engine/skills/spExtraction';
import { loadPriceHistory } from '@/features/market/priceHistory';
import { loadCharacterSkillQueue, loadCharacterSkills } from '@/features/skills/data';
import { heroSpPerHour } from '@/features/skills/planner/queueView';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';

export interface FarmTraining {
  totalSp: number | null;
  spPerHour: number | null;
  unreadable: boolean;
}

async function loadTraining(characterId: number, nowMs: number): Promise<FarmTraining> {
  const [skills, queue] = await Promise.all([
    loadCharacterSkills(characterId).catch(() => null),
    loadCharacterSkillQueue(characterId).catch(() => null),
  ]);
  const training = classifySkillQueue(queue?.data ?? [], nowMs).find(
    (row) => row.status === 'training'
  );
  return {
    totalSp: skills?.data.total_sp ?? null,
    spPerHour: training ? heroSpPerHour(training.entry) : null,
    unreadable: skills === null || queue === null,
  };
}

export function useFarmTraining(
  characterIds: readonly number[]
): ReadonlyMap<number, FarmTraining> | null {
  const key = idSetKey(characterIds);
  const load = useCallback(
    async () => {
      const byId = new Map<number, FarmTraining>();
      await mapWithConcurrencyLimit(characterIds, ESI_FANOUT_CONCURRENCY, async (id) => {
        byId.set(id, await loadTraining(id, Date.now()));
      });
      return byId;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the id set's identity
    [key]
  );
  return useKeyedLoad(key, load).data ?? null;
}

export function useExtractionProfitVsMedian(
  regionId: number,
  fees: OrderFeeContext | undefined
): number | null {
  const load = useCallback(
    () =>
      Promise.all([
        loadPriceHistory(regionId, LARGE_SKILL_INJECTOR_TYPE_ID),
        loadPriceHistory(regionId, SKILL_EXTRACTOR_TYPE_ID),
      ]),
    [regionId]
  );
  const history = useKeyedLoad(`${regionId}`, load).data;
  const now = useNow();
  return useMemo(() => {
    if (!history || !fees) return null;
    const [injector, extractor] = history;
    return priceVsMedianPct(extractionProfitHistory(injector.points, extractor.points, fees), now);
  }, [history, fees, now]);
}
