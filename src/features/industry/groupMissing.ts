import type { BuildPlanRecord } from '@/db';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import {
  evaluateSkillGate,
  mergeSkillGates,
  type SkillGateVerdict,
  type SkillShortfall,
} from '@/engine/industry/skillGate';
import type { MaterialCostLine, SkillLevels } from '@/engine/industry/types';
import type { BlueprintCatalog } from './blueprintCatalog';
import { flattenBuildResult } from './resultFlattenCache';

export interface GroupSkillGap extends SkillShortfall {
  plans: number;
}

export interface GroupMissing {
  verdict: SkillGateVerdict;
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
  const planVerdicts = members.flatMap((member) => {
    const plan = planById.get(member.planId);
    if (!plan || member.bought) return [];
    const requirements = [
      catalog.byBlueprintTypeID.get(plan.blueprintTypeID)?.blueprint.skills ?? [],
      ...flattenBuildResult(member.result)
        .table.filter((material) => material.subBuilds.length > 0)
        .map((material) => catalog.byProductTypeID.get(material.typeID)?.blueprint.skills ?? []),
    ];
    return [mergeSkillGates(requirements.map((r) => evaluateSkillGate(r, accountSkills)))];
  });
  const verdict = mergeSkillGates(planVerdicts);
  const skills = verdict.gated
    ? verdict.shortfall.map((shortfall) => ({
        ...shortfall,
        plans: planVerdicts.filter(
          (v) => v.gated && v.shortfall.some((s) => s.typeID === shortfall.typeID)
        ).length,
      }))
    : [];
  const blueprints = tableMaterials.filter(
    (material) => material.acquisitionTier !== undefined && material.unpriced
  ).length;
  return { verdict, skills, blueprints };
}
