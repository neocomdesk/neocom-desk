import { normalizePlan } from '@/engine/skills/plan';
import type { EngineSkill, PlanEntry, TrainedSkill } from '@/engine/types';

export interface SkillNeed {
  skillTypeID: number;
  level: number;
}

export interface NeedChoices {
  floor: number;
  picked: ReadonlyMap<number, number>;
  skipped: ReadonlySet<number>;
}

export function skillNeeds(
  required: readonly PlanEntry[],
  skills: ReadonlyMap<number, EngineSkill>,
  trained: ReadonlyMap<number, TrainedSkill>
): SkillNeed[] {
  const known = required.filter((e) => skills.has(e.skillTypeID));
  const highest = new Map<number, number>();
  for (const step of normalizePlan(known, skills, trained)) {
    highest.set(step.skillTypeID, Math.max(highest.get(step.skillTypeID) ?? 0, step.level));
  }
  return [...highest].map(([skillTypeID, level]) => ({ skillTypeID, level }));
}

export function targetLevelOf(need: SkillNeed, choices: NeedChoices): number {
  return choices.picked.get(need.skillTypeID) ?? Math.max(need.level, choices.floor);
}

export function entriesToAdd(
  needs: readonly SkillNeed[],
  choices: NeedChoices,
  trained: ReadonlyMap<number, TrainedSkill>,
  planned: readonly PlanEntry[]
): PlanEntry[] {
  return needs
    .filter((need) => !choices.skipped.has(need.skillTypeID))
    .flatMap((need) => {
      const covered = Math.max(
        trained.get(need.skillTypeID)?.level ?? 0,
        ...planned.filter((e) => e.skillTypeID === need.skillTypeID).map((e) => e.targetLevel)
      );
      const count = Math.max(0, targetLevelOf(need, choices) - covered);
      return Array.from({ length: count }, (_, i) => ({
        skillTypeID: need.skillTypeID,
        targetLevel: covered + i + 1,
      }));
    });
}
