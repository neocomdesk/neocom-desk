import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StatChip } from '@/components/ui';
import {
  itemFacts,
  PRICE_WAR_HOURS,
  type ItemFact,
  type FactOrder,
} from '@/engine/market/itemFacts';
import { PRICE_SPIKE_PCT, VS_MEDIAN_WINDOW_DAYS } from '@/engine/market/priceVsMedian';
import { fixed1 } from '@/lib/fixedFormat';
import type { Translate } from '@/lib/translate';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { formatMeanCount, formatVsMedianPct } from './format';
import { loadPriceHistory } from './priceHistory';

const DAYS_WITH_A_DECIMAL_BELOW = 10;

function priceHead(t: Translate) {
  return {
    label: t('market.itemFacts.vs90d'),
    tooltip: t('market.itemFacts.vs90dHint', {
      window: VS_MEDIAN_WINDOW_DAYS,
      pct: PRICE_SPIKE_PCT,
    }),
  };
}

function stockHead(t: Translate) {
  return { label: t('market.itemFacts.stock'), tooltip: t('market.itemFacts.stockHint') };
}

function factChip(t: Translate, fact: ItemFact) {
  switch (fact.kind) {
    case 'price':
      return {
        ...priceHead(t),
        value: formatVsMedianPct(fact.pct),
        tone: fact.position === 'above' ? ('warning' as const) : undefined,
      };
    case 'priceWar':
      return {
        label: t('market.itemFacts.priceWar'),
        value: t('market.itemFacts.priceWarValue', { recent: fact.recent, total: fact.of }),
        tooltip: t('market.itemFacts.priceWarHint', { hours: PRICE_WAR_HOURS }),
      };
    case 'daysOfStock': {
      const days =
        fact.days < DAYS_WITH_A_DECIMAL_BELOW
          ? fixed1(fact.days)
          : formatMeanCount(Math.round(fact.days));
      const count =
        fact.days < DAYS_WITH_A_DECIMAL_BELOW
          ? Number(fact.days.toFixed(1))
          : Math.round(fact.days);
      return {
        ...stockHead(t),
        value: t('market.itemFacts.stockValue', { count, days }),
      };
    }
    case 'thin':
      return {
        label: t('market.itemFacts.traded'),
        value: t('market.itemFacts.tradedValue', {
          days: fact.tradedDays,
          window: VS_MEDIAN_WINDOW_DAYS,
        }),
        tooltip: t('market.itemFacts.tradedHint'),
      };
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
    return (
      <>
        <StatChip {...priceHead(t)} value="…" />
        {atStation && <StatChip {...stockHead(t)} value="…" />}
      </>
    );
  }
  return itemFacts({
    history: history.data?.points ?? null,
    sellOrders,
    atStation,
    nowMs: now,
  }).map((fact) => <StatChip key={fact.kind} {...factChip(t, fact)} />);
}
