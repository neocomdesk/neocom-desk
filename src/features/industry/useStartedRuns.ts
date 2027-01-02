import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';

export function useStartedRuns(planIds: readonly string[]): number {
  const key = planIds.join(',');
  return (
    useLiveQuery(
      () =>
        db.jobRecords
          .where('buildPlanId')
          .anyOf(key.split(','))
          .filter((record) => record.kind === 'job' && !record.cleared)
          .toArray()
          .then((jobs) => jobs.reduce((sum, job) => sum + job.runs, 0)),
      [key]
    ) ?? 0
  );
}
