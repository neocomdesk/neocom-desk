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
  searchBudget: number | null;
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
  typed: number | null;
  open: boolean;
  save: (iskBudget: number | null) => void;
}

type Choice = number | 'none' | 'suggested';

export function useImproveBudget({ fitting, typed, open, save }: Input): ImproveBudget {
  const { hubId, hydrated } = useHubFor('fittings');
  const percent = usePricePercentFor('fittings');
  const fitKey = fitting && `${fitting.shipTypeId}:${fitting.name}`;
  const priceKey = open && fitKey !== null ? `${fitKey}|${hubId}|${percent}` : null;

  const loadPrice = useCallback(async () => {
    const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
    const { totals, rows } = await loadFittingPrice(fitting!, hub, [], percent);
    return { sell: totals.sell, partlyPriced: unpricedSellRows(rows).length > 0 };
  }, [fitting, hubId, percent]);
  const load = useKeyedLoad(priceKey, loadPrice, !hydrated);

  const bareHull = fitting !== null && fitting.modules.length === 0;
  const fitPrice = load.data && !bareHull && load.data.sell > 0 ? load.data.sell : null;

  const [anchor, setAnchor] = useState<{ key: string; suggested: number | null } | null>(null);
  if (!open && anchor !== null) setAnchor(null);
  const outpriced = fitPrice !== null && fitPrice > (anchor?.suggested ?? 0);
  if (priceKey !== null && load.status === 'ready' && (anchor?.key !== priceKey || outpriced))
    setAnchor({ key: priceKey, suggested: suggestedIskBudget(fitPrice) });
  const suggested = anchor !== null && anchor.key === priceKey ? anchor.suggested : null;

  const [clearedFor, setClearedFor] = useState<string | null>(null);
  const cleared = clearedFor !== null && clearedFor === fitKey;
  const choice: Choice = typed ?? (cleared ? 'none' : 'suggested');
  const [searched] = useDebouncedValue(choice, LOOKUP_DEBOUNCE_MS);
  const amountOf = (picked: Choice) =>
    picked === 'suggested' ? suggested : picked === 'none' ? null : picked;

  const settled = load.status === 'failed' || (anchor !== null && anchor.key === priceKey);
  const sourceOf = (): BudgetSource => {
    if (choice === 'none') return 'none';
    if (choice !== 'suggested') return 'typed';
    if (suggested !== null || !settled) return 'suggested';
    return bareHull ? 'none' : 'unpriced';
  };

  return {
    iskBudget: amountOf(choice),
    searchBudget: amountOf(searched),
    source: sourceOf(),
    pending: open && searched === 'suggested' && !settled,
    suggested,
    fitPrice,
    partlyPriced: fitPrice !== null && (load.data?.partlyPriced ?? false),
    change: (iskBudget) => {
      setClearedFor(iskBudget === null ? fitKey : null);
      save(iskBudget);
    },
    reset: () => {
      setClearedFor(null);
      save(null);
    },
  };
}
