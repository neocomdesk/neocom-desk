import type { ProductionRunRecord } from '@/db';

interface LoggedJob {
  job_id: number;
  runs: number;
  characterId: number;
  product_type_id: number;
}

export function jobRunRecord(
  job: LoggedJob,
  { id: buildPlanId, characterId: planCharacterId }: { id: string; characterId: number },
  unitsPerRun: number,
  { materialCost, jobFee }: { materialCost: number; jobFee: number },
  now: number,
  id: string
): ProductionRunRecord {
  return {
    id,
    characterId: planCharacterId,
    buildPlanId,
    productTypeID: job.product_type_id,
    quantity: unitsPerRun * job.runs,
    materialCost,
    jobFee,
    totalCost: materialCost + jobFee,
    loggedAt: now,
    updatedAt: now,
    sourceJobId: job.job_id,
  };
}
