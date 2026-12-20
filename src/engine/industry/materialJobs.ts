import type { StockJobInput } from '../stockTargets/inJobs';
import { PRODUCTION_ACTIVITY_IDS, type OwnedStockScope } from './types';

export interface MaterialJob extends StockJobInput {
  characterId: number;
  jobsMs: number;
  assetsMs: number;
}

function matches(job: MaterialJob, scope?: OwnedStockScope) {
  return (
    !scope ||
    scope.mode === 'everywhere' ||
    scope.locations.some(
      (location) =>
        location.corporationId === undefined &&
        location.characterId === job.characterId &&
        location.locationId === job.outputLocationId
    )
  );
}

export function materialJobs(
  rows: readonly MaterialJob[] = [],
  typeIds: readonly number[],
  scope?: OwnedStockScope
) {
  const wanted = new Set(typeIds);
  const byType = new Map<number, MaterialJob[]>();
  let elsewhere = 0;
  for (const job of rows) {
    const id = job.productTypeId;
    if (
      id === undefined ||
      !wanted.has(id) ||
      !PRODUCTION_ACTIVITY_IDS.has(job.activityId) ||
      !(job.jobsMs >= job.assetsMs) ||
      !job.unitsPerRun ||
      job.unitsPerRun < 0 ||
      job.runs <= 0
    )
      continue;
    if (!matches(job, scope)) {
      elsewhere++;
      continue;
    }
    const jobs = byType.get(id) ?? [];
    jobs.push(job);
    byType.set(id, jobs);
  }
  function units(id: number, otherScope?: OwnedStockScope) {
    return (
      byType
        .get(id)
        ?.reduce(
          (sum, job) => sum + (matches(job, otherScope) ? job.runs * (job.unitsPerRun ?? 0) : 0),
          0
        ) ?? 0
    );
  }
  return { units, elsewhere, available: byType.size > 0 };
}
