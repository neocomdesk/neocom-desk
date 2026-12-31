import { useTranslation } from 'react-i18next';
import { Caret, TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, interactiveClassName } from '@/components/ui/controlStyles';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';
import type { NoOrdersCue } from './regionMarketTypes';

export interface MarketGroupTreeProps {
  groups: readonly MarketGroupNode[];
  childrenByParent: ReadonlyMap<number | null, MarketGroupNode[]>;
  typesByGroup: ReadonlyMap<number, MarketTypeEntry[]>;
  expandedIds: ReadonlySet<number>;
  onToggle: (id: number) => void;
  onSelect: (typeId: number) => void;
  selectedTypeId: number | null;
  noOrders?: NoOrdersCue | null;
}

export function MarketGroupTree({
  childrenByParent,
  typesByGroup,
  expandedIds,
  onToggle,
  onSelect,
  selectedTypeId,
  noOrders = null,
}: MarketGroupTreeProps) {
  const { t } = useTranslation();

  function renderItem(item: MarketTypeEntry, itemDepth: number) {
    const unlisted = noOrders !== null && !noOrders.hasOrders(item.typeId);
    return (
      <li key={item.typeId}>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => onSelect(item.typeId)}
            style={{ paddingLeft: `${itemDepth * 0.75 + 0.75}rem` }}
            data-finder-item-id={item.typeId}
            aria-current={selectedTypeId === item.typeId ? 'true' : undefined}
            className={`flex min-h-9 min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs hover:text-accent md:min-h-0 ${interactiveClassName} ${focusRingInsetClassName} ${
              selectedTypeId === item.typeId ? 'text-accent' : 'text-text-dim'
            }`}
          >
            <TypeIcon typeId={item.typeId} size={32} className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">{item.name}</span>
            {unlisted && (
              <>
                {' '}
                <span className="ml-auto min-w-16 shrink-[100] truncate pl-2 pr-2 text-[0.6875rem] text-text-dim">
                  {t('market.noOrdersInRegion', { regionName: noOrders.regionName })}
                </span>
              </>
            )}
          </button>
        </div>
      </li>
    );
  }

  function renderGroup(group: MarketGroupNode, depth: number) {
    const children = childrenByParent.get(group.id) ?? [];
    const items = group.hasTypes ? (typesByGroup.get(group.id) ?? []) : [];
    const expanded = expandedIds.has(group.id);
    const expandable = children.length > 0 || items.length > 0;

    return (
      <li key={group.id}>
        <button
          type="button"
          disabled={!expandable}
          aria-expanded={expandable ? expanded : undefined}
          onClick={() => onToggle(group.id)}
          style={{ paddingLeft: `${depth * 0.75}rem` }}
          className={`flex w-full items-center gap-1.5 py-1 text-left text-xs text-text hover:text-accent disabled:hover:text-text ${interactiveClassName} ${focusRingInsetClassName} ${
            expandable ? 'min-h-9 md:min-h-0' : ''
          }`}
        >
          {expandable && <Caret expanded={expanded} />}
          <span className={expandable ? '' : 'pl-3'}>{group.name}</span>
        </button>
        {expanded && (children.length > 0 || items.length > 0) && (
          <ul>
            {children.map((child) => renderGroup(child, depth + 1))}
            {items.map((item) => renderItem(item, depth + 1))}
          </ul>
        )}
      </li>
    );
  }

  const roots = childrenByParent.get(null) ?? [];
  return (
    <div className="max-h-[32rem] overflow-y-auto lg:max-h-none lg:min-h-0 lg:flex-1">
      <ul>{roots.map((root) => renderGroup(root, 0))}</ul>
    </div>
  );
}
