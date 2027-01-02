import type { BuildPlanRecord, JobRecord } from '@/db';

export interface JobCost {
  materialCost: number | null;
  materials: JobRecord['materials'];
}

export interface JobToPrice {
  jobId: number;
  runs: number;
  plan: BuildPlanRecord;
}

export function jobCostKey({ jobId, plan }: Pick<JobToPrice, 'jobId' | 'plan'>): string {
  return `${jobId}:${plan.id}`;
}
