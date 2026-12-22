import { readCachedRows } from '@/esi/cache';
import type { CharacterSkills, SkillQueueEntry } from '@/esi/endpoints';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';
import { KEYS as SKILL_KEYS } from '@/features/skills/data';
import { effectiveSkillLevels } from '@/features/skills/effectiveSkillLevels';
import { planetSlots } from './planetSlotsModel';

export const INTERPLANETARY_CONSOLIDATION_SKILL_ID = 2495;

export { PLANET_SLOTS_MAX, planetSlots, type PlanetSlots } from './planetSlotsModel';

export async function readCachedPlanetCaps(
  characterIds: readonly number[],
  nowMs: number
): Promise<ReadonlyMap<number, number>> {
  const [skills, queues] = await Promise.all([
    readCachedRows<CharacterSkills>(characterIds, SKILL_KEYS.skills),
    readCachedRows<SkillQueueEntry[]>(characterIds, SKILL_KEYS.skillqueue),
  ]);
  return new Map(
    [...skills].map(([characterId, row]) => {
      const levels = effectiveSkillLevels(
        row.data.skills,
        queues.get(characterId)?.data ?? [],
        nowMs
      );
      const level = levels.get(INTERPLANETARY_CONSOLIDATION_SKILL_ID) ?? 0;
      return [characterId, planetSlots(level).slots];
    })
  );
}

export async function loadInterplanetaryConsolidation(
  characterId: number,
  nowMs: number
): Promise<number | null> {
  const corrected = await loadCorrectedSkills(characterId, nowMs, {
    skipQueueWithoutScope: true,
  });
  if (!corrected.skillsResult) return null;
  return corrected.effective.get(INTERPLANETARY_CONSOLIDATION_SKILL_ID) ?? 0;
}
