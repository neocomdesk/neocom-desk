import type { BuildResult } from '@/engine/industry/types';
import type { useLogProductionSeed } from './useLogProductionSeed';

export function productionLogDefaults(
  jobLogSeed: ReturnType<typeof useLogProductionSeed>['jobLogSeed'],
  jobResult: BuildResult | null,
  unitsPerRun: number,
  result: BuildResult | null,
  productQuantity: number | null
) {
  return jobLogSeed
    ? {
        quantity: unitsPerRun * jobLogSeed.runs,
        materialCost: jobResult?.materialCost ?? 0,
        materials: jobResult?.materials ?? [],
        jobFee: jobLogSeed.jobFee,
        sourceJobId: jobLogSeed.jobId,
      }
    : result
      ? {
          quantity: productQuantity ?? 0,
          materialCost: result.materialCost,
          materials: result.materials,
          jobFee: result.jobFee.total,
        }
      : null;
}
