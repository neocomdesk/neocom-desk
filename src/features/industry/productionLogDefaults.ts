import type { BuildPlanRecord } from '@/db';
import type { BuildResult } from '@/engine/industry/types';
import type { useLogProductionSeed } from './useLogProductionSeed';
import type { UseResolvedPlanResult } from './useResolvedPlan';

export function productionLogDefaults(
  jobLogSeed: ReturnType<typeof useLogProductionSeed>['jobLogSeed'],
  logRequest: number,
  plan: BuildPlanRecord,
  resolveAt: UseResolvedPlanResult['resolveAt'],
  result: BuildResult | null,
  productQuantity: number | null
) {
  return jobLogSeed && jobLogSeed.request === logRequest
    ? {
        quantity: jobLogSeed.quantity,
        materialCost: resolveAt({ ...plan, runs: jobLogSeed.runs }).result?.materialCost ?? 0,
        jobFee: jobLogSeed.jobFee,
        sourceJobId: jobLogSeed.jobId,
      }
    : result
      ? {
          quantity: productQuantity ?? 0,
          materialCost: result.materialCost,
          jobFee: result.jobFee.total,
        }
      : null;
}
