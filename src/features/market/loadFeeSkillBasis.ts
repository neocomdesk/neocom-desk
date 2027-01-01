import { SKILL_IDS } from '@/engine/industry/types';
import type { FeeSkillLevels } from '@/engine/market/feeSkillSavings';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';

export async function loadFeeSkillBasis(
  characterId: number
): Promise<{ levels: FeeSkillLevels; atMs: number } | null> {
  const atMs = Date.now();
  const { skillsResult, trained } = await loadCorrectedSkills(characterId, atMs, {
    skipQueueWithoutScope: true,
  });
  if (!skillsResult) return null;
  return {
    atMs,
    levels: {
      accounting: trained.get(SKILL_IDS.accounting)?.level ?? 0,
      brokerRelations: trained.get(SKILL_IDS.brokerRelations)?.level ?? 0,
    },
  };
}
