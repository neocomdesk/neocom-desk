import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, Modal, NativeSelect, SegmentedControl } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import { BASE_ATTRIBUTE_MAX, BASE_ATTRIBUTE_MIN } from '@/engine/attributeBaseline';
import { ATTRIBUTE_NAMES, bestAttributes } from '@/engine/optimizer';
import type { MarkerSetup } from '@/engine/types';
import {
  clearCharacterAccelerator,
  setCharacterAccelerator,
} from '@/features/accelerator/characterAccelerators';
import { cx } from '@/lib/cx';
import { formatCountdown } from '@/lib/duration';
import { formatLocalDate } from '@/lib/localDate';
import { useTimeZone } from '@/lib/timeFormat';
import { useIsPhone } from '@/lib/useIsPhone';
import { schedulePlan, type PlanScheduleInputs, type SchedulablePlan } from '../planSchedule';
import type { PlanEditorProps } from '../planEditor/types';
import type { PlanScheduleResult } from '../planEditor/usePlanSchedule';
import type { SkillPlanEditable } from '../skillPlanEdit';
import { whatIfImplants, normalizeWhatIfSelection } from '../whatIfImplants';
import {
  attributesOf,
  canApply,
  draftChanges,
  markerDraft,
  pointsLeft,
  sameAttributes,
  simulationChange,
  wholePlanDraft,
  type SimDraft,
} from './simulation';

const IMPLANT_BONUSES = [0, 1, 2, 3, 4, 5];
const ACCELERATOR_BONUSES = [0, 2, 3, 4, 5, 6, 8, 9, 10, 12];
const ACCELERATOR_DAYS = [1, 3, 7, 14, 30];
const SHOWN_SKILLS = { phone: 4, wide: 6 };

const withOption = (options: readonly number[], value: number) =>
  options.includes(value) ? options : [...options, value].sort((a, b) => a - b);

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
  const draftFor = (scope: number | null): SimDraft =>
    scope === null
      ? wholePlanDraft(inputs.attributes, planImplants, inputs.accelerator, nowMs)
      : markerDraft(markerAttributesFor(scope) ?? inputs.attributes, planImplants);

  const [scope, setScope] = useState(initialScope);
  const [initial, setInitial] = useState(() => draftFor(initialScope));
  const [draft, setDraft] = useState(initial);
  const changed = draftChanges(draft, initial);
  const edit = (patch: Partial<SimDraft>) => setDraft({ ...draft, ...patch });
  const reset = (to = scope) => {
    const next = draftFor(to);
    setInitial(next);
    setDraft(next);
  };

  const change = simulationChange(editable, scope, draft, initial, planImplants, nowMs);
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

  const steps = schedule.scheduled;
  const now = schedule.totalSeconds;
  const next = simulated.totalSeconds;
  const diff = next - now;
  const date = (seconds: number) =>
    formatLocalDate(new Date(schedule.startDate.getTime() + seconds * 1000), timeZone);
  const sum = (list: readonly { seconds: number }[], from: number, to: number) =>
    list.slice(from, to).reduce((total, s) => total + s.seconds, 0);

  const cuts = [0, ...schedule.markerStepIndices, steps.length];
  const sections = cuts.slice(0, -1).map((from, i) => ({ from, to: cuts[i + 1] }));
  const bySkill = new Map<number, { now: number; next: number }>();
  steps.forEach((step, i) => {
    const row = bySkill.get(step.skillTypeID) ?? { now: 0, next: 0 };
    bySkill.set(step.skillTypeID, {
      now: row.now + step.seconds,
      next: row.next + (simulated.scheduled[i]?.seconds ?? 0),
    });
  });
  const skills = [...bySkill]
    .sort(([, a], [, b]) => Math.abs(b.next - b.now) - Math.abs(a.next - a.now))
    .slice(0, phone ? SHOWN_SKILLS.phone : SHOWN_SKILLS.wide);

  const left = pointsLeft(draft.attributes);
  const uniform = ATTRIBUTE_NAMES.every((n) => draft.implants[n] === draft.implants.intelligence)
    ? String(draft.implants.intelligence)
    : 'mixed';
  const markerCount = schedule.markerStepIndices.length;

  function bestRemap() {
    const section = scope === null ? { from: 0, to: steps.length } : sections[scope + 1];
    const boosters =
      draft.bonus > 0
        ? [
            {
              bonus: attributesOf(Object.fromEntries(ATTRIBUTE_NAMES.map((n) => [n, draft.bonus]))),
              expiresAt: new Date(schedule.startDate.getTime() + draft.days * 86_400_000),
            },
          ]
        : [];
    edit({
      attributes: bestAttributes(
        steps.slice(section.from, section.to),
        inputs.catalog.engineSkills,
        draft.implants,
        boosters.length > 0 ? { startDate: schedule.startDate, boosters } : undefined
      ).attributes,
    });
  }

  async function apply() {
    if (Object.keys(change.patch).length > 0) await onUpdate(change.patch);
    if (change.accelerator) {
      const { bonus, expiresAt } = change.accelerator;
      await (bonus > 0
        ? setCharacterAccelerator(characterId, bonus, expiresAt)
        : clearCharacterAccelerator(characterId));
    }
    onClose();
  }

  const delta = (seconds: number) =>
    Math.abs(seconds) < 60 ? (
      <span className="text-text-dim">—</span>
    ) : (
      <span className={seconds < 0 ? 'text-success' : 'text-warning'}>
        {seconds < 0 ? '−' : '+'}
        {formatCountdown(Math.abs(seconds))}
      </span>
    );
  const figure = (label: string, value: ReactNode, sub: ReactNode, tone = '') => (
    <div className="min-w-0 flex-1 px-3 first:pl-0">
      <p className={eyebrowClassName}>{label}</p>
      <p className={cx('text-base font-semibold whitespace-nowrap tabular-nums md:text-xl', tone)}>
        {value}
      </p>
      <p className="text-[0.6875rem] text-text-dim tabular-nums">{sub}</p>
    </div>
  );
  const th = cx(eyebrowClassName, 'pb-1 pl-3 text-right font-semibold');
  const compare = (
    title: string,
    rows: readonly { key: number; label: string; now: number; next: number }[]
  ) => (
    <table className="w-full">
      <thead>
        <tr>
          <th className={cx(eyebrowClassName, 'w-full pb-1 text-left')}>{title}</th>
          <th className={th}>{t('plans.sim.now')}</th>
          <th className={th}>{t('plans.sim.new')}</th>
          <th className={th}>{t('plans.sim.diff')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-t border-line">
            <td className="max-w-0 truncate py-1.5 pr-2">{row.label}</td>
            <td className="py-1.5 pl-2 text-right whitespace-nowrap text-text-dim tabular-nums">
              {formatCountdown(row.now)}
            </td>
            <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular-nums">
              {formatCountdown(row.next)}
            </td>
            <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular-nums">
              {delta(row.next - row.now)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  const implantOption = (n: number) => (n === 0 ? t('plans.sim.none') : `+${n}`);

  return (
    <Modal
      open
      onClose={onClose}
      placement={phone ? 'page' : 'wide'}
      title={t('plans.sim.open')}
      dirty={changed.any}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap gap-2">
            <Button size="sm" disabled={!changed.any} onClick={() => reset()}>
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
          <span className="flex flex-wrap items-center justify-end gap-3">
            {scope === null && changed.remapped && markerCount > 0 && (
              <span className="text-xs text-warning">
                {t('plans.sim.replaces', { count: markerCount })}
              </span>
            )}
            <Button
              size="sm"
              variant="primary"
              disabled={!canApply(draft, initial, scope)}
              onClick={() => void apply()}
            >
              {scope === null
                ? t('plans.sim.applyWhole')
                : t('plans.sim.applyRemap', { number: scope + 1 })}
            </Button>
          </span>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="flex divide-x divide-line border-b border-line pb-3">
          {figure(
            t('plans.sim.planNow'),
            formatCountdown(now),
            t('plans.sim.done', { date: date(now) })
          )}
          {figure(
            t('plans.sim.ifApplied'),
            formatCountdown(next),
            t('plans.sim.done', { date: date(next) })
          )}
          {figure(
            diff <= 0 ? t('plans.sim.saves') : t('plans.sim.costs'),
            Math.abs(diff) < 60 ? '—' : formatCountdown(Math.abs(diff)),
            now > 0 ? `${((Math.abs(diff) / now) * 100).toFixed(1)}%` : '',
            Math.abs(diff) < 60 ? 'text-text-dim' : diff < 0 ? 'text-success' : 'text-warning'
          )}
        </div>
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-[minmax(0,11fr)_minmax(0,10fr)]">
          <div className="space-y-3">
            {markerCount > 0 && (
              <SegmentedControl
                size="sm"
                fill
                label={t('plans.sim.change')}
                value={String(scope)}
                onChange={(value) => {
                  const to = value === 'null' ? null : Number(value);
                  setScope(to);
                  reset(to);
                }}
                options={[
                  { value: 'null', label: t('plans.sim.wholePlan') },
                  ...schedule.markerStepIndices.map((_, i) => ({
                    value: String(i),
                    label: t('plans.sim.fromRemap', { number: i + 1 }),
                  })),
                ]}
              />
            )}
            <table className="w-full">
              <thead>
                <tr>
                  <th className={cx(eyebrowClassName, 'text-left')}>{t('plans.sim.stats')}</th>
                  <th className={cx(eyebrowClassName, 'text-center')}>{t('plans.sim.remap')}</th>
                  <th className={cx(eyebrowClassName, 'text-center')}>{t('plans.sim.implant')}</th>
                  <th className={cx(eyebrowClassName, 'text-right')}>{t('plans.sim.total')}</th>
                </tr>
              </thead>
              <tbody>
                {ATTRIBUTE_NAMES.map((name) => {
                  const label = t(`skills.attr.${name}`);
                  const value = draft.attributes[name];
                  const was = initial.attributes[name] + initial.implants[name] + initial.bonus;
                  const total = value + draft.implants[name] + draft.bonus;
                  const step = (by: number) =>
                    edit({ attributes: { ...draft.attributes, [name]: value + by } });
                  return (
                    <tr key={name}>
                      <td className="py-1">{label}</td>
                      <td className="py-1">
                        <span className="flex items-center justify-center gap-1">
                          <IconButton
                            size="sm"
                            icon={<Icon.Decrease />}
                            label={t('plans.sim.less', { name: label })}
                            disabled={value <= BASE_ATTRIBUTE_MIN}
                            onClick={() => step(-1)}
                          />
                          <span className="w-6 text-center text-sm font-semibold tabular-nums">
                            {value}
                          </span>
                          <IconButton
                            size="sm"
                            icon={<Icon.Increase />}
                            label={t('plans.sim.more', { name: label })}
                            disabled={value >= BASE_ATTRIBUTE_MAX || left <= 0}
                            onClick={() => step(1)}
                          />
                        </span>
                      </td>
                      <td className="py-1">
                        <span className="mx-auto block w-16">
                          <NativeSelect
                            size="sm"
                            aria-label={t('plans.sim.implantFor', { name: label })}
                            value={draft.implants[name]}
                            onChange={(e) =>
                              edit({
                                implants: { ...draft.implants, [name]: Number(e.target.value) },
                              })
                            }
                          >
                            {withOption(IMPLANT_BONUSES, draft.implants[name]).map((n) => (
                              <option key={n} value={n}>
                                {n === 0 ? '—' : `+${n}`}
                              </option>
                            ))}
                          </NativeSelect>
                        </span>
                      </td>
                      <td className="py-1 text-right whitespace-nowrap tabular-nums">
                        {total !== was && <span className="text-text-dim">{was} → </span>}
                        <span
                          className={cx(
                            'text-sm font-semibold',
                            total > was && 'text-success',
                            total < was && 'text-warning'
                          )}
                        >
                          {total}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="flex items-center justify-between gap-2">
              <span className={cx('tabular-nums', left !== 0 ? 'text-warning' : 'text-text-dim')}>
                {t('plans.sim.pointsLeft', { count: left })}
              </span>
              <Button size="sm" onClick={bestRemap}>
                <Icon.OptimizeRemaps size={Icon.ICON_SIZE.sm} aria-hidden />{' '}
                {t('plans.sim.bestRemap')}
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2 border-t border-line pt-3">
              <label className="space-y-1">
                <span className={eyebrowClassName}>{t('plans.sim.allImplants')}</span>
                <NativeSelect
                  size="sm"
                  value={uniform}
                  onChange={(e) => {
                    const { value } = e.target;
                    if (value === 'current') edit({ implants: attributesOf(inputs.implants) });
                    else if (value !== 'mixed') {
                      edit({
                        implants: attributesOf(
                          Object.fromEntries(ATTRIBUTE_NAMES.map((n) => [n, Number(value)]))
                        ),
                      });
                    }
                  }}
                >
                  {uniform === 'mixed' && <option value="mixed">{t('plans.sim.mixed')}</option>}
                  {!sameAttributes(draft.implants, attributesOf(inputs.implants)) && (
                    <option value="current">{t('plans.sim.currentClone')}</option>
                  )}
                  {IMPLANT_BONUSES.map((n) => (
                    <option key={n} value={n}>
                      {implantOption(n)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="space-y-1">
                <span className={eyebrowClassName}>{t('plans.sim.accelerator')}</span>
                <NativeSelect
                  size="sm"
                  value={draft.bonus}
                  onChange={(e) => edit({ bonus: Number(e.target.value) })}
                >
                  {withOption(ACCELERATOR_BONUSES, draft.bonus).map((n) => (
                    <option key={n} value={n}>
                      {implantOption(n)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="space-y-1">
                <span className={eyebrowClassName}>{t('plans.sim.lasts')}</span>
                <NativeSelect
                  size="sm"
                  disabled={draft.bonus === 0}
                  value={draft.days}
                  onChange={(e) => edit({ days: Number(e.target.value) })}
                >
                  {withOption(ACCELERATOR_DAYS, draft.days).map((n) => (
                    <option key={n} value={n}>
                      {t('plans.sim.days', { count: n })}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
          </div>
          <div className="space-y-5">
            {sections.length > 1 &&
              compare(
                t('plans.sim.section'),
                sections.map((s, i) => ({
                  key: i,
                  label: i === 0 ? t('plans.sim.start') : t('plans.sim.fromRemap', { number: i }),
                  now: sum(steps, s.from, s.to),
                  next: sum(simulated.scheduled, s.from, s.to),
                }))
              )}
            {compare(
              changed.any ? t('plans.sim.biggest') : t('plans.sim.skill'),
              skills.map(([id, row]) => ({ key: id, label: nameFor(id), ...row }))
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
