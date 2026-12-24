import { lazy, Suspense, useContext, useMemo } from 'react';
import { guarded } from '@/app/routeChunks';
import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@/components/ui';
import {
  appliedDps,
  appliedDpsVsRange,
  appliedDpsVsSpeed,
  bestRange,
  graphMaxRange,
  graphMaxSpeed,
  rawDps,
  type AppliedDpsInputs,
  type AppliedDpsPoint,
} from '@/engine/fittings/appliedDps';
import type { AppliedDpsRow } from './AppliedDpsChart';
import { MissileExplainer } from './MissileExplainer';
import { kmValue } from './rangeText';
import { Facts, FormattedChange, HeatFigure, StatField, StatFields, StatNote } from './StatFacts';
import { StatPreviewAfterContext } from './statPreviewContext';
import { STAT_FIELD_WIDTH } from './statKit';
import { TargetProfilePicker } from './TargetProfilePicker';
import type { TargetProfiles } from './targetProfiles';
import type { OverlayFitting } from './useOverlayFitting';
import { fixed1 } from '@/lib/fixedFormat';

const AppliedDpsChart = lazy(() => guarded(() => import('./AppliedDpsChart')));

const NO_OVERLAY = 'none';

function rows(primary: AppliedDpsPoint[], overlay: AppliedDpsPoint[] | null): AppliedDpsRow[] {
  return primary.map((point, i) => ({
    x: point.x,
    primary: point.dps,
    ...(overlay ? { overlay: overlay[i]?.dps ?? 0 } : {}),
  }));
}

function OverlayPicker({ overlay }: { overlay: OverlayFitting }) {
  const { t } = useTranslation();
  const label = t('fittings.appliedDps.overlayLabel');
  return (
    <StatField label={label}>
      <Select
        value={overlay.selectedId ?? NO_OVERLAY}
        onValueChange={(value) => overlay.select(value === NO_OVERLAY ? null : value)}
      >
        <SelectTrigger aria-label={label} size="sm" className={STAT_FIELD_WIDTH}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_OVERLAY}>{t('fittings.appliedDps.overlayNone')}</SelectItem>
          <SelectSeparator />
          {(
            [
              ['saved', t('fittings.myFittings.title')],
              ['inGame', t('fittings.start.tabInGame')],
            ] as const
          ).map(
            ([source, heading]) =>
              overlay.options[source].length > 0 && (
                <SelectGroup key={source}>
                  <SelectLabel>{heading}</SelectLabel>
                  {overlay.options[source].map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )
          )}
        </SelectContent>
      </Select>
    </StatField>
  );
}

interface AppliedFigures {
  applied: AppliedDpsInputs;
  unheated: AppliedFigures | null;
}

export function AppliedDpsPanel({
  applied: current,
  unheatedApplied = null,
  chargelessWeaponCount,
  hasSpoolWeapons = false,
  targetProfiles,
  overlay,
}: {
  applied: AppliedDpsInputs;
  unheatedApplied?: AppliedDpsInputs | null;
  chargelessWeaponCount: number;
  hasSpoolWeapons?: boolean;
  targetProfiles: TargetProfiles;
  overlay?: OverlayFitting;
}) {
  const { t } = useTranslation();
  const after = useContext(StatPreviewAfterContext);
  const applied = after?.applied ?? current;
  const target = targetProfiles.selected;
  const overlayResult = overlay?.result ?? null;

  const graphs = useMemo(() => {
    const maxRange = graphMaxRange(overlayResult ? [applied, overlayResult.applied] : [applied]);
    const primaryRange = appliedDpsVsRange(applied, target, maxRange);
    const atRange = bestRange(primaryRange);
    const maxSpeed = graphMaxSpeed(target);
    const overlayRange = overlayResult
      ? appliedDpsVsRange(overlayResult.applied, target, maxRange)
      : null;
    const overlaySpeed = overlayResult
      ? appliedDpsVsSpeed(overlayResult.applied, target, atRange, maxSpeed)
      : null;
    const explainedRange =
      appliedDps(applied, target, atRange) > 0
        ? atRange
        : bestRange(appliedDpsVsRange(applied, { ...target, resists: undefined }, maxRange));
    return {
      atRange,
      explainedRange,
      range: rows(primaryRange, overlayRange),
      speed: rows(appliedDpsVsSpeed(applied, target, atRange, maxSpeed), overlaySpeed),
    };
  }, [applied, target, overlayResult]);

  const hasWeapons = applied.weapons.length > 0;
  const figures: AppliedFigures = {
    applied: current,
    unheated: unheatedApplied ? { applied: unheatedApplied, unheated: null } : null,
  };
  const maxRange = graphMaxRange(overlayResult ? [applied, overlayResult.applied] : [applied]);
  const summaries = useMemo(() => {
    const read = (inputs: AppliedDpsInputs) => {
      const atRange = bestRange(appliedDpsVsRange(inputs, target, maxRange));
      return {
        raw: fixed1(rawDps(inputs)),
        applied: t('fittings.appliedDps.appliedValue', {
          value: fixed1(appliedDps(inputs, target, atRange)),
          km: kmValue(atRange),
        }),
      };
    };
    const byInputs = new Map<AppliedDpsInputs, { raw: string; applied: string }>([
      [current, read(current)],
      [applied, read(applied)],
    ]);
    if (unheatedApplied) byInputs.set(unheatedApplied, read(unheatedApplied));
    return byInputs;
  }, [current, applied, unheatedApplied, target, maxRange, t]);
  const summary =
    (part: 'raw' | 'applied') =>
    ({ applied: inputs }: AppliedFigures) =>
      summaries.get(inputs)?.[part] ?? '';

  return (
    <div className="space-y-3">
      <StatFields>
        <TargetProfilePicker targetProfiles={targetProfiles} field />
        {overlay && overlay.options.saved.length + overlay.options.inGame.length > 0 && (
          <OverlayPicker overlay={overlay} />
        )}
      </StatFields>
      {hasWeapons ? (
        <>
          <Facts
            items={[
              {
                label: t('fittings.appliedDps.raw'),
                value: (
                  <FormattedChange
                    before={summary('raw')(figures)}
                    after={summaries.get(applied)?.raw ?? ''}
                    keys={['totalDps']}
                  >
                    <HeatFigure stats={figures} format={summary('raw')} />
                  </FormattedChange>
                ),
              },
              {
                label: t('fittings.appliedDps.applied'),
                value: (
                  <FormattedChange
                    before={summary('applied')(figures)}
                    after={summaries.get(applied)?.applied ?? ''}
                  >
                    <HeatFigure stats={figures} format={summary('applied')} />
                  </FormattedChange>
                ),
              },
            ]}
          />
          <MissileExplainer applied={applied} target={target} distance={graphs.explainedRange} />
          <Suspense
            fallback={<Spinner size="sm" showLabel label={t('fittings.appliedDps.loading')} />}
          >
            <AppliedDpsChart
              range={graphs.range}
              speed={graphs.speed}
              speedAtRange={graphs.atRange}
              overlayName={overlayResult?.name}
            />
          </Suspense>
          <StatNote>{t('fittings.appliedDps.assumptions')}</StatNote>
          {hasSpoolWeapons && <StatNote>{t('fittings.appliedDps.spooled')}</StatNote>}
        </>
      ) : chargelessWeaponCount > 0 ? (
        <StatNote>{t('fittings.stats.offenseNoCharge', { count: chargelessWeaponCount })}</StatNote>
      ) : (
        <StatNote>{t('fittings.appliedDps.noWeapons')}</StatNote>
      )}
    </div>
  );
}
