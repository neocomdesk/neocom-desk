import { useTranslation } from 'react-i18next';
import { GlyphMark, IskAmount } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { formatCount } from '@/lib/formatCount';
import { formatSellsPerDay } from './offerRowDisplay';
import type { WithLpState } from './useWithLp';

const noteClassName = 'text-[0.6875rem] whitespace-nowrap max-sm:before:content-["_·_"] sm:block';

export function WithLpCell({ value }: { value: WithLpState | undefined }) {
  const { t } = useTranslation();
  if (value === undefined) return '—';
  if (value === 'loading') return <span className="text-text-dim">{t('common.loading')}</span>;
  if (value === 'failed') return <span className="text-text-dim">{t('loyaltyStore.noPrice')}</span>;
  const sale = value.materialsShort
    ? null
    : value.daysToSell !== null
      ? t('loyaltyStore.daysToSell', { days: formatSellsPerDay(value.daysToSell) })
      : value.noSales
        ? t('loyaltyStore.noSales')
        : null;
  const warning = value.materialsShort
    ? t('loyaltyStore.materialsShort')
    : value.unsold > 0
      ? t('loyaltyStore.buyersTake', {
          n: formatCount(value.units - value.unsold),
          total: formatCount(value.units),
        })
      : null;
  return (
    <span className="sm:inline-block">
      <span className="font-semibold">
        {value.profit === null ? '—' : <IskAmount value={value.profit} decimals={0} />}
      </span>
      <span className="sm:hidden">{t('loyaltyStore.withLpAffix')}</span>
      <span className={`${noteClassName} text-text-dim`}>
        {formatCount(value.redemptions)}×{sale !== null && ` · ${sale}`}
        {warning !== null && (
          <GlyphMark icon={Icon.Warn} label={warning} className="ml-1 text-warning" />
        )}
      </span>
    </span>
  );
}
