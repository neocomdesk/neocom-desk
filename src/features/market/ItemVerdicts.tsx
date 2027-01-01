import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  itemVerdicts,
  PRICE_WAR_HOURS,
  type ItemVerdict,
  type VerdictOrder,
} from '@/engine/market/itemVerdicts';
import { VS_MEDIAN_WINDOW_DAYS } from '@/engine/market/priceVsMedian';
import { cx } from '@/lib/cx';
import { fixed1 } from '@/lib/fixedFormat';
import type { Translate } from '@/lib/translate';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { formatMeanCount, formatVsMedianPct } from './format';
import { loadPriceHistory } from './priceHistory';

const DAYS_WITH_A_DECIMAL_BELOW = 10;

function verdictText(t: Translate, verdict: ItemVerdict): string {
  switch (verdict.kind) {
    case 'price':
      return t(`market.verdicts.${verdict.position}`, {
        pct: Math.abs(verdict.pct),
        signed: formatVsMedianPct(verdict.pct),
        window: VS_MEDIAN_WINDOW_DAYS,
      });
    case 'priceWar':
      return t('market.verdicts.priceWar', {
        recent: verdict.recent,
        total: verdict.of,
        hours: PRICE_WAR_HOURS,
      });
    case 'daysOfStock':
      return t('market.verdicts.daysOfStock', {
        days:
          verdict.days < DAYS_WITH_A_DECIMAL_BELOW
            ? fixed1(verdict.days)
            : formatMeanCount(Math.round(verdict.days)),
      });
    case 'thin':
      return t('market.verdicts.thin', {
        days: verdict.tradedDays,
        window: VS_MEDIAN_WINDOW_DAYS,
      });
  }
}

interface ItemVerdictsProps {
  regionId: number;
  typeId: number;
  sellOrders: readonly VerdictOrder[] | null;
  atStation: boolean;
}

export function ItemVerdicts({ regionId, typeId, sellOrders, atStation }: ItemVerdictsProps) {
  const { t } = useTranslation();
  const now = useNow();
  const load = useCallback(() => loadPriceHistory(regionId, typeId), [regionId, typeId]);
  const history = useKeyedLoad(`${regionId}:${typeId}`, load);
  const verdicts =
    history.status === 'loading'
      ? []
      : itemVerdicts({
          history: history.data?.points ?? null,
          sellOrders,
          atStation,
          nowMs: now,
        });
  if (history.status !== 'loading' && verdicts.length === 0) return null;
  return (
    <ul className="m-0 flex min-h-4 list-none flex-wrap gap-x-5 gap-y-1 p-0 text-xs">
      {verdicts.map((verdict) => (
        <li
          key={verdict.kind}
          className={cx(
            'tabular-nums',
            verdict.kind === 'price' && verdict.position === 'above' && 'text-warning'
          )}
        >
          {verdictText(t, verdict)}
        </li>
      ))}
    </ul>
  );
}
