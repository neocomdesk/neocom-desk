import type { BuildPlanRecord } from '@/db';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import { evaluateSkillGate, type SkillShortfall } from '@/engine/industry/skillGate';
import type { MaterialCostLine, SkillLevels } from '@/engine/industry/types';
import type { BlueprintCatalog } from './blueprintCatalog';
import { flattenBuildResult } from './resultFlattenCache';

export interface GroupSkillGap extends SkillShortfall {
  characterId: number;
  plans: number;
}

export interface GroupMissing {
  skills: GroupSkillGap[];
  blueprints: number;
}

export function groupMissing(
  members: readonly BuildGroupMember[],
  plans: readonly BuildPlanRecord[],
  tableMaterials: readonly MaterialCostLine[],
  catalog: BlueprintCatalog,
  accountSkills: ReadonlyMap<number, SkillLevels>
): GroupMissing {
  const planById = new Map(plans.map((plan) => [plan.id, plan]));
  const gaps = new Map<number, GroupSkillGap & { planIds: Set<string> }>();
  for (const member of members) {
    const plan = planById.get(member.planId);
    if (!plan || member.bought) continue;
    const requirements = [
      catalog.byBlueprintTypeID.get(plan.blueprintTypeID)?.blueprint.skills ?? [],
      ...flattenBuildResult(member.result)
        .table.filter((material) => material.subBuilds.length > 0)
        .map((material) => catalog.byProductTypeID.get(material.typeID)?.blueprint.skills ?? []),
    ];
    for (const required of requirements) {
      const verdict = evaluateSkillGate(required, accountSkills);
      if (!verdict.gated) continue;
      for (const shortfall of verdict.shortfall) {
        const known = gaps.get(shortfall.typeID);
        const planIds = (known?.planIds ?? new Set<string>()).add(plan.id);
        const top =
          known && known.needLevel >= shortfall.needLevel
            ? known
            : { ...shortfall, characterId: verdict.bestCharacterId };
        gaps.set(shortfall.typeID, { ...top, planIds, plans: planIds.size });
      }
    }
  }
  const skills = [...gaps.values()].map(({ typeID, haveLevel, needLevel, characterId, plans }) => ({
    typeID,
    haveLevel,
    needLevel,
    characterId,
    plans,
  }));
  const blueprints = tableMaterials.filter(
    (material) => material.acquisitionTier !== undefined && material.unpriced
  ).length;
  return { skills, blueprints };
}
