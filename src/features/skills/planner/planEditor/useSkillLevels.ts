import { useMemo } from 'react';
import type { QueueEndProjection } from '@/engine/skills/queueStatus';
import { stepKey } from '@/engine/skills/skillPlanSchedule';
import type { PlanEntry, TrainedSkill } from '@/engine/types';
import { schedulePlanWith, type PlanScheduleInputs, type SchedulablePlan } from '../planSchedule';
import { SKILL_LEVELS } from '../rowAnnouncer';
import { appendImport, extendSkill, type SkillPlanEditable } from '../skillPlanEdit';
import type { PlanScheduleResult } from './usePlanSchedule';
import type { PlanEditorProps } from './types';

export interface SkillLevels {
  trainedLevel: (skillTypeID: number) => number;
  trainingLevel: (skillTypeID: number) => number;
  plannedLevel: (skillTypeID: number) => number;
  higherLevels: (skillTypeID: number) => number[];
  addedSeconds: (skillTypeID: number, targetLevel: number) => number;
  add: (skillTypeID: number, targetLevel: number) => void;
  preview: (entries: readonly PlanEntry[]) => AddPreview;
}

export interface AddPreview {
  addedSeconds: number;
  totalSeconds: number;
  secondsBySkill: ReadonlyMap<number, number>;
}

export function useSkillLevels({
  editable,
  trainedSkills,
  queueProjection,
  schedule,
  schedulablePlan,
  scheduleInputs,
  loadedAtMs,
  onUpdate,
}: {
  editable: SkillPlanEditable;
  trainedSkills: ReadonlyMap<number, TrainedSkill>;
  queueProjection: QueueEndProjection;
  schedule: PlanScheduleResult;
  schedulablePlan: SchedulablePlan;
  scheduleInputs: PlanScheduleInputs;
  loadedAtMs: number;
  onUpdate: PlanEditorProps['onUpdate'];
}): SkillLevels {
  return useMemo(() => {
    const planned = new Map<number, number>();
    for (const { skillTypeID, targetLevel } of editable.entries) {
      planned.set(skillTypeID, Math.max(planned.get(skillTypeID) ?? 0, targetLevel));
    }
    for (const { skillTypeID, level } of schedule.scheduled) {
      planned.set(skillTypeID, Math.max(planned.get(skillTypeID) ?? 0, level));
    }
    const queued = new Map<number, number>();
    for (const level of queueProjection.paused ? [] : queueProjection.queuedLevels) {
      queued.set(level.skill_id, Math.max(queued.get(level.skill_id) ?? 0, level.finished_level));
    }
    const costs = new Map<string, number>();
    const trainedLevel = (id: number) => trainedSkills.get(id)?.level ?? 0;
    const trainingLevel = (id: number) => queued.get(id) ?? 0;
    const plannedLevel = (id: number) => planned.get(id) ?? 0;
    return {
      trainedLevel,
      trainingLevel,
      plannedLevel,
      higherLevels: (id) => {
        const top = Math.max(trainedLevel(id), trainingLevel(id), plannedLevel(id));
        return SKILL_LEVELS.filter((level) => level > top);
      },
      addedSeconds: (skillTypeID, targetLevel) => {
        const key = `${skillTypeID}:${targetLevel}`;
        const known = costs.get(key);
        if (known !== undefined) return known;
        const patch = extendSkill(editable, { skillTypeID, targetLevel });
        const next = schedulePlanWith({ ...schedulablePlan, ...patch }, scheduleInputs, loadedAtMs);
        const added = next.totalSeconds - schedule.totalSeconds;
        costs.set(key, added);
        return added;
      },
      add: (skillTypeID, targetLevel) =>
        onUpdate(extendSkill(editable, { skillTypeID, targetLevel })),
      preview: (entries) => {
        const next = schedulePlanWith(
          { ...schedulablePlan, ...appendImport(editable, entries) },
          scheduleInputs,
          loadedAtMs
        );
        const secondsBySkill = new Map<number, number>();
        for (const step of next.scheduled) {
          if (schedule.stepByKey.has(stepKey(step))) continue;
          secondsBySkill.set(
            step.skillTypeID,
            (secondsBySkill.get(step.skillTypeID) ?? 0) + step.seconds
          );
        }
        return {
          addedSeconds: next.totalSeconds - schedule.totalSeconds,
          totalSeconds: next.totalSeconds,
          secondsBySkill,
        };
      },
    };
  }, [
    editable,
    trainedSkills,
    queueProjection,
    schedule,
    schedulablePlan,
    scheduleInputs,
    loadedAtMs,
    onUpdate,
  ]);
}
