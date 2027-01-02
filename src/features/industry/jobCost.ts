import type { BuildPlanRecord, JobRecord } from '@/db';

export interface JobCost {
  materialCost: number | null;
  reliable: boolean;
  materials: JobRecord['materials'];
}

export interface JobToPrice {
  jobId: number;
  runs: number;
  plan: BuildPlanRecord;
}

export function jobCostKey({ jobId, plan, runs }: JobToPrice): string {
  return `${jobId}:${plan.id}:${runs}`;
}
