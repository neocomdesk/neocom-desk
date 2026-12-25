import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { LossTotals } from '@/engine/losses/battle';
import { resolveNames } from '@/features/character/names';
import { idSetKey } from '@/lib/idSetKey';
import { formatNumber } from '@/lib/numberLocale';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';

const TOP = 5;

export function useTopRows<T>(
  rows: readonly T[],
  top = TOP
): { shown: readonly T[]; toggle: ReactNode } {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  return {
    shown: all ? rows : rows.slice(0, top),
    toggle: rows.length > top && (
      <Button
        size="sm"
        className="mt-1 stream:hidden"
        aria-expanded={all}
        onClick={() => setAll(!all)}
      >
        {all
          ? t('travel.battle.showFewer')
          : t('travel.battle.showAll', { shown: formatNumber(rows.length) })}
      </Button>
    ),
  };
}

export function useLossCount(): (totals: LossTotals) => string {
  const { t } = useTranslation();
  return ({ ships, pods }) => {
    const parts = [
      ships > 0 && t('travel.battle.ships', { count: ships, shown: formatNumber(ships) }),
      pods > 0 && t('travel.battle.pods', { count: pods, shown: formatNumber(pods) }),
    ].filter(Boolean);
    return parts.length === 0 ? t('travel.battle.noLosses') : parts.join(', ');
  };
}

export function usePilotNames(pilots: readonly { characterId: number }[]) {
  const idKey = idSetKey(pilots.map(({ characterId }) => characterId));
  const loadNames = useCallback(() => resolveNames(idKey.split(',').map(Number)), [idKey]);
  return useKeptLoad(useKeyedLoad(idKey, loadNames));
}
