import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { materialsUsed, type Quantities } from '@/engine/industry/jobRecords';

export function useMaterialsInJobs(planId: string): Quantities {
  const records = useLiveQuery(
    () => db.jobRecords.where('buildPlanId').equals(planId).toArray(),
    [planId]
  );
  return useMemo(
    () => materialsUsed((records ?? []).filter((record) => record.kind === 'job')),
    [records]
  );
}
