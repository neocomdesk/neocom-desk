import { PRODUCTION_ACTIVITY_IDS } from '@/engine/industry/types';

export interface StockJobInput {
  activityId: number;
  productTypeId?: number;
  runs: number;
  unitsPerRun?: number;
  outputLocationId?: number;
  endDate: string;
}

export interface JobStock {
  units: number;
  earliestEnd: string;
}

export interface JobsAtMarket {
  byType: Map<number, JobStock>;
  elsewhere: number;
}

export function productionOutput<J extends StockJobInput>(
  jobs: readonly J[],
  typeIds: readonly number[],
  delivers: (job: J) => boolean
): { output: { job: J; typeID: number; units: number }[]; elsewhere: number } {
  const wanted = new Set(typeIds);
  const output: { job: J; typeID: number; units: number }[] = [];
  let elsewhere = 0;
  for (const job of jobs) {
    if (!PRODUCTION_ACTIVITY_IDS.has(job.activityId)) continue;
    if (job.productTypeId === undefined || !wanted.has(job.productTypeId)) continue;
    if (!delivers(job)) {
      elsewhere += 1;
      continue;
    }
    if (job.unitsPerRun === undefined || job.unitsPerRun <= 0 || job.runs <= 0) continue;
    output.push({ job, typeID: job.productTypeId, units: job.runs * job.unitsPerRun });
  }
  return { output, elsewhere };
}

export function jobsAtMarket(
  jobs: readonly StockJobInput[],
  locationId: number,
  typeIds: readonly number[]
): JobsAtMarket {
  const { output, elsewhere } = productionOutput(
    jobs,
    typeIds,
    (job) => job.outputLocationId === locationId
  );
  const byType = new Map<number, JobStock>();
  for (const { job, typeID, units } of output) {
    const have = byType.get(typeID);
    byType.set(typeID, {
      units: (have?.units ?? 0) + units,
      earliestEnd:
        have === undefined || Date.parse(job.endDate) < Date.parse(have.earliestEnd)
          ? job.endDate
          : have.earliestEnd,
    });
  }
  return { byType, elsewhere };
}
