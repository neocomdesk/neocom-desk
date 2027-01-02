import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { HintText } from '@/components/ui/HintText';
import { IskAmount } from '@/components/ui/IskAmount';
import type { FeeSkillSaving } from '@/engine/market/feeSkillSavings';
import { romanLevel } from '@/engine/projection';
import { cx } from '@/lib/cx';
import { formatDateOnly, formatUtcDay } from '@/lib/timestamp';
import { useTimeZone } from '@/lib/timeFormat';
import { iskToneClass } from '@/features/character/format';
import type { WalletTransaction } from '@/esi/endpoints';
import { signedIsk } from '@/lib/signedIsk';
import { summarizeTransactions } from './transactionDays';
import type { TradingSummary } from './tradingSummary';

const SAVING_COPY = {
  accounting: { line: 'wallet.accountingSaving', tooltip: 'wallet.accountingSavingTooltip' },
  brokerRelations: {
    line: 'wallet.brokerRelationsSaving',
    tooltip: 'wallet.brokerRelationsSavingTooltip',
  },
} as const;

interface TransactionsSummaryStripProps {
  transactions: readonly WalletTransaction[];
  trading?: TradingSummary;
  savings?: readonly FeeSkillSaving[];
  range?: { startDate: string | null; endDate: string | null };
  className?: string;
}

export function TransactionsSummaryStrip({
  transactions,
  trading,
  savings = [],
  range,
  className,
}: TransactionsSummaryStripProps) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const summary = useMemo(() => summarizeTransactions(transactions), [transactions]);
  const rangeBound = (filterDay: string | null | undefined, fallback: string | null) => {
    const iso = filterDay ?? fallback?.slice(0, 10);
    return iso ? formatUtcDay(iso) : null;
  };
  const rangeSet = range != null && (range.startDate !== null || range.endDate !== null);
  const rangeFrom = rangeSet ? rangeBound(range.startDate, summary.oldest) : null;
  const rangeTo = rangeSet ? rangeBound(range.endDate, summary.newest) : null;
  const showSalesTax = trading != null && trading.salesTax > 0;
  const figureCount =
    3 + (trading ? 1 : 0) + (trading && trading.matched > 0 ? 1 : 0) + (showSalesTax ? 1 : 0);
  return (
    <section
      aria-label={t('wallet.transactionsSummaryLabel')}
      className={cx(
        'flex flex-col gap-2 rounded-xs border border-line bg-panel/85 p-3 backdrop-blur-sm',
        className
      )}
    >
      {rangeFrom && rangeTo && (
        <p className="text-xs text-text-dim">
          {t('wallet.transactionsRange', { from: rangeFrom, to: rangeTo })}
        </p>
      )}
      <dl
        className={cx(
          'grid grid-cols-2 items-start gap-x-4 gap-y-3 tabular-nums',
          figureCount === 4 ? 'sm:grid-cols-4' : 'min-[26rem]:grid-cols-3',
          figureCount === 6 ? 'xl:grid-cols-6' : figureCount !== 4 && 'lg:grid-cols-5'
        )}
      >
        <SummaryFigure
          label={t('wallet.sold')}
          value={signedIsk(summary.sold, 0)}
          className={summary.sold > 0 ? 'text-isk-pos' : 'text-text'}
        />
        <SummaryFigure
          label={t('wallet.bought')}
          value={signedIsk(-summary.bought, 0)}
          className={summary.bought > 0 ? 'text-isk-neg' : 'text-text'}
        />
        <SummaryFigure
          label={t('wallet.net')}
          value={signedIsk(summary.net, 0)}
          className={iskToneClass(summary.net)}
        />
        {trading && trading.matched > 0 && (
          <SummaryFigure
            label={t('wallet.tradingMargin')}
            value={signedIsk(trading.margin, 0)}
            tooltip={t('wallet.tradingMatched', { matched: trading.matched, count: trading.sales })}
            className={iskToneClass(trading.margin)}
          />
        )}
        {showSalesTax && (
          <SummaryFigure
            label={t('wallet.salesTax')}
            tooltip={t('wallet.salesTaxTooltip')}
            value={signedIsk(-(trading?.salesTax ?? 0), 0)}
            className="text-isk-neg"
          />
        )}
        {trading && (
          <SummaryFigure
            label={t('wallet.brokerFees')}
            tooltip={t('wallet.brokerFeesTooltip')}
            value={signedIsk(-trading.brokerFees, 0)}
            className={trading.brokerFees > 0 ? 'text-isk-neg' : 'text-text'}
          />
        )}
      </dl>
      {savings.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-dim">
          <span className="w-full sm:w-auto">{t('wallet.feeSavingPeriod')}</span>
          {savings.map(({ skill, level, isk }) => (
            <span key={skill}>
              {t(SAVING_COPY[skill].line, { level: romanLevel(level) })}{' '}
              <IskAmount value={isk} note={t(SAVING_COPY[skill].tooltip)} className="text-text" />
            </span>
          ))}
        </p>
      )}
      {trading?.archiveSince != null && (
        <p className="text-xs text-text-dim">
          {t('wallet.archiveSince', {
            date: formatDateOnly(new Date(trading.archiveSince), timeZone),
          })}
        </p>
      )}
    </section>
  );
}

function SummaryFigure({
  label,
  value,
  tooltip,
  className,
}: {
  label: string;
  value: string;
  tooltip?: string;
  className: string;
}) {
  return (
    <div className={cx('flex flex-col gap-0.5 whitespace-nowrap', className)}>
      <dt className={eyebrowClassName}>
        {tooltip ? <HintText content={tooltip}>{label}</HintText> : label}
      </dt>
      <dd className="text-sm font-semibold">{value}</dd>
    </div>
  );
}
