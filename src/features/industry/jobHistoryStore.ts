import { captureException } from '@sentry/react';
import { db } from '@/db';
import type { IndustryJob } from '@/esi/endpoints';
import { mergeJobHistory } from './jobHistory';

const writeChains = new Map<number, Promise<void>>();

async function writeHistory(
  characterId: number,
  fetched: readonly IndustryJob[],
  now: number
): Promise<void> {
  try {
    const stored = await db.industryJobHistory.get(characterId);
    const { jobs, changed } = mergeJobHistory(stored?.jobs ?? [], fetched);
    if (stored && !changed) return;
    await db.industryJobHistory.put({
      ...stored,
      characterId,
      jobs,
      fetchedAt: now,
    });
  } catch (error) {
    captureException(error);
  }
}

function writeDismissals(
  characterId: number,
  jobIds: readonly number[],
  dismissed: boolean
): Promise<boolean> {
  let ok = true;
  const next = (writeChains.get(characterId) ?? Promise.resolve()).then(async () => {
    try {
      await db.industryJobHistory
        .where('characterId')
        .equals(characterId)
        .modify((row) => {
          const ids = new Set(row.dismissedJobIds ?? []);
          for (const jobId of jobIds) {
            if (dismissed) ids.add(jobId);
            else ids.delete(jobId);
          }
          row.dismissedJobIds = [...ids];
        });
    } catch (error) {
      captureException(error);
      ok = false;
    }
  });
  writeChains.set(characterId, next);
  return next.then(() => ok);
}

export async function setJobsDismissed<T extends { characterId: number; job_id: number }>(
  jobs: readonly T[],
  dismissed: boolean
): Promise<T[]> {
  const byCharacter = new Map<number, T[]>();
  for (const job of jobs) {
    const group = byCharacter.get(job.characterId);
    if (group) group.push(job);
    else byCharacter.set(job.characterId, [job]);
  }
  const saved = await Promise.all(
    [...byCharacter].map(async ([characterId, group]) => {
      const ids = group.map((job) => job.job_id);
      return (await writeDismissals(characterId, ids, dismissed)) ? group : [];
    })
  );
  return saved.flat();
}

export function recordJobHistory(
  characterId: number,
  fetched: readonly IndustryJob[],
  now = Date.now()
): Promise<void> {
  const next = (writeChains.get(characterId) ?? Promise.resolve()).then(() =>
    writeHistory(characterId, fetched, now)
  );
  writeChains.set(characterId, next);
  return next;
}
