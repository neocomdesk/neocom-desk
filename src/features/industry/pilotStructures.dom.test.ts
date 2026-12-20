import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { loadStructureInfo } from '@/features/character/structures';
import { accountCorpReaders } from '@/features/corp/corpReadAccess';
import { loadCorporationStructures } from '@/features/corp/boardData';
import { loadPilotStructures, resetPilotStructures } from './pilotStructures';

vi.mock('@/features/character/structures', () => ({ loadStructureInfo: vi.fn() }));
vi.mock('@/features/corp/corpReadAccess', () => ({ accountCorpReaders: vi.fn() }));
vi.mock('@/features/corp/boardData', () => ({ loadCorporationStructures: vi.fn() }));

const JOB_AT = 1_000_000_000_002;

beforeEach(async () => {
  resetPilotStructures();
  await db.characters.clear();
  await db.industryJobHistory.clear();
  await db.characters.put({ characterId: 7, name: 'Pilot' } as never);
  await db.industryJobHistory.put({
    characterId: 7,
    fetchedAt: Date.now(),
    jobs: [
      {
        job_id: 1,
        facility_id: JOB_AT,
        activity_id: 1,
        end_date: new Date().toISOString(),
        status: 'delivered',
      } as never,
    ],
  });
  vi.mocked(accountCorpReaders).mockResolvedValue(new Map());
  vi.mocked(loadStructureInfo).mockResolvedValue({
    name: 'Ainsan - Forge',
    solar_system_id: 30,
    type_id: 35825,
  } as never);
});

describe('loadPilotStructures', () => {
  it('finds structures from the pilot jobs without any corporation role', async () => {
    expect(await loadPilotStructures()).toEqual(
      new Map([[30, { structureId: JOB_AT, name: 'Ainsan - Forge', typeId: 35825 }]])
    );
    expect(loadStructureInfo).toHaveBeenCalledWith(7, JOB_AT);
  });

  it('keeps the jobs rows when the corporation read fails', async () => {
    vi.mocked(accountCorpReaders).mockRejectedValue(new Error('no'));
    expect([...(await loadPilotStructures()).keys()]).toEqual([30]);
  });

  it('adds corporation structures without looking them up', async () => {
    await db.industryJobHistory.clear();
    vi.mocked(accountCorpReaders).mockResolvedValue(new Map([[99, 7]]));
    vi.mocked(loadCorporationStructures).mockResolvedValue({
      cached: {
        data: [
          {
            structure_id: 1_000_000_000_001,
            system_id: 31,
            type_id: 35826,
            name: 'Badivefi - Works',
            state: 'shield_vulnerable',
            services: [{ name: 'Manufacturing (Standard)', state: 'online' }],
          },
        ],
      },
    } as never);
    expect([...(await loadPilotStructures()).keys()]).toEqual([31]);
    expect(loadStructureInfo).not.toHaveBeenCalledWith(7, 1_000_000_000_001);
  });

  it('lists nothing for a structure that cannot be looked up', async () => {
    vi.mocked(loadStructureInfo).mockRejectedValue(new Error('404'));
    expect(await loadPilotStructures()).toEqual(new Map());
  });
});
