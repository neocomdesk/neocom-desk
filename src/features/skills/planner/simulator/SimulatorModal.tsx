import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, NativeSelect, SegmentedControl } from '@/components/ui';
import type { MarkerSetup } from '@/engine/types';
import {
  clearCharacterAccelerator,
  setCharacterAccelerator,
} from '@/features/accelerator/characterAccelerators';
import { formatCountdown } from '@/lib/duration';
import { formatLocalDate } from '@/lib/localDate';
import { createNumberFormat } from '@/lib/numberLocale';
import { useTimeZone } from '@/lib/timeFormat';
import { useIsPhone } from '@/lib/useIsPhone';
import { schedulePlan, type PlanScheduleInputs, type SchedulablePlan } from '../planSchedule';
import type { PlanEditorProps } from '../planEditor/types';
import type { PlanScheduleResult } from '../planEditor/usePlanSchedule';
import { alignedMarkerAttributes, type SkillPlanEditable } from '../skillPlanEdit';
import { whatIfImplants, normalizeWhatIfSelection } from '../whatIfImplants';
import {
  attributesOf,
  bestRemapFor,
  canApply,
  draftChanges,
  implantsBefore,
  markerDraft,
  markerScopes,
  planSections,
  scopeForMarker,
  sectionSeconds,
  simulationChange,
  skillChanges,
  wholePlanDraft,
  type SimDraft,
} from './simulation';
import { CompareTable, Figure, NOTICEABLE_SECONDS } from './SimulatorCompare';
import { SimulatorStats } from './SimulatorStats';

const currentTime = () => Date.now();
const SHOWN_SKILLS = { phone: 4, wide: 6 };
const SEGMENTED_MARKERS = 3;
const WHOLE_PLAN = 'plan';
const percent = createNumberFormat({ style: 'percent', maximumFractionDigits: 1 });

export interface SimulatorModalProps {
  characterId: number;
  initialScope: number | null;
  plan: SchedulablePlan;
  editable: SkillPlanEditable;
  inputs: PlanScheduleInputs;
  schedule: PlanScheduleResult;
  nowMs: number;
  markerAttributesFor: (markerIndex: number) => MarkerSetup | undefined;
  hasOverride: (markerIndex: number) => boolean;
  onClearOverride: (markerIndex: number) => void;
  nameFor: (skillTypeID: number) => string;
  onUpdate: PlanEditorProps['onUpdate'];
  onClose: () => void;
}

export function SimulatorModal({
  characterId,
  initialScope,
  plan,
  editable,
  inputs,
  schedule,
  nowMs,
  markerAttributesFor,
  hasOverride,
  onClearOverride,
  nameFor,
  onUpdate,
  onClose,
}: SimulatorModalProps) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const phone = useIsPhone();
  const planImplants = whatIfImplants(
    normalizeWhatIfSelection(plan.whatIfImplants),
    inputs.implants
  );
  const steps = schedule.scheduled;
  const markerSteps = schedule.markerStepIndices;
  const setups = editable.markers?.map((_, i) => markerAttributesFor(i) ?? null) ?? [];
  const ownSetups = alignedMarkerAttributes(editable);
  const inheritedFor = (scope: number | null) =>
    scope === null ? planImplants : implantsBefore(ownSetups, scope, planImplants);
  const initialFor = (scope: number | null): SimDraft =>
    scope === null
      ? wholePlanDraft(inputs.attributes, planImplants, inputs.accelerator, nowMs)
      : markerDraft(setups[scope] ?? inputs.attributes, inheritedFor(scope));

  const [opened] = useState(() =>
    initialScope === null ? null : scopeForMarker(markerSteps, initialScope)
  );
  const scopes = markerScopes(markerSteps, steps.length, opened);
  const [scope, setScope] = useState(opened);
  const [drafts, setDrafts] = useState<ReadonlyMap<number | null, SimDraft>>(new Map());
  const initial = initialFor(scope);
  const draft = drafts.get(scope) ?? initial;
  const changed = draftChanges(draft, initial);
  const edit = (patch: Partial<SimDraft>) =>
    setDrafts(new Map(drafts).set(scope, { ...draft, ...patch }));
  const reset = () => {
    const next = new Map(drafts);
    next.delete(scope);
    setDrafts(next);
  };

  const changeAt = (atMs: number) =>
    simulationChange(editable, scope, draft, initial, inheritedFor(scope), atMs);
  const change = changeAt(nowMs);
  const simulated = changed.any
    ? schedulePlan(
        { ...plan, ...change.patch },
        {
          ...inputs,
          accelerator: change.accelerator
            ? { id: '', characterId, updatedAt: nowMs, ...change.accelerator }
            : inputs.accelerator,
        },
        nowMs
      )
    : schedule;

  const now = schedule.totalSeconds;
  const next = simulated.totalSeconds;
  const diff = next - now;
  const noticeable = Math.abs(diff) >= NOTICEABLE_SECONDS;
  const date = (seconds: number) =>
    formatLocalDate(new Date(schedule.startDate.getTime() + seconds * 1000), timeZone);

  const sections = planSections(markerSteps, steps.length);
  const skills = skillChanges(steps, simulated.scheduled);
  const shown = skills.slice(0, phone ? SHOWN_SKILLS.phone : SHOWN_SKILLS.wide);
  const remapName = (i: number) => t('plans.sim.fromRemap', { number: i + 1 });
  const scopeOptions = [
    { value: WHOLE_PLAN, label: t('plans.sim.wholePlan') },
    ...scopes.map((i) => ({ value: String(i), label: remapName(i) })),
  ];
  const chooseScope = (value: string) => setScope(value === WHOLE_PLAN ? null : Number(value));

  const section = scope === null ? { from: 0, to: steps.length } : sections[scope + 1];

  function bestRemap() {
    edit({
      attributes: bestRemapFor(
        steps,
        section,
        inputs.catalog.engineSkills,
        draft,
        schedule.startDate,
        inputs.cloneState
      ),
    });
  }

  async function apply(atMs: number) {
    const { patch, accelerator } = changeAt(atMs);
    if (Object.keys(patch).length > 0) await onUpdate(patch);
    if (accelerator) {
      const { bonus, expiresAt } = accelerator;
      await (bonus > 0 && expiresAt > atMs
        ? setCharacterAccelerator(characterId, bonus, expiresAt)
        : clearCharacterAccelerator(characterId));
    }
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      placement={phone ? 'page' : 'wide'}
      title={t('plans.sim.open')}
      dirty={[...drafts].some(([key, value]) => draftChanges(value, initialFor(key)).any)}
      footer={
        <div className="w-full space-y-2">
          {scope === null && changed.remapped && markerSteps.length > 0 && (
            <p className="text-right text-xs text-warning">
              {t('plans.sim.replaces', { count: markerSteps.length })}
            </p>
          )}
          {change.accelerator && (
            <p className="text-right text-xs text-warning">{t('plans.sim.allPlans')}</p>
          )}
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap gap-2">
              <Button size="sm" disabled={!changed.any} onClick={reset}>
                {t('plans.sim.reset')}
              </Button>
              {scope !== null && hasOverride(scope) && (
                <Button
                  size="sm"
                  onClick={() => {
                    onClearOverride(scope);
                    onClose();
                  }}
                >
                  {t('plans.markerAttributesClear')}
                </Button>
              )}
            </span>
            <Button
              size="sm"
              variant="primary"
              disabled={!canApply(draft, initial, scope)}
              onClick={() => void apply(currentTime())}
            >
              {scope === null
                ? t('plans.sim.applyWhole')
                : t('plans.sim.applyRemap', { number: scope + 1 })}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        <div aria-live="polite" className="flex divide-x divide-line border-b border-line pb-3">
          <Figure
            label={t('plans.sim.planNow')}
            value={formatCountdown(now)}
            sub={t('plans.sim.done', { date: date(now) })}
          />
          <Figure
            label={t('plans.sim.ifApplied')}
            value={formatCountdown(next)}
            sub={t('plans.sim.done', { date: date(next) })}
          />
          <Figure
            label={diff <= 0 ? t('plans.sim.saves') : t('plans.sim.costs')}
            value={noticeable ? formatCountdown(Math.abs(diff)) : '—'}
            sub={noticeable && now > 0 ? percent(Math.abs(diff) / now) : ''}
            tone={!noticeable ? 'text-text-dim' : diff < 0 ? 'text-success' : 'text-warning'}
          />
        </div>
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-[minmax(0,11fr)_minmax(0,10fr)]">
          <div className="space-y-3">
            {scopes.length > SEGMENTED_MARKERS ? (
              <NativeSelect
                size="sm"
                aria-label={t('plans.sim.change')}
                value={scope === null ? WHOLE_PLAN : String(scope)}
                onChange={(e) => chooseScope(e.target.value)}
              >
                {scopeOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </NativeSelect>
            ) : (
              scopes.length > 0 && (
                <SegmentedControl
                  size="sm"
                  fill
                  label={t('plans.sim.change')}
                  value={scope === null ? WHOLE_PLAN : String(scope)}
                  onChange={chooseScope}
                  options={scopeOptions}
                />
              )
            )}
            <SimulatorStats
              draft={draft}
              initial={initial}
              cloneImplants={attributesOf(inputs.implants)}
              markerScope={scope !== null}
              onChange={edit}
              onBestRemap={section.to > section.from ? bestRemap : undefined}
            />
          </div>
          <div className="space-y-5">
            {sections.length > 1 && (
              <CompareTable
                title={t('plans.sim.section')}
                rows={sections.map((section, i) => ({
                  key: i,
                  label: i === 0 ? t('plans.sim.start') : remapName(i - 1),
                  now: sectionSeconds(steps, section),
                  next: sectionSeconds(simulated.scheduled, section),
                }))}
              />
            )}
            <CompareTable
              title={changed.any ? t('plans.sim.biggest') : t('plans.sim.skill')}
              rows={shown.map((row) => ({
                key: row.skillTypeID,
                label: nameFor(row.skillTypeID),
                now: row.now,
                next: row.next,
              }))}
              hidden={skills.length - shown.length}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
