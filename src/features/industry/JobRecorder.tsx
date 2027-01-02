import { useCallback, useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadBlueprintCatalog } from './blueprintCatalog';
import { JobCostPricer } from './JobCostPricer';
import { jobCostKey, type JobCost } from './jobCost';
import { jobRecordFor, jobsToRecord, listRecordId, type TrackableJob } from './jobRecording';
import { jobTrackingSince, saveJobRecord } from './jobTracking';

const loadSince = () => jobTrackingSince(Date.now());

export function JobRecorder({ jobs }: { jobs: readonly TrackableJob[] }) {
  const plans = useLiveQuery(() => db.buildPlans.toArray(), []);
  const records = useLiveQuery(() => db.jobRecords.toArray(), []);
  const since = useAsyncLoad(loadSince).data;
  const pending = useMemo(
    () =>
      plans && records && since !== undefined ? jobsToRecord(jobs, records, plans, since) : [],
    [jobs, records, plans, since]
  );
  if (pending.length === 0) return null;
  return <PendingRecorder pending={pending} records={records!} />;
}

function PendingRecorder({
  pending,
  records,
}: {
  pending: ReturnType<typeof jobsToRecord>;
  records: Parameters<typeof jobsToRecord>[1];
}) {
  const catalog = useAsyncLoad(loadBlueprintCatalog).data;
  const saving = useRef(new Set<number>());
  const byCharacter = useMemo(
    () =>
      [...new Set(pending.map(({ plan }) => plan.characterId))].map((characterId) => ({
        characterId,
        jobs: pending
          .filter(({ plan }) => plan.characterId === characterId)
          .map(({ job, plan }) => ({ jobId: job.job_id, runs: job.runs, plan })),
      })),
    [pending]
  );
  const onPriced = useCallback(
    (costs: ReadonlyMap<string, JobCost>) => {
      for (const { job, plan } of pending) {
        const cost = costs.get(jobCostKey({ jobId: job.job_id, plan }));
        if (!cost || cost.materials.length === 0 || saving.current.has(job.job_id)) continue;
        saving.current.add(job.job_id);
        const list = records.find((r) => r.id === listRecordId(plan.id));
        void saveJobRecord(plan, jobRecordFor(job, plan, cost.materials, list, Date.now()));
      }
    },
    [pending, records]
  );
  if (!catalog) return null;
  return byCharacter.map(({ characterId, jobs }) => (
    <JobCostPricer
      key={characterId}
      characterId={characterId}
      jobs={jobs}
      catalog={catalog}
      onPriced={onPriced}
    />
  ));
}
