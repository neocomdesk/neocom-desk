import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import type { IndustryJob } from '@/esi/endpoints';
import { recordJobHistory, setJobsDismissed } from './jobHistoryStore';

const captureException = vi.hoisted(() => vi.fn());
vi.mock('@sentry/react', () => ({ captureException }));

const ref = (characterId: number, job_id: number) => ({ characterId, job_id });
const dismissed = async (characterId: number) =>
  (await db.industryJobHistory.get(characterId))?.dismissedJobIds;

beforeEach(async () => {
  captureException.mockClear();
  await db.industryJobHistory.clear();
  await db.industryJobHistory.bulkPut([
    { characterId: 1, jobs: [], fetchedAt: 1, dismissedJobIds: [9] },
    { characterId: 2, jobs: [], fetchedAt: 1 },
    { characterId: 3, jobs: [], fetchedAt: 1 },
  ]);
});
afterEach(() => vi.restoreAllMocks());

describe('setJobsDismissed', () => {
  it('dismisses each job on its own character with one write per character', async () => {
    const writes = vi.spyOn(db.industryJobHistory, 'where');
    const jobs = [ref(1, 10), ref(2, 20), ref(1, 11)];

    const saved = await setJobsDismissed(jobs, true);

    expect(writes).toHaveBeenCalledTimes(2);
    expect(saved).toHaveLength(3);
    expect(saved).toEqual(expect.arrayContaining(jobs));
    expect(await dismissed(1)).toEqual([9, 10, 11]);
    expect(await dismissed(2)).toEqual([20]);
    expect(await dismissed(3)).toBeUndefined();
  });

  it('restores only the given jobs', async () => {
    await setJobsDismissed([ref(1, 10), ref(1, 11)], true);
    await setJobsDismissed([ref(1, 10), ref(1, 11)], false);
    expect(await dismissed(1)).toEqual([9]);
  });

  it('keeps a dismissal made while a history write is in flight', async () => {
    const job = { job_id: 10, status: 'delivered', end_date: '2026-01-01T00:00:00Z' };
    const recording = recordJobHistory(1, [job as IndustryJob], 2);
    await setJobsDismissed([ref(1, 10)], true);
    await recording;
    const row = await db.industryJobHistory.get(1);
    expect(row?.jobs.map((j) => j.job_id)).toEqual([10]);
    expect(row?.dismissedJobIds).toEqual([9, 10]);
  });

  it('returns only the jobs whose character was saved', async () => {
    const where = db.industryJobHistory.where.bind(db.industryJobHistory);
    vi.spyOn(db.industryJobHistory, 'where')
      .mockImplementationOnce(() => {
        throw new Error('write failed');
      })
      .mockImplementation(where as never);

    expect(await setJobsDismissed([ref(1, 10), ref(2, 20)], true)).toEqual([ref(2, 20)]);
    expect(await dismissed(1)).toEqual([9]);
    expect(captureException).toHaveBeenCalledTimes(1);
  });
});
