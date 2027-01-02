import type { BuildPlanRecord, JobRecord } from '@/db';
import { PRODUCTION_ACTIVITY_IDS } from '@/engine/industry/types';
import { matchesProductionJob } from './logProductionFromJob';

export interface TrackableJob {
  job_id: number;
  activity_id: number;
  blueprint_type_id: number;
  runs: number;
  characterId: number;
  status: string;
  product_type_id?: number;
  cost?: number;
  start_date: string;
  end_date: string;
}

export function isLiveJob(record: JobRecord): boolean {
  return record.kind === 'job' && !record.cleared;
}

export function plansForProduction(
  job: Pick<TrackableJob, 'blueprint_type_id' | 'characterId'>,
  plans: readonly BuildPlanRecord[],
  records: readonly JobRecord[] = []
): BuildPlanRecord[] {
  const live = records.filter((r) => !r.cleared);
  const listed = new Set(
    live.filter((r) => r.kind === 'list' && !r.applied).map((r) => r.buildPlanId)
  );
  const hasRunsLeft = (plan: BuildPlanRecord) =>
    live.reduce((sum, r) => sum + (isLiveJob(r) && r.buildPlanId === plan.id ? r.runs : 0), 0) <
    plan.runs;
  const rank = (plan: BuildPlanRecord) =>
    (listed.has(plan.id) ? 4 : 0) +
    (hasRunsLeft(plan) ? 2 : 0) +
    (plan.characterId === job.characterId ? 1 : 0);
  return plans
    .filter((plan) => matchesProductionJob(plan, job))
    .sort((a, b) => rank(b) - rank(a) || b.updatedAt - a.updatedAt);
}

export function jobsToRecord<J extends TrackableJob>(
  jobs: readonly J[],
  records: readonly JobRecord[],
  plans: readonly BuildPlanRecord[],
  since: number
): { job: J; plan: BuildPlanRecord }[] {
  const known = new Set(records.map((r) => r.id));
  const assigned = [...records];
  return jobs.flatMap((job) => {
    if (!PRODUCTION_ACTIVITY_IDS.has(job.activity_id)) return [];
    if (job.status === 'cancelled' || job.status === 'reverted') return [];
    if (job.status === 'delivered' && Date.parse(job.start_date) < since) return [];
    if (known.has(jobRecordId(job.job_id))) return [];
    const plan = plansForProduction(job, plans, assigned)[0];
    if (!plan) return [];
    assigned.push(jobRecordFor(job, plan, [], undefined, since));
    return [{ job, plan }];
  });
}

export function jobRecordId(jobId: number): string {
  return `job-${jobId}`;
}

export function listRecordId(planId: string): string {
  return `list-${planId}`;
}

export function jobRecordFor(
  job: TrackableJob,
  plan: BuildPlanRecord,
  materials: JobRecord['materials'],
  list: JobRecord | undefined,
  now: number
): JobRecord {
  const listPrices = new Map(list?.materials.map((m) => [m.typeID, m.unitPrice]));
  return {
    id: jobRecordId(job.job_id),
    characterId: plan.characterId,
    buildPlanId: plan.id,
    kind: 'job',
    jobId: job.job_id,
    runs: job.runs,
    startedAt: Date.parse(job.start_date),
    endsAt: Date.parse(job.end_date),
    materials: materials.map((m) => ({
      ...m,
      unitPrice: listPrices.get(m.typeID) ?? m.unitPrice,
    })),
    pilotId: job.characterId,
    blueprintTypeID: job.blueprint_type_id,
    ...(job.product_type_id !== undefined ? { productTypeID: job.product_type_id } : {}),
    fee: job.cost ?? 0,
    updatedAt: now,
  };
}

export function recordedCost(record: Pick<JobRecord, 'materials'>): number | undefined {
  if (record.materials.length === 0) return undefined;
  return record.materials.reduce((sum, m) => sum + m.quantity * (m.unitPrice ?? 0), 0);
}
