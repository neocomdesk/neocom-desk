import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { iskToneClass } from '@/features/character/format';
import { pricedRuns, type OpportunityRow } from './opportunities';

export function TotalProfitFigure({ row, children }: { row: OpportunityRow; children: ReactNode }) {
  const { t } = useTranslation();
  const profit = row.result.profit;
  return (
    <span className="whitespace-nowrap">
      <span className={profit === null ? undefined : iskToneClass(profit)}>{children}</span>{' '}
      <span className="font-normal text-text-dim">
        {t('industry.opportunitiesRunsCovered', { runs: pricedRuns(row.candidate.blueprint) })}
      </span>
    </span>
  );
}
