import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, FilterChip, TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, interactiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';
import { MARKET_SEARCH_ROW_LIMIT, marketGroupPath, type MarketSearchResult } from './marketSearch';
import type { NoOrdersCue } from './regionMarketTypes';

const FOLDED_CHIPS = 3;

export interface MarketSearchResultsProps {
  result: MarketSearchResult;
  groupsById: ReadonlyMap<number, MarketGroupNode>;
  onSelect: (typeId: number) => void;
  selectedTypeId: number | null;
  noOrders?: NoOrdersCue | null;
}

export function MarketSearchResults({
  result,
  groupsById,
  onSelect,
  selectedTypeId,
  noOrders = null,
}: MarketSearchResultsProps) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<{ query: string; categoryId: number } | null>(null);
  const [allChips, setAllChips] = useState(false);

  const { matches, categories, fuzzy, query } = result;
  const pickedId = picked?.query === query ? picked.categoryId : null;
  const narrowed =
    pickedId === null ? matches : matches.filter(({ categoryId }) => categoryId === pickedId);
  const shown = narrowed.slice(0, MARKET_SEARCH_ROW_LIMIT);
  const foldable = categories.length > FOLDED_CHIPS + 1;
  const chips =
    foldable && !allChips
      ? categories.filter(({ id }, index) => index < FOLDED_CHIPS || id === pickedId)
      : categories;

  return (
    <>
      {categories.length > 1 && (
        <div
          role="group"
          aria-label={t('market.hauling.category')}
          className="flex shrink-0 flex-wrap gap-1.5 pb-2"
        >
          {chips.map(({ id, count }) => (
            <FilterChip
              key={id}
              label={groupsById.get(id)?.name ?? ''}
              count={count}
              selected={pickedId === id}
              onToggle={() => setPicked(pickedId === id ? null : { query, categoryId: id })}
            />
          ))}
          {foldable && (
            <Button size="sm" aria-expanded={allChips} onClick={() => setAllChips(!allChips)}>
              {allChips
                ? t('market.recent.showFewer')
                : t('market.showAll', { count: categories.length })}
            </Button>
          )}
        </div>
      )}
      {fuzzy && (
        <p className="shrink-0 pb-2 text-[0.6875rem] text-text-dim">{t('market.searchFuzzy')}</p>
      )}
      {shown.length < narrowed.length && (
        <p className="shrink-0 pb-2 text-[0.6875rem] text-text-dim">
          {t('market.searchCapped', { limit: shown.length, total: narrowed.length })}
        </p>
      )}
      <ul
        key={`${query}:${pickedId}`}
        className="max-h-[32rem] divide-y divide-line overflow-y-auto border-t border-line lg:max-h-none lg:min-h-0 lg:flex-1"
      >
        {shown.map(({ entry }) => (
          <li key={entry.typeId}>
            <ResultRow
              entry={entry}
              path={marketGroupPath(entry.marketGroupId, groupsById).join(' › ')}
              selected={selectedTypeId === entry.typeId}
              noOrdersIn={
                noOrders === null || noOrders.hasOrders(entry.typeId) ? null : noOrders.regionName
              }
              onSelect={onSelect}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

function ResultRow({
  entry,
  path,
  selected,
  noOrdersIn,
  onSelect,
}: {
  entry: MarketTypeEntry;
  path: string;
  selected: boolean;
  noOrdersIn: string | null;
  onSelect: (typeId: number) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <button
      type="button"
      onClick={() => onSelect(entry.typeId)}
      data-finder-item-id={entry.typeId}
      aria-current={selected ? 'true' : undefined}
      aria-labelledby={`${id}-name`}
      aria-describedby={`${id}-about`}
      className={cx(
        'flex min-h-11 w-full items-center gap-2 px-1 py-1 text-left hover:bg-panel-2 md:min-h-0 md:py-0.5',
        interactiveClassName,
        focusRingInsetClassName
      )}
    >
      <TypeIcon typeId={entry.typeId} size={32} className="h-6 w-6 shrink-0" />
      <span className="min-w-0 flex-1">
        <span
          id={`${id}-name`}
          className={cx(
            'block break-words text-sm md:text-xs',
            selected ? 'text-accent' : 'text-text'
          )}
        >
          {entry.name}
        </span>
        <span id={`${id}-about`} className="flex gap-2 text-[0.6875rem] text-text-dim">
          <span className="min-w-0 flex-1 truncate">{path}</span>{' '}
          {noOrdersIn !== null && (
            <span className="max-w-[50%] shrink-0 truncate">
              {t('market.noOrdersInRegion', { regionName: noOrdersIn })}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
