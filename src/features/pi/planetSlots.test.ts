import { beforeEach, describe, it, expect } from 'vitest';
import { db } from '@/db';
import { writeCached } from '@/esi/cache';
import {
  INTERPLANETARY_CONSOLIDATION_SKILL_ID as CONSOLIDATION,
  planetSlots,
  readCachedPlanetCaps,
} from './planetSlots';

describe('planetSlots', () => {
  it('gives one planet per trained level, plus the one every capsuleer starts with', () => {
    expect(planetSlots(4)).toEqual({ slots: 5, assumed: false });
  });

  it('reaches six only at level V', () => {
    expect(planetSlots(5)).toEqual({ slots: 6, assumed: false });
  });

  it('gives one planet to a pilot who has never trained it', () => {
    expect(planetSlots(0)).toEqual({ slots: 1, assumed: false });
  });

  it('keeps a confident zero distinct from no skill data', () => {
    expect(planetSlots(null)).toEqual({ slots: 1, assumed: true });
  });

  it('never reports more than the game allows', () => {
    expect(planetSlots(9).slots).toBe(6);
  });

  it('never reports fewer than the one slot a colony needs', () => {
    expect(planetSlots(-3).slots).toBe(1);
  });
});

describe('readCachedPlanetCaps', () => {
  const NOW = Date.parse('2026-12-01T00:00:00Z');
  const cacheSkills = (characterId: number, trained: number | null, active = trained) =>
    writeCached(
      characterId,
      'skills',
      {
        total_sp: 0,
        skills:
          trained === null
            ? []
            : [
                {
                  skill_id: CONSOLIDATION,
                  trained_skill_level: trained,
                  active_skill_level: active,
                  skillpoints_in_skill: 0,
                },
              ],
      },
      NOW
    );

  beforeEach(() => db.esiCache.clear());

  it('leaves out a Character whose skills were never cached, and gives an untrained one a single planet', async () => {
    await cacheSkills(1, 4);
    await cacheSkills(2, null);
    expect(await readCachedPlanetCaps([1, 2, 3], NOW)).toEqual(
      new Map([
        [1, 5],
        [2, 1],
      ])
    );
  });

  it('caps at the active level, and counts a level the cached queue has finished', async () => {
    await cacheSkills(1, 5, 2);
    await cacheSkills(2, 3);
    await writeCached(
      2,
      'skillqueue',
      [
        {
          skill_id: CONSOLIDATION,
          finished_level: 4,
          queue_position: 0,
          start_date: '2026-11-01T00:00:00Z',
          finish_date: '2026-11-30T00:00:00Z',
        },
      ],
      NOW
    );
    expect(await readCachedPlanetCaps([1, 2], NOW)).toEqual(
      new Map([
        [1, 3],
        [2, 5],
      ])
    );
  });
});
