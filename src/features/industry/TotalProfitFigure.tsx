import { useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import { iskToneClass } from '@/features/character/format';
import { pricedRuns, type OpportunityRow } from './opportunities';

export function TotalProfitFigure({ row, card = false }: { row: OpportunityRow; card?: boolean }) {
  const { t } = useTranslation();
  const profit = row.result.profit;
  return (
    <span className="whitespace-nowrap">
      {profit === null ? (
        t('common.unknown')
      ) : (
        <span className={iskToneClass(profit)}>
          {card && profit > 0 ? '+' : ''}
          <IskAmount value={profit} decimals={0} />
        </span>
      )}{' '}
      <span
        className={
          card ? 'font-normal text-text-dim' : 'inline-block min-w-[4ch] text-left text-text-dim'
        }
      >
        {t('industry.opportunitiesRunsCovered', { runs: pricedRuns(row.candidate.blueprint) })}
      </span>
    </span>
  );
}
