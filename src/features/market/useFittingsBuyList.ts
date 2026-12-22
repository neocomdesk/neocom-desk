import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { buyEstimate } from '@/engine/market/appraisalFittings';
import type { OwnedRow } from '@/engine/market/appraisalOwned';
import { useFitShoppingList } from './useFitShoppingList';

export type BuyListState =
  'ready' | 'loading' | 'stale' | 'noAssets' | 'ownedLoading' | 'ownedFailed';

interface FittingsBuyListInput {
  active: boolean;
  characterId: number | null;
  submitted: string;
  loading: boolean;
  appraised: boolean;
  rows: readonly OwnedRow[];
  minusOwned: boolean;
  assetsMissing: boolean;
  ownedRead: boolean;
  ownedFailed: boolean;
}

export function useFittingsBuyList({
  active,
  characterId,
  submitted,
  loading,
  appraised,
  rows,
  minusOwned,
  assetsMissing,
  ownedRead,
  ownedFailed,
}: FittingsBuyListInput) {
  const { t } = useTranslation();
  const list = useFitShoppingList(active ? characterId : null);
  const stale = active && appraised && !list.resolving && (list.blocked || submitted !== list.text);
  const state: BuyListState =
    loading || list.resolving
      ? 'loading'
      : stale
        ? 'stale'
        : assetsMissing
          ? 'noAssets'
          : minusOwned && ownedFailed
            ? 'ownedFailed'
            : minusOwned && !ownedRead
              ? 'ownedLoading'
              : 'ready';
  const estimate = useMemo(() => buyEstimate(rows), [rows]);
  const heldReason: Record<Exclude<BuyListState, 'ready'>, string> = {
    loading: t('common.loading'),
    stale: t('market.appraisal.fittings.copyHeld'),
    noAssets: t('market.appraisal.minusOwnedGrantTitle'),
    ownedLoading: t('market.appraisal.fittings.readingAssets'),
    ownedFailed: t('market.appraisal.fittings.assetsFailed'),
  };
  return {
    list,
    state,
    stale,
    estimate,
    multibuyHeld: active && state !== 'ready' ? heldReason[state] : undefined,
  };
}
