import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, InfoTooltip, SegmentedControl, Spinner } from '@/components/ui';
import { StationPicker } from '@/features/places/StationPicker';
import { facilityBaseYieldFor } from '@/engine/industry/refiningSetup';
import { formatPercent } from './formatPercent';
import { InlinePercent } from './InlinePercent';
import { loadReprocessingStations } from './stationTax';
import { useReferenceSkillsMultiplier } from './useReferenceSkillsMultiplier';
import type { useRefiningSetup } from './useRefiningSetup';

const ON_COLUMN_EDGE = 'md:-ml-[5px]';

const PROBLEM_KEY = {
  noStation: 'settings.refiningNoStation',
  noLocation: 'settings.refiningNoLocation',
  failed: 'settings.refiningStationFailed',
} as const;

export function HintedLabel({ label, hint }: { label: string; hint: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {label}
      <InfoTooltip label={label} content={hint} />
    </span>
  );
}

export function RefiningSetupFields({
  refining,
  hints = 'inline',
}: {
  refining: ReturnType<typeof useRefiningSetup>;
  hints?: 'inline' | 'tooltip';
}) {
  const { t } = useTranslation();
  const multiplier = useReferenceSkillsMultiplier();
  const described = (label: string, hint: string) =>
    hints === 'inline'
      ? { label, note: hint }
      : { label: <HintedLabel label={label} hint={hint} /> };
  return (
    <>
      {multiplier === null ? (
        <Field {...described(t('settings.refiningYieldLabel'), t('settings.refiningYieldHint'))}>
          <InlinePercent
            className={ON_COLUMN_EDGE}
            fraction={refining.setup.stationRate}
            name={t('settings.refiningYieldLabel')}
            min={1}
            max={100}
            onCommit={(fraction) => void refining.setYieldRate(fraction)}
          />
        </Field>
      ) : (
        <Field
          {...described(
            t('settings.reprocessingYieldLabel'),
            t('settings.reprocessingYieldHint', {
              base: formatPercent(refining.setup.stationRate),
              multiplier: multiplier.toFixed(3),
            })
          )}
        >
          <InlinePercent
            className={ON_COLUMN_EDGE}
            fraction={refining.setup.stationRate * multiplier}
            name={t('settings.reprocessingYieldLabel')}
            min={1}
            max={Math.floor(multiplier * 100)}
            onCommit={(total) => {
              const base = facilityBaseYieldFor(total, multiplier);
              if (base !== null) void refining.setYieldRate(base);
            }}
          />
        </Field>
      )}
      <Field
        {...described(
          t('settings.refiningTaxLabel'),
          t(
            refining.taxSource === 'station'
              ? 'settings.refiningTaxStationHint'
              : 'settings.refiningTaxHint'
          )
        )}
      >
        <ReprocessingTax refining={refining} />
      </Field>
    </>
  );
}

function ReprocessingTax({ refining }: { refining: ReturnType<typeof useRefiningSetup> }) {
  const { t } = useTranslation();
  const pickerId = useId();
  const { taxSource, stationTax, pinnedStationId, setup } = refining;
  const station = stationTax?.status === 'station' ? stationTax : null;
  const problem = stationTax && stationTax.status !== 'station' ? stationTax.status : null;
  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          label={t('settings.refiningTaxSourceLabel')}
          size="sm"
          uppercase={false}
          options={[
            { value: 'manual', label: t('settings.refiningTaxManual') },
            { value: 'station', label: t('settings.refiningTaxStation') },
          ]}
          value={taxSource}
          onChange={(source) => void refining.setTaxSource(source)}
        />
        {taxSource === 'manual' ? (
          <InlinePercent
            fraction={setup.taxRate}
            name={t('settings.refiningTaxLabel')}
            min={0}
            max={100}
            onCommit={(fraction) => void refining.setTaxRate(fraction)}
          />
        ) : stationTax === null ? (
          <Spinner size="sm" label={t('settings.refiningTaxLoading')} showLabel />
        ) : (
          <span className="tabular-nums">{formatPercent(setup.taxRate)}</span>
        )}
      </div>
      {taxSource === 'station' && (
        <div className="space-y-1">
          <div className="max-w-sm">
            <StationPicker
              id={pickerId}
              loadStations={loadReprocessingStations}
              label={t('settings.refiningStationLabel')}
              placeholder={t('settings.refiningStationPlaceholder')}
              optionsLabel={t('settings.refiningStationOptions')}
              picked={station}
              onPick={(station) => void refining.setPinnedStationId(station.id)}
            />
          </div>
          {problem && (
            <p className="text-text-dim">
              {t(PROBLEM_KEY[problem], { tax: formatPercent(refining.manualTaxRate) })}
            </p>
          )}
          {station?.current && pinnedStationId === 0 && (
            <p className="text-text-dim">{t('settings.refiningCurrentStation')}</p>
          )}
          {station && !station.atStanding && (
            <p className="text-text-dim">{t('settings.refiningNoStanding')}</p>
          )}
          {pinnedStationId !== 0 && (
            <Button variant="ghost" size="sm" onClick={() => void refining.setPinnedStationId(0)}>
              {t('settings.refiningUseCurrent')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
