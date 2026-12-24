import { useCallback, useState } from 'react';
import { suggestedIskBudget } from '@/engine/fittings/improve';
import type { Fitting } from '@/engine/fittings/types';
import { useHubFor } from '@/features/market/hub';
import { usePricePercentFor } from '@/features/market/pagePricePercents';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { LOOKUP_DEBOUNCE_MS, useDebouncedValue } from '@/lib/useDebouncedValue';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import { loadFittingPrice, unpricedSellRows } from './fittingPrice';

export type BudgetSource = 'typed' | 'suggested' | 'none' | 'unpriced';

export interface ImproveBudget {
  iskBudget: number | null;
  search: { iskBudget: number | null; budgetSuggested: boolean };
  source: BudgetSource;
  pending: boolean;
  suggested: number | null;
  fitPrice: number | null;
  partlyPriced: boolean;
  change: (iskBudget: number | null) => void;
  reset: () => void;
}

interface Input {
  fitting: Fitting | null;
  fitId: number;
  typed: number | null;
  open: boolean;
  save: (iskBudget: number | null) => void;
}

type Choice = number | 'none' | 'suggested';

export function useImproveBudget({ fitting, fitId, typed, open, save }: Input): ImproveBudget {
  const { hubId, hydrated } = useHubFor('fittings');
  const percent = usePricePercentFor('fittings');
  const priceKey = open && fitting !== null ? `${fitId}|${hubId}|${percent}` : null;

  const loadPrice = useCallback(async () => {
    const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
    const { totals, rows } = await loadFittingPrice(fitting!, hub, [], percent);
    return { fitting, sell: totals.sell, partlyPriced: unpricedSellRows(rows).length > 0 };
  }, [fitting, hubId, percent]);
  const load = useKeyedLoad(priceKey, loadPrice, !hydrated);

  const bareHull = fitting !== null && fitting.modules.length === 0;
  const current = load.data?.fitting === fitting;
  const fitPrice = load.data && load.data.sell > 0 ? load.data.sell : null;

  const [anchor, setAnchor] = useState<{ key: string; suggested: number | null } | null>(null);
  if (!open && anchor !== null) setAnchor(null);
  const anchored = anchor !== null && anchor.key === priceKey;
  const outpriced = !bareHull && fitPrice !== null && fitPrice > (anchor?.suggested ?? 0);
  if (priceKey !== null && load.status === 'ready' && current && (!anchored || outpriced))
    setAnchor({ key: priceKey, suggested: bareHull ? null : suggestedIskBudget(fitPrice) });
  const suggested = anchored ? anchor.suggested : null;

  const [clearedFor, setClearedFor] = useState<number | null>(null);
  const choice: Choice = typed ?? (clearedFor === fitId ? 'none' : 'suggested');
  const [searched] = useDebouncedValue(choice, LOOKUP_DEBOUNCE_MS);
  const amountOf = (picked: Choice) =>
    picked === 'suggested' ? suggested : picked === 'none' ? null : picked;

  const settled =
    suggested !== null || bareHull || load.status === 'failed' || (anchored && current);
  const sourceOf = (): BudgetSource => {
    if (choice === 'none') return 'none';
    if (choice !== 'suggested') return 'typed';
    if (suggested !== null || !settled) return 'suggested';
    return bareHull ? 'none' : 'unpriced';
  };

  return {
    iskBudget: amountOf(choice),
    search: { iskBudget: amountOf(searched), budgetSuggested: searched === 'suggested' },
    source: sourceOf(),
    pending: open && searched === 'suggested' && !settled,
    suggested,
    fitPrice,
    partlyPriced: fitPrice !== null && (load.data?.partlyPriced ?? false),
    change: (iskBudget) => {
      setClearedFor(iskBudget === null ? fitId : null);
      save(iskBudget);
    },
    reset: () => {
      setClearedFor(null);
      save(null);
    },
  };
}
