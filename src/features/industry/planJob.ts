import type { BuildPlanRecord } from '@/db';
import { isJobDone, secondsRemaining, type ActiveJob } from './jobs';
import { plansForJob } from './jobPlanLinks';

export interface PlanJobStatus {
  ready: boolean;
  secondsLeft: number;
}

type MatchableJob = Pick<
  ActiveJob,
  'activity_id' | 'blueprint_type_id' | 'product_type_id' | 'end_date'
>;

const NO_SOURCE_BLUEPRINTS: ReadonlyMap<number, number> = new Map();

export function planJobStatus(
  plan: BuildPlanRecord,
  jobs: readonly MatchableJob[],
  nowMs: number
): PlanJobStatus | null {
  const own = jobs.filter(
    (job) => plansForJob({ ...job, owner: 'personal' }, [plan], NO_SOURCE_BLUEPRINTS).length > 0
  );
  if (own.length === 0) return null;
  if (own.some((job) => isJobDone(job, nowMs))) return { ready: true, secondsLeft: 0 };
  return { ready: false, secondsLeft: Math.min(...own.map((job) => secondsRemaining(job, nowMs))) };
}
