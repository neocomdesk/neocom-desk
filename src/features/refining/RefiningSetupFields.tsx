import { useTranslation } from 'react-i18next';
import { Field, InfoTooltip } from '@/components/ui';
import { facilityBaseYieldFor } from '@/engine/industry/refiningSetup';
import { formatPercent } from './formatPercent';
import { InlinePercent } from './InlinePercent';
import { useReferenceSkillsMultiplier } from './useReferenceSkillsMultiplier';
import type { useRefiningSetup } from './useRefiningSetup';

const ON_COLUMN_EDGE = 'md:-ml-[5px]';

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
      <Field {...described(t('settings.refiningTaxLabel'), t('settings.refiningTaxHint'))}>
        <InlinePercent
          className={ON_COLUMN_EDGE}
          fraction={refining.setup.taxRate}
          name={t('settings.refiningTaxLabel')}
          min={0}
          max={100}
          onCommit={(fraction) => void refining.setTaxRate(fraction)}
        />
      </Field>
    </>
  );
}
