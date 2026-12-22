import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, TypeIcon } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import {
  focusRingClassName,
  interactiveClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import type { MarketTypeEntry } from '@/sde/marketTypes';
import { useRecentMarketItems } from './recentItems';

const COLLAPSED_COUNT = 3;

export interface RecentItemsListProps {
  types: readonly MarketTypeEntry[] | null;
  collapsible?: boolean;
  onSelect: (typeId: number) => void;
  onCleared: () => void;
  className?: string;
}

export function RecentItemsList({
  types,
  collapsible = false,
  onSelect,
  onCleared,
  className,
}: RecentItemsListProps) {
  const { t } = useTranslation();
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const ids = useRecentMarketItems((state) => state.value);
  const setIds = useRecentMarketItems((state) => state.setValue);

  const items = ids.flatMap((id) => types?.find((type) => type.typeId === id) ?? []);
  if (items.length === 0) return null;
  const canExpand = collapsible && items.length > COLLAPSED_COUNT;
  const shown = canExpand && !expanded ? items.slice(0, COLLAPSED_COUNT) : items;

  return (
    <section aria-labelledby={`${listId}-title`} className={className}>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2 id={`${listId}-title`} className={eyebrowClassName}>
          {t('market.recent.title')}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void setIds([]);
            onCleared();
          }}
        >
          {t('market.recent.clear')}
        </Button>
      </div>
      <ul id={listId}>
        {shown.map((item) => (
          <li key={item.typeId}>
            <button
              type="button"
              data-recent-item-id={item.typeId}
              onClick={() => onSelect(item.typeId)}
              className={cx(
                'flex w-full items-center gap-1.5 py-1 text-left text-xs hover:text-accent',
                tappableRowClassName,
                interactiveClassName,
                focusRingClassName
              )}
            >
              <TypeIcon typeId={item.typeId} size={32} className="h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{item.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {canExpand && (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((open) => !open)}
        >
          {t(expanded ? 'market.recent.showFewer' : 'market.recent.showAll')}
        </Button>
      )}
    </section>
  );
}
