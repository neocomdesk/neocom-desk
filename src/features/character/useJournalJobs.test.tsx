import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db';
import type { IndustryJob, WalletJournalEntry } from '@/esi/endpoints';
import { useJournalJobs } from './useJournalJobs';

vi.mock('@/features/industry/jobs', () => ({
  loadAllCharactersIndustryJobs: () =>
    Promise.resolve({
      entries: [
        {
          result: {
            cached: { data: [{ job_id: 2, blueprint_type_id: 900, runs: 3, activity_id: 5 }] },
          },
        },
      ],
      skipped: [],
    }),
}));
vi.mock('@/features/character/useTypeNames', () => ({
  useTypeNames: () =>
    new Map([
      [34, 'Tritanium'],
      [900, 'Some Blueprint'],
    ]),
}));

const fee = (context_id: number): WalletJournalEntry => ({
  id: context_id,
  date: '2026-10-07T23:47:00Z',
  ref_type: 'manufacturing',
  description: 'Manufacturing job fee',
  context_id,
  context_id_type: 'industry_job_id',
});
const entries = [fee(1), fee(2), fee(3)];

describe('useJournalJobs', () => {
  it('matches a fee to a delivered job, then an open one, and leaves unknown ids alone', async () => {
    await db.industryJobHistory.put({
      characterId: 7,
      jobs: [
        {
          job_id: 1,
          blueprint_type_id: 800,
          product_type_id: 34,
          runs: 10,
          activity_id: 1,
        } as IndustryJob,
      ],
      fetchedAt: 0,
    });
    const { result } = renderHook(() => useJournalJobs(entries, true));
    await waitFor(() => expect(result.current(entries[1])).toBeDefined());
    await waitFor(() =>
      expect(result.current(entries[0])).toEqual({ typeId: 34, name: 'Tritanium', runs: 10 })
    );
    expect(result.current(entries[1])).toEqual({
      typeId: 900,
      name: 'Some Blueprint',
      runs: undefined,
    });
    expect(result.current(entries[2])).toBeUndefined();
  });
});
