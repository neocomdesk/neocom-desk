import { useCallback, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import type { IndustryJob, WalletJournalEntry } from '@/esi/endpoints';
import { useTypeNames } from '@/features/character/useTypeNames';
import { loadAllCharactersIndustryJobs } from '@/features/industry/jobs';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';

export interface JournalJob {
  typeId: number;
  name: string;
  runs: number;
}

function jobIdOf(entry: WalletJournalEntry): number | undefined {
  return entry.context_id_type === 'industry_job_id' ? entry.context_id : undefined;
}

export function useJournalJobs(
  entries: readonly WalletJournalEntry[],
  enabled: boolean
): (entry: WalletJournalEntry) => JournalJob | undefined {
  const wanted = useMemo(
    () => new Set(entries.flatMap((entry) => jobIdOf(entry) ?? [])),
    [entries]
  );
  const key = enabled && wanted.size > 0 ? [...wanted].join(',') : null;
  const open = useKeptLoad(
    useKeyedLoad(
      key,
      useCallback(() => loadAllCharactersIndustryJobs(), [])
    )
  ).data;
  const history = useLiveQuery(() => db.industryJobHistory.toArray(), []);
  const jobs = useMemo(() => {
    const all: IndustryJob[] = [
      ...(history?.flatMap((row) => row.jobs) ?? []),
      ...(open?.entries.flatMap((entry) => entry.result.cached?.data ?? []) ?? []),
    ];
    return new Map(all.filter((job) => wanted.has(job.job_id)).map((job) => [job.job_id, job]));
  }, [history, open, wanted]);
  const typeIds = useMemo(
    () => [...jobs.values()].map((job) => job.product_type_id ?? job.blueprint_type_id),
    [jobs]
  );
  const names = useTypeNames(typeIds);
  return useCallback(
    (entry) => {
      const id = jobIdOf(entry);
      const job = id === undefined ? undefined : jobs.get(id);
      if (!job) return undefined;
      const typeId = job.product_type_id ?? job.blueprint_type_id;
      return { typeId, name: names.get(typeId) ?? `#${typeId}`, runs: job.runs };
    },
    [jobs, names]
  );
}
