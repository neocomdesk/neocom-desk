import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, NativeSelect, SegmentedControl, TypeIcon } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { evaluateFitGoal, fittingNeededSkills } from '@/engine/fitGoal';
import { romanLevel } from '@/engine/projection';
import { entriesToAdd, skillNeeds, targetLevelOf } from '@/engine/skills/skillNeeds';
import type { EngineSkill, PlanEntry, TrainedSkill } from '@/engine/types';
import { loadRequirementsForTypes } from '@/features/fittings/skillRequirements';
import { masteryTierEntries } from '@/features/fittings/shipTree/shipTreeModel';
import { useMasteries } from '@/features/fittings/useMasteries';
import { tappableRowClassName, touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { formatCountdown } from '@/lib/duration';
import { formatLocalDate } from '@/lib/localDate';
import { useTimeZone } from '@/lib/timeFormat';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { LevelLegend, LevelPicker } from '../LevelPicker';
import type { SkillLevels } from '../planEditor/useSkillLevels';
import { SKILL_LEVELS } from '../rowAnnouncer';
import type { Choice } from './pickerChoices';

export interface GoalRequest {
  id: string;
  name: string;
  needed: readonly PlanEntry[];
}

export interface PickerPlan {
  entries: readonly PlanEntry[];
  engineSkills: ReadonlyMap<number, EngineSkill>;
  trainedSkills: ReadonlyMap<number, TrainedSkill>;
  nameFor: (skillTypeID: number) => string;
  levels: SkillLevels;
  startDate: Date;
}

const PRESET_FLOORS = { required: 0, four: 4, five: 5 } as const;
type Preset = keyof typeof PRESET_FLOORS;

export function FitDetail({
  plan,
  choice,
  onAdd,
}: {
  plan: PickerPlan;
  choice: Choice;
  onAdd: (entries: readonly PlanEntry[], goal?: GoalRequest) => void;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const { entries, engineSkills, trainedSkills, nameFor, levels, startDate } = plan;
  const load = useCallback(() => loadRequirementsForTypes(choice.typeIds), [choice.typeIds]);
  const requirements = useKeyedLoad(choice.key, load);
  const masteries = useMasteries();
  const tiers =
    masteries.status === 'loaded' && choice.hullId !== undefined
      ? masteries.masteries[String(choice.hullId)]
      : undefined;
  const [mastery, setMastery] = useState(0);
  const [preset, setPreset] = useState<Preset>('required');
  const [picked, setPicked] = useState<ReadonlyMap<number, number>>(new Map());
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [trackGoal, setTrackGoal] = useState(true);
  const trainedLevel = useCallback(
    (id: number) => trainedSkills.get(id)?.level ?? 0,
    [trainedSkills]
  );

  const needs = useMemo(() => {
    if (requirements.status !== 'ready') return [];
    const required = [...requirements.data.byType.values()]
      .flat()
      .map((r) => ({ skillTypeID: r.skillTypeID, targetLevel: r.level }));
    const extra = tiers ? masteryTierEntries(tiers, mastery, trainedLevel) : [];
    return skillNeeds([...required, ...extra], engineSkills, trainedSkills);
  }, [requirements, tiers, mastery, trainedLevel, engineSkills, trainedSkills]);
  const choices = { floor: PRESET_FLOORS[preset], picked, skipped };
  const toAdd = entriesToAdd(needs, choices, trainedSkills, entries);
  const preview = levels.preview(toAdd);

  if (requirements.status !== 'ready') {
    return (
      <p className="flex-1 p-3 text-xs text-text-dim">
        {requirements.status === 'failed' ? t('plans.fitGoal.unknown') : t('plans.fitGoal.loading')}
      </p>
    );
  }
  if (requirements.data.unknownTypeIds.length > 0) {
    return <p className="flex-1 p-3 text-xs text-text-dim">{t('plans.fitGoal.unknown')}</p>;
  }

  const goalSkills = choice.fit?.savedId
    ? fittingNeededSkills(choice.fit.fitting, requirements.data.byType)
    : [];
  const after = [...entries, ...toAdd].map((e) => ({
    skillTypeID: e.skillTypeID,
    level: e.targetLevel,
  }));
  const goalState = evaluateFitGoal(
    goalSkills,
    new Map([...trainedSkills].map(([id, skill]) => [id, skill.level])),
    after
  ).state;
  const goal =
    choice.fit?.savedId && goalState === 'in-plan'
      ? { id: choice.fit.savedId, name: choice.name, needed: goalSkills }
      : undefined;
  const addable = toAdd.length > 0 || (goal !== undefined && trackGoal);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
        <div className="flex min-w-0 items-center gap-3">
          <TypeIcon typeId={choice.typeId} size={64} width={40} height={40} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{choice.name}</p>
            <p className="text-xs text-text-dim">
              {choice.sub} ·{' '}
              {needs.length === 0
                ? t('plans.fitGoal.flyableNow')
                : t('plans.fromFit.skillsToTrain', { count: needs.length })}
            </p>
          </div>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {tiers && (
            <span className="block w-32">
              <NativeSelect
                size="sm"
                aria-label={t('plans.fromFit.mastery')}
                value={mastery}
                onChange={(e) => setMastery(Number(e.target.value))}
              >
                <option value={0}>{t('plans.fromFit.noMastery')}</option>
                {SKILL_LEVELS.map((tier) => (
                  <option key={tier} value={tier}>
                    {t('plans.fromFit.masteryTier', { level: romanLevel(tier) })}
                    {masteryTierEntries(tiers, tier, trainedLevel).length === 0 ? ' ✓' : ''}
                  </option>
                ))}
              </NativeSelect>
            </span>
          )}
          <SegmentedControl
            size="sm"
            label={t('plans.fromFit.trainTo')}
            value={preset}
            onChange={(value) => {
              setPreset(value);
              setPicked(new Map());
            }}
            options={[
              { value: 'required', label: t('plans.fromFit.needed') },
              { value: 'four', label: t('plans.fromFit.allLevel', { level: romanLevel(4) }) },
              { value: 'five', label: t('plans.fromFit.allLevel', { level: romanLevel(5) }) },
            ]}
          />
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-1">
        <div className="py-2">
          <LevelLegend picking />
        </div>
        <ul className="divide-y divide-line">
          {needs.map((need) => {
            const id = need.skillTypeID;
            const name = nameFor(id);
            const target = targetLevelOf(need, choices);
            const planned = levels.plannedLevel(id);
            const seconds = preview.secondsBySkill.get(id);
            const time = seconds ? formatCountdown(seconds) : '';
            return (
              <li
                key={id}
                className={cx(
                  'flex flex-wrap items-center gap-2 py-1 text-xs',
                  skipped.has(id) && 'opacity-50'
                )}
              >
                {planned >= target ? (
                  <Icon.Done
                    size={Icon.ICON_SIZE.md}
                    className="shrink-0 text-accent"
                    aria-label={t('plans.levelPlanned')}
                  />
                ) : (
                  <label className={touchCheckboxLabelClassName}>
                    <Checkbox
                      aria-label={t('plans.fromFit.include', { name })}
                      checked={!skipped.has(id)}
                      onChange={() => {
                        const next = new Set(skipped);
                        if (!next.delete(id)) next.add(id);
                        setSkipped(next);
                      }}
                    />
                  </label>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{name}</span>
                  <span className="block text-[0.6875rem] text-text-dim tabular-nums md:hidden">
                    {time}
                  </span>
                </span>
                <span className="hidden w-14 shrink-0 text-right text-text-dim tabular-nums md:block">
                  {time}
                </span>
                <LevelPicker
                  name={name}
                  trained={trainedLevel(id)}
                  training={levels.trainingLevel(id)}
                  planned={planned}
                  adding={skipped.has(id) ? 0 : target}
                  required={need.level}
                  onPick={(level) => {
                    setPicked(new Map(picked).set(id, level));
                    setSkipped(new Set([...skipped].filter((other) => other !== id)));
                  }}
                />
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line bg-panel-2 p-3 text-xs">
        <span className="tabular-nums">
          <span className="font-semibold">
            {t('plans.fromFit.levelCount', { count: toAdd.length })}
          </span>
          <span className="text-text-dim"> · </span>
          <span className="font-semibold">{formatCountdown(preview.addedSeconds)}</span>
          <span className="text-text-dim">
            {' · '}
            {t('plans.fromFit.planDone', {
              date: formatLocalDate(
                new Date(startDate.getTime() + preview.totalSeconds * 1000),
                timeZone
              ),
            })}
          </span>
        </span>
        <span className="flex items-center gap-4 max-md:w-full max-md:justify-between">
          {goal && (
            <label className={cx('flex items-center gap-1.5', tappableRowClassName)}>
              <Checkbox checked={trackGoal} onChange={() => setTrackGoal(!trackGoal)} />
              {t('plans.fromFit.trackGoal')}
            </label>
          )}
          <Button
            variant="primary"
            size="sm"
            disabled={!addable}
            onClick={() => onAdd(toAdd, trackGoal ? goal : undefined)}
          >
            {t('plans.fromFit.addToPlan')}
          </Button>
        </span>
      </div>
    </div>
  );
}
