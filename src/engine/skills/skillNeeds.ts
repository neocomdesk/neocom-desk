import type { RequiredSkill } from '@/engine/import/fitToSkills';
import { normalizePlan } from '@/engine/skills/plan';
import type { EngineSkill, PlanEntry } from '@/engine/types';

export interface NeedChoices {
  floor: number;
  picked: ReadonlyMap<number, number>;
  skipped: ReadonlySet<number>;
}

export interface NeedTarget extends RequiredSkill {
  target: number;
  locked: number;
}

export function skillNeeds(
  required: readonly PlanEntry[],
  skills: ReadonlyMap<number, EngineSkill>
): RequiredSkill[] {
  const known = required.filter((e) => skills.has(e.skillTypeID));
  const highest = new Map<number, number>();
  for (const step of normalizePlan(known, skills, new Map())) {
    highest.set(step.skillTypeID, Math.max(highest.get(step.skillTypeID) ?? 0, step.level));
  }
  return [...highest].map(([skillTypeID, level]) => ({ skillTypeID, level }));
}

export function needTargets(
  needs: readonly RequiredSkill[],
  choices: NeedChoices,
  skills: ReadonlyMap<number, EngineSkill>,
  covered: (skillTypeID: number) => number
): NeedTarget[] {
  const wanted = new Map(
    needs.map((need) => [
      need.skillTypeID,
      choices.skipped.has(need.skillTypeID)
        ? 0
        : (choices.picked.get(need.skillTypeID) ?? Math.max(need.level, choices.floor)),
    ])
  );
  const locked = new Map<number, number>();
  for (const need of [...needs].reverse()) {
    const id = need.skillTypeID;
    const target = Math.max(wanted.get(id) ?? 0, locked.get(id) ?? 0);
    if (target <= covered(id)) continue;
    for (const prereq of skills.get(id)?.prereqs ?? []) {
      locked.set(prereq.typeID, Math.max(locked.get(prereq.typeID) ?? 0, prereq.level));
    }
  }
  return needs.map((need) => {
    const floor = locked.get(need.skillTypeID) ?? 0;
    return {
      ...need,
      locked: floor,
      target: Math.max(wanted.get(need.skillTypeID) ?? 0, floor),
    };
  });
}

export function entriesToAdd(
  targets: readonly NeedTarget[],
  covered: (skillTypeID: number) => number
): PlanEntry[] {
  return targets.flatMap(({ skillTypeID, target }) => {
    const from = covered(skillTypeID);
    return Array.from({ length: Math.max(0, target - from) }, (_, i) => ({
      skillTypeID,
      targetLevel: from + i + 1,
    }));
  });
}
