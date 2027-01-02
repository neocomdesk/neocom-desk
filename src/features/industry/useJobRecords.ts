import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type JobRecord } from '@/db';
import { materialsUsed, type Quantities } from '@/engine/industry/jobRecords';
import { isLiveJob } from './jobRecording';

export function useJobRecords(planIds: readonly string[]): JobRecord[] | undefined {
  const key = planIds.join(',');
  return useLiveQuery(
    () => db.jobRecords.where('buildPlanId').anyOf(key.split(',')).toArray(),
    [key]
  );
}

export function useMaterialsInJobs(planIds: readonly string[]): Quantities {
  const records = useJobRecords(planIds);
  return useMemo(() => materialsUsed((records ?? []).filter(isLiveJob)), [records]);
}

export function useStartedRuns(planIds: readonly string[]): number {
  return (useJobRecords(planIds) ?? []).filter(isLiveJob).reduce((sum, job) => sum + job.runs, 0);
}
