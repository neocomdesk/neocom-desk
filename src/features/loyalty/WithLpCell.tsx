import { useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import { formatCount } from '@/lib/formatCount';
import { formatSellsPerDay } from './offerRowDisplay';
import type { WithLp } from './withLp';

export function WithLpCell({ value }: { value: WithLp | undefined }) {
  const { t } = useTranslation();
  if (value === undefined || value.profit === null) return '—';
  return (
    <span className="inline-flex flex-col items-end">
      <span className="font-semibold">
        <IskAmount value={value.profit} decimals={0} />
      </span>
      <span className="text-[0.6875rem] whitespace-nowrap text-text-dim">
        {formatCount(value.redemptions)}×
        {value.daysToSell !== null &&
          ` · ${t('loyaltyStore.daysToSell', { days: formatSellsPerDay(value.daysToSell) })}`}
      </span>
      {value.unsold > 0 && (
        <span className="text-[0.6875rem] whitespace-nowrap text-warning">
          {t('loyaltyStore.buyersTake', { n: formatCount(value.units - value.unsold) })}
        </span>
      )}
    </span>
  );
}
