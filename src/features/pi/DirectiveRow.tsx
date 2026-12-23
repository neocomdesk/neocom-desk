import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { useTranslation } from 'react-i18next';
import { ProgressBar } from '@/components/ui';

export function LoadMeter({
  label,
  used,
  budget,
}: {
  label: string;
  used: number;
  budget: number;
}) {
  const { t } = useTranslation();
  const percent = budget > 0 ? Math.min(100, Math.round((used / budget) * 100)) : 0;
  const tight = percent >= 90;
  return (
    <div className="flex items-center gap-1.5">
      <span className={eyebrowClassName}>{label}</span>
      <ProgressBar
        label={t('piShared.budgetBarLabel', { axis: label })}
        value={percent}
        tone={tight ? 'warning' : 'accent'}
        className="flex-1"
      />
      <span className="min-w-[1.75rem] text-right text-[0.6875rem] text-text-dim tabular-nums">
        {percent}%
      </span>
    </div>
  );
}

export function TierChip({ tier }: { tier: number }) {
  const { t } = useTranslation();
  return (
    <span
      className={cx(
        eyebrowClassName,
        'inline-flex h-[1.125rem] shrink-0 items-center rounded-xs border border-line bg-panel-2 px-1.5'
      )}
    >
      {t('piPlan.tierChip', { tier })}
    </span>
  );
}
