import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, IconButton, NativeSelect, TextInput } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import { BASE_ATTRIBUTE_MAX, BASE_ATTRIBUTE_MIN } from '@/engine/attributeBaseline';
import {
  ATTRIBUTE_NAMES,
  sameAttributes,
  uniformAttributes,
} from '@/engine/optimizer/bestAttributes';
import type { Attributes } from '@/engine/types';
import { cx } from '@/lib/cx';
import { pointsLeft, type SimDraft } from './simulation';

const IMPLANT_BONUSES = [0, 1, 2, 3, 4, 5];
const ACCELERATOR_BONUSES = [0, 2, 3, 4, 5, 6, 8, 9, 10, 12];

const withOption = (options: readonly number[], value: number) =>
  options.includes(value) ? options : [...options, value].sort((a, b) => a - b);

export function SimulatorStats({
  draft,
  initial,
  cloneImplants,
  markerScope,
  onChange,
  onBestRemap,
}: {
  draft: SimDraft;
  initial: SimDraft;
  cloneImplants: Attributes;
  markerScope: boolean;
  onChange: (patch: Partial<SimDraft>) => void;
  onBestRemap?: () => void;
}) {
  const { t } = useTranslation();
  const [typedDays, setTypedDays] = useState<string | null>(null);
  const left = pointsLeft(draft.attributes);
  const uniform = ATTRIBUTE_NAMES.every((n) => draft.implants[n] === draft.implants.intelligence)
    ? String(draft.implants.intelligence)
    : 'mixed';
  const bonusOption = (n: number) => (n === 0 ? t('plans.sim.none') : `+${n}`);
  const head = cx(eyebrowClassName, 'pb-1');

  return (
    <div className="space-y-3">
      <table className="w-full">
        <thead>
          <tr>
            <th className={cx(head, 'text-left')}>{t('plans.sim.stats')}</th>
            <th className={cx(head, 'text-center')}>{t('plans.sim.remap')}</th>
            <th className={cx(head, 'text-center')}>{t('plans.sim.implant')}</th>
            <th className={cx(head, 'text-right')}>{t('plans.sim.total')}</th>
          </tr>
        </thead>
        <tbody>
          {ATTRIBUTE_NAMES.map((name) => {
            const label = t(`skills.attr.${name}`);
            const value = draft.attributes[name];
            const was = initial.attributes[name] + initial.implants[name] + initial.bonus;
            const total = value + draft.implants[name] + draft.bonus;
            const step = (by: number) =>
              onChange({ attributes: { ...draft.attributes, [name]: value + by } });
            return (
              <tr key={name}>
                <th scope="row" className="py-1 text-left font-normal">
                  {label}
                </th>
                <td className="py-1">
                  <span className="flex items-center justify-center gap-1">
                    <IconButton
                      size="sm"
                      icon={<Icon.Decrease />}
                      label={t('plans.sim.less', { name: label })}
                      disabled={value <= BASE_ATTRIBUTE_MIN}
                      onClick={() => step(-1)}
                    />
                    <output className="w-6 text-center text-sm font-semibold tabular-nums">
                      {value}
                    </output>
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
                        onChange({
                          implants: { ...draft.implants, [name]: Number(e.target.value) },
                        })
                      }
                    >
                      {withOption(IMPLANT_BONUSES, draft.implants[name]).map((n) => (
                        <option key={n} value={n}>
                          {`+${n}`}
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
      {draft.bonus > 0 && (
        <p className="text-right text-text-dim">
          {t('plans.sim.totalsInclude', { bonus: draft.bonus, count: draft.days })}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className={cx('tabular-nums', left !== 0 ? 'text-warning' : 'text-text-dim')}>
          {t('plans.sim.pointsLeft', { count: left })}
        </span>
        <Button size="sm" disabled={!onBestRemap} onClick={onBestRemap}>
          <Icon.OptimizeRemaps size={Icon.ICON_SIZE.sm} aria-hidden /> {t('plans.sim.bestRemap')}
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-line pt-3">
        <Fields variant="stacked">
          <Field label={t('plans.sim.allImplants')}>
            <NativeSelect
              size="sm"
              value={uniform}
              onChange={(e) => {
                const { value } = e.target;
                if (value === 'current') onChange({ implants: cloneImplants });
                else if (value !== 'mixed') {
                  onChange({ implants: uniformAttributes(Number(value)) });
                }
              }}
            >
              {uniform === 'mixed' && <option value="mixed">{t('plans.sim.mixed')}</option>}
              {!sameAttributes(draft.implants, cloneImplants) && (
                <option value="current">{t('plans.sim.currentClone')}</option>
              )}
              {IMPLANT_BONUSES.map((n) => (
                <option key={n} value={n}>
                  {bonusOption(n)}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </Fields>
        <Fields variant="stacked">
          <Field label={t('plans.sim.accelerator')}>
            <NativeSelect
              size="sm"
              value={draft.bonus}
              onChange={(e) => onChange({ bonus: Number(e.target.value) })}
            >
              {withOption(ACCELERATOR_BONUSES, draft.bonus).map((n) => (
                <option key={n} value={n}>
                  {n === 0 && markerScope ? t('plans.sim.noChange') : bonusOption(n)}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </Fields>
        <Fields variant="stacked">
          <Field label={t('plans.sim.lasts')}>
            <TextInput
              size="sm"
              inputMode="numeric"
              disabled={draft.bonus === 0}
              value={typedDays ?? draft.days}
              onChange={(e) => {
                const raw = e.target.value;
                if (!/^\d{0,4}$/.test(raw)) return;
                setTypedDays(raw);
                if (Number(raw) > 0) onChange({ days: Number(raw) });
              }}
              onBlur={() => setTypedDays(null)}
            />
          </Field>
        </Fields>
      </div>
    </div>
  );
}
