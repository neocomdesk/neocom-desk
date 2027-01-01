import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@/components/ui';
import {
  itemFacts,
  PRICE_WAR_HOURS,
  type ItemFact,
  type FactOrder,
} from '@/engine/market/itemFacts';
import { VS_MEDIAN_WINDOW_DAYS } from '@/engine/market/priceVsMedian';
import { cx } from '@/lib/cx';
import { fixed1 } from '@/lib/fixedFormat';
import type { Translate } from '@/lib/translate';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { formatMeanCount, formatVsMedianPct } from './format';
import { loadPriceHistory } from './priceHistory';

const DAYS_WITH_A_DECIMAL_BELOW = 10;

function factText(t: Translate, fact: ItemFact): string {
  switch (fact.kind) {
    case 'price':
      return t(`market.itemFacts.${fact.position}`, {
        pct: Math.abs(fact.pct),
        signed: formatVsMedianPct(fact.pct),
        window: VS_MEDIAN_WINDOW_DAYS,
      });
    case 'priceWar':
      return t('market.itemFacts.priceWar', {
        recent: fact.recent,
        total: fact.of,
        hours: PRICE_WAR_HOURS,
      });
    case 'daysOfStock':
      return t('market.itemFacts.daysOfStock', {
        days:
          fact.days < DAYS_WITH_A_DECIMAL_BELOW
            ? fixed1(fact.days)
            : formatMeanCount(Math.round(fact.days)),
      });
    case 'thin':
      return t('market.itemFacts.thin', {
        days: fact.tradedDays,
        window: VS_MEDIAN_WINDOW_DAYS,
      });
  }
}

interface ItemFactsProps {
  regionId: number;
  typeId: number;
  sellOrders: readonly FactOrder[] | null;
  atStation: boolean;
}

export function ItemFacts({ regionId, typeId, sellOrders, atStation }: ItemFactsProps) {
  const { t } = useTranslation();
  const now = useNow();
  const load = useCallback(() => loadPriceHistory(regionId, typeId), [regionId, typeId]);
  const history = useKeyedLoad(`${regionId}:${typeId}`, load);
  if (history.status === 'loading') {
    return <Spinner size="sm" showLabel label={t('common.loading')} />;
  }
  const facts = itemFacts({
    history: history.data?.points ?? null,
    sellOrders,
    atStation,
    nowMs: now,
  });
  if (facts.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-xs">
      {facts.map((fact) => (
        <li
          key={fact.kind}
          className={cx(
            'tabular-nums',
            fact.kind === 'price' && fact.position === 'above' && 'text-warning'
          )}
        >
          {factText(t, fact)}
        </li>
      ))}
    </ul>
  );
}
