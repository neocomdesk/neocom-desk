import { describe, expect, it, vi } from 'vitest';

const placeOf = vi.hoisted(() =>
  vi.fn(async (characterId: number, id: number) => `Place ${id} seen by ${characterId}`)
);
const job = vi.hoisted(() => (id: number, station: number) => ({
  job_id: id,
  station_id: station,
  blueprint_type_id: 1,
  runs: 1,
}));

vi.mock('@/features/industry/jobs', () => {
  const entry = (characterId: number, jobs: unknown[]) => ({
    characterId,
    characterName: `Pilot ${characterId}`,
    result: { cached: { data: jobs, fetchedAt: new Date(0) }, needsReauth: false },
  });
  return {
    loadAllCharactersIndustryJobs: async () => ({
      entries: [entry(1, [job(10, 1001)]), entry(2, [job(20, 1001), job(21, 1002)])],
      skipped: [],
    }),
    loadCharacterIndustryJobs: vi.fn(),
  };
});
vi.mock('@/features/industry/planJobSlots', () => ({ loadJobSlotSkills: async () => null }));
vi.mock('@/features/character/typeNames', () => ({ loadTypeNames: async () => new Map() }));
vi.mock('@/features/character/contractLocationName', () => ({ loadContractLocationName: placeOf }));

const { loadIndustryBoard } = await import('./boardData');

describe('job places', () => {
  it('reads each place with a character who has a job there', async () => {
    const { locationNames } = await loadIndustryBoard(1);
    expect([...locationNames!]).toEqual([
      [1001, 'Place 1001 seen by 1'],
      [1002, 'Place 1002 seen by 2'],
    ]);
  });
});
