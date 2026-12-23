import { loadGrantedScopes } from '@/app/grantedScopes';
import { SKILL_IDS } from '@/engine/industry/types';
import { ESI_REGISTRY } from '@/esi/registry';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';
import { COMMAND_CENTER_UPGRADES_SKILL_ID } from './colonyBudget';
import { CUSTOMS_CODE_EXPERTISE_SKILL_ID } from './customsRate';
import { INTERPLANETARY_CONSOLIDATION_SKILL_ID } from './planetSlots';

export interface PilotPiSkills {
  customs: number | null;
  accounting: number | null;
  commandCenterUpgrades: number | null;
  interplanetaryConsolidation: number | null;
}

export const UNKNOWN_PI_SKILLS: PilotPiSkills = {
  customs: null,
  accounting: null,
  commandCenterUpgrades: null,
  interplanetaryConsolidation: null,
};

export async function loadPilotPiSkills(
  characterId: number,
  nowMs: number
): Promise<PilotPiSkills> {
  const granted = await loadGrantedScopes(characterId);
  if (!granted.has(ESI_REGISTRY.getCharacterSkills.scope)) return UNKNOWN_PI_SKILLS;
  const { skillsResult, trained, effective } = await loadCorrectedSkills(characterId, nowMs, {
    skipQueueWithoutScope: true,
  });
  if (!skillsResult) return UNKNOWN_PI_SKILLS;
  return {
    customs: effective.get(CUSTOMS_CODE_EXPERTISE_SKILL_ID) ?? 0,
    accounting: trained.get(SKILL_IDS.accounting)?.level ?? 0,
    commandCenterUpgrades: effective.get(COMMAND_CENTER_UPGRADES_SKILL_ID) ?? 0,
    interplanetaryConsolidation: effective.get(INTERPLANETARY_CONSOLIDATION_SKILL_ID) ?? 0,
  };
}
