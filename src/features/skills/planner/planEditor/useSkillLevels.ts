import { useMemo } from 'react';
import type { QueueEndProjection } from '@/engine/skills/queueStatus';
import type { TrainedSkill } from '@/engine/types';
import { schedulePlanWith, type PlanScheduleInputs, type SchedulablePlan } from '../planSchedule';
import { addEntry, type SkillPlanEditable } from '../skillPlanEdit';
import type { PlanScheduleResult } from './usePlanSchedule';
import type { PlanEditorProps } from './types';

export interface SkillLevels {
  trainedLevel: (skillTypeID: number) => number;
  trainingLevel: (skillTypeID: number) => number;
  plannedLevel: (skillTypeID: number) => number;
  higherLevels: (skillTypeID: number) => number[];
  addedSeconds: (skillTypeID: number, targetLevel: number) => number;
  add: (skillTypeID: number, targetLevel: number) => void;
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
    const head = queueProjection.paused ? undefined : queueProjection.queuedLevels[0];
    const trainedLevel = (id: number) => trainedSkills.get(id)?.level ?? 0;
    const trainingLevel = (id: number) => (head?.skill_id === id ? head.finished_level : 0);
    const plannedLevel = (id: number) => planned.get(id) ?? 0;
    return {
      trainedLevel,
      trainingLevel,
      plannedLevel,
      higherLevels: (id) => {
        const top = Math.max(trainedLevel(id), trainingLevel(id), plannedLevel(id));
        return [1, 2, 3, 4, 5].filter((level) => level > top);
      },
      addedSeconds: (skillTypeID, targetLevel) => {
        const patch = addEntry(editable, { skillTypeID, targetLevel });
        const next = schedulePlanWith({ ...schedulablePlan, ...patch }, scheduleInputs, loadedAtMs);
        return next.totalSeconds - schedule.totalSeconds;
      },
      add: (skillTypeID, targetLevel) => onUpdate(addEntry(editable, { skillTypeID, targetLevel })),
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
