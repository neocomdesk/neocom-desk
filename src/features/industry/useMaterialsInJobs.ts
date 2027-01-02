import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { materialsUsed, type Quantities } from '@/engine/industry/jobRecords';

export function useMaterialsInJobs(planIds: readonly string[]): Quantities {
  const key = planIds.join(',');
  const records = useLiveQuery(
    () => db.jobRecords.where('buildPlanId').anyOf(key.split(',')).toArray(),
    [key]
  );
  return useMemo(
    () => materialsUsed((records ?? []).filter((r) => r.kind === 'job' && !r.cleared)),
    [records]
  );
}
