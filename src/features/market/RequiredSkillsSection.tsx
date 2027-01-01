import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { romanLevel } from '@/engine/projection';
import type { TrainedSkill } from '@/engine/types';
import type { RequiredSkill } from '@/features/skills/dogma';
import { isEntryCovered, plannedLevelFor } from '@/features/skills/planner/reorder';
import { SkillLink } from '@/features/entities';
import { SkillRow } from '@/features/skills/SkillRow';
import { skillTrainingStatus } from '@/features/skills/skillStatus';
import { TargetPlanPicker } from '@/features/skills/TargetPlanPicker';
import { targetPlanEntries, type TargetPlan } from '@/features/skills/useTargetPlan';
import { skillNameOrFallback } from './skillNameOrFallback';

export function RequiredSkillsSection({
  requiredSkills,
  skillNames,
  trainedSkills,
  target,
  hasCharacter,
  itemName,
}: {
  requiredSkills: readonly RequiredSkill[];
  skillNames: Readonly<Record<number, string>>;
  trainedSkills: ReadonlyMap<number, TrainedSkill>;
  target: TargetPlan;
  hasCharacter: boolean;
  itemName: string;
}) {
  const { t } = useTranslation();
  if (requiredSkills.length === 0) return null;

  const planEntries = targetPlanEntries(target);
  const untrained = requiredSkills.filter(
    (req) => (trainedSkills.get(req.skillTypeID)?.level ?? 0) < req.level
  );
  const unplanned = untrained.filter(
    (req) => !isEntryCovered(planEntries, req.skillTypeID, req.level)
  );
  const addLabel =
    target.plans?.length === 0
      ? t('skills.fitCheck.createPlanAndAdd')
      : unplanned.length > 1
        ? t('skills.fitCheck.addAllToPlan')
        : t('skills.requiredSkills.addToPlan');

  return (
    <div>
      <div className="flex items-center justify-between border-b border-line pb-1">
        <h3 className={eyebrowClassName}>{t('skills.requiredSkills.title')}</h3>
        {hasCharacter && untrained.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <TargetPlanPicker target={target} />
            {unplanned.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void target.addEntries(
                    unplanned.map((req) => ({
                      skillTypeID: req.skillTypeID,
                      targetLevel: req.level,
                    })),
                    itemName
                  )
                }
              >
                {addLabel}
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="mt-1 space-y-1">
        {requiredSkills.map((req) => {
          const name = skillNameOrFallback(req.skillTypeID, skillNames);
          if (!hasCharacter) {
            return (
              <NameOnlySkillRow
                key={req.skillTypeID}
                name={name}
                level={req.level}
                skillTypeID={req.skillTypeID}
              />
            );
          }
          const currentLevel = trainedSkills.get(req.skillTypeID)?.level ?? 0;
          const planned = isEntryCovered(planEntries, req.skillTypeID, req.level);
          return (
            <SkillRow
              key={req.skillTypeID}
              name={`${name} ${romanLevel(req.level)}`}
              skillTypeID={req.skillTypeID}
              planEntries={planEntries}
              status={skillTrainingStatus(currentLevel, req.level)}
              currentLevel={currentLevel}
              requiredLevel={req.level}
              plannedLevel={plannedLevelFor(planEntries, req.skillTypeID)}
              inPlanLabel={planned ? t('skills.requiredSkills.added') : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}

function NameOnlySkillRow({
  name,
  level,
  skillTypeID,
}: {
  name: string;
  level: number;
  skillTypeID: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 text-xs">
      <SkillLink typeId={skillTypeID} className="flex-1">
        {name}
      </SkillLink>
      <span className="text-text-dim">{t('plans.level', { level })}</span>
    </div>
  );
}
