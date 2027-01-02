import { useCallback, useMemo } from 'react';
import type { BuildPlanRecord } from '@/db';
import { useTicker } from '@/lib/ticker';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { JOBS_TICK_MS, loadCharacterIndustryJobs } from './jobs';
import { planJobStatus, type PlanJobStatus } from './planJob';

export function usePlanJobs(
  characterId: number | null,
  plans: readonly BuildPlanRecord[] | undefined
): ReadonlyMap<string, PlanJobStatus> | undefined {
  const load = useCallback(() => loadCharacterIndustryJobs(characterId!), [characterId]);
  const result = useKeyedLoad(characterId === null ? null : String(characterId), load);
  const now = useTicker(JOBS_TICK_MS);
  const jobs = result.data?.cached?.data;
  const loading = result.status === 'loading';
  return useMemo(() => {
    if (loading) return undefined;
    const byPlan = new Map<string, PlanJobStatus>();
    for (const plan of jobs ? (plans ?? []) : []) {
      const status = planJobStatus(plan, jobs!, now);
      if (status) byPlan.set(plan.id, status);
    }
    return byPlan;
  }, [loading, jobs, plans, now]);
}
