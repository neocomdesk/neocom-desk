import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IconButton,
  MenuItem,
  RowActionsMenu,
  RowMoreActions,
  SegmentedControl,
  TypeIcon,
} from '@/components/ui';
import { sortRowsBy } from '@/components/ui/dataTableSort';
import { isPriceDrop } from '@/engine/market/priceVsMedian';
import { formatVsMedianPct } from './format';
import { HintText } from '@/components/ui/HintText';
import * as Icon from '@/components/ui/icons';
import {
  focusRingClassName,
  gripHitAreaClassName,
  interactiveClassName,
  selectedRowClassName,
} from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { buildQuickbarAnnouncements } from './quickbarAnnouncer';
import { formatCount } from '@/lib/formatCount';
import { formatIskAuto, formatIskCompact } from '@/lib/isk';
import { ShowInfoMenuItem } from './ItemContextMenu';
import { hasQuickbarTarget } from './quickbar';
import type { QuickbarItem } from '@/db';
import type { VsPaid } from './useQuickbarVsPaid';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';

type QuickbarOrder = 'mine' | 'vs90d';

function formatPercent(percent: number): string {
  return `${percent > 0 ? '+' : ''}${percent}%`;
}

interface QuickbarRowProps {
  item: QuickbarItem;
  vsPaid?: VsPaid;
  vs90d?: number;
  fixed: boolean;
  selected: boolean;
  onSelect: (typeId: number) => void;
  onRemove: (typeId: number) => void;
  previousTypeId?: number;
  nextTypeId?: number;
  onReorder: (activeTypeId: number, overTypeId: number) => void;
  reducedMotion: boolean;
}

function QuickbarRow({
  item,
  vsPaid,
  vs90d,
  fixed,
  selected,
  onSelect,
  onRemove,
  previousTypeId,
  nextTypeId,
  onReorder,
  reducedMotion,
}: QuickbarRowProps) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.typeId,
    transition: reducedMotion ? null : undefined,
    disabled: fixed,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const hasTarget = hasQuickbarTarget(item);
  const drop = vs90d !== undefined && isPriceDrop(vs90d) ? vs90d : null;

  return (
    <RowActionsMenu
      name={item.name}
      items={
        <>
          <ShowInfoMenuItem typeId={item.typeId} itemName={item.name} />
          {previousTypeId !== undefined && (
            <MenuItem onSelect={() => onReorder(item.typeId, previousTypeId)}>
              {t('market.quickbar.moveUp')}
            </MenuItem>
          )}
          {nextTypeId !== undefined && (
            <MenuItem onSelect={() => onReorder(item.typeId, nextTypeId)}>
              {t('market.quickbar.moveDown')}
            </MenuItem>
          )}
          <MenuItem className="text-danger" onSelect={() => onRemove(item.typeId)}>
            {t('market.quickbar.removeMenu')}
          </MenuItem>
        </>
      }
    >
      <li
        ref={setNodeRef}
        style={style}
        className={cx(
          'flex items-center gap-1 border-b border-line px-1 py-1 text-xs last:border-b-0',
          isDragging && 'bg-panel-2',
          selected && selectedRowClassName
        )}
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={t('market.quickbar.reorderItem', { name: item.name })}
          className={cx(
            'cursor-grab touch-none px-1 text-text-faint hover:text-text',
            interactiveClassName,
            focusRingClassName,
            gripHitAreaClassName,
            fixed && 'invisible'
          )}
        >
          <Icon.DragHandle />
        </button>
        <div className="flex min-w-0 flex-1 items-center">
          <button
            type="button"
            onClick={() => onSelect(item.typeId)}
            aria-current={selected ? 'true' : undefined}
            className={cx(
              'flex min-w-0 flex-1 items-center gap-1.5 truncate text-left text-accent hover:underline',
              interactiveClassName,
              focusRingClassName
            )}
          >
            <TypeIcon typeId={item.typeId} size={32} className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.name}</span>
            {hasTarget && (
              <span className="shrink-0 text-text-dim">
                {(item.targetDirection === 'above' ? '≥ ' : '≤ ') +
                  formatIskCompact(item.targetPrice!)}
              </span>
            )}
          </button>
        </div>
        {fixed && drop === null && vs90d !== undefined && (
          <span className="hidden shrink-0 text-text-dim tabular-nums @[15rem]:inline">
            {formatVsMedianPct(vs90d)} {t('market.quickbar.vs90d.suffix')}
            <span className="sr-only"> {item.name}</span>
          </span>
        )}
        {drop !== null && (
          <HintText
            className="hidden shrink-0 font-semibold text-success tabular-nums @[15rem]:inline"
            content={t('market.quickbar.vs90d.tooltip', { pct: Math.abs(Math.round(drop)) })}
          >
            {formatVsMedianPct(drop)}
            <span className="font-normal text-text-dim"> {t('market.quickbar.vs90d.suffix')}</span>
            <span className="sr-only"> {item.name}</span>
          </HintText>
        )}
        {!fixed && drop === null && vsPaid && (
          <HintText
            className={cx(
              'hidden shrink-0 font-semibold tabular-nums @[15rem]:inline',
              vsPaid.percent > 0 && 'text-success',
              vsPaid.percent < 0 && 'text-danger',
              vsPaid.percent === 0 && 'text-text-dim'
            )}
            content={t('market.quickbar.vsPaid.tooltip', {
              price: formatIskAuto(vsPaid.price),
              paid: formatIskAuto(vsPaid.paid),
              count: vsPaid.units,
              units: formatCount(vsPaid.units),
            })}
          >
            {formatPercent(vsPaid.percent)}
            <span className="sr-only">
              {' '}
              {t('market.quickbar.vsPaid.label', { name: item.name })}
            </span>
          </HintText>
        )}
        <RowMoreActions />
      </li>
    </RowActionsMenu>
  );
}

export interface QuickbarListProps {
  items: readonly QuickbarItem[];
  vsPaid?: ReadonlyMap<number, VsPaid>;
  vs90d?: ReadonlyMap<number, number>;
  selectedTypeId: number | null;
  onSelect: (typeId: number) => void;
  onRemove: (typeId: number) => void;
  onReorder: (activeTypeId: number, overTypeId: number) => void;
  onViewInAppraisal: () => void;
}

export function QuickbarList({
  items,
  vsPaid,
  vs90d,
  selectedTypeId,
  onSelect,
  onRemove,
  onReorder,
  onViewInAppraisal,
}: QuickbarListProps) {
  const { t } = useTranslation();
  const reducedMotion = usePrefersReducedMotion();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const [order, setOrder] = useState<QuickbarOrder>('mine');
  const sorted = order === 'vs90d';
  const shown = sorted ? sortRowsBy(items, (item) => vs90d?.get(item.typeId), 'asc') : items;

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) onReorder(Number(active.id), Number(over.id));
  }

  return (
    <div className="mt-3 shrink-0 border-t border-line pt-2" data-testid="quickbar">
      <div className="flex items-center justify-between gap-2 pb-1">
        <h2 className={eyebrowClassName}>{t('market.quickbar.title')}</h2>
        {items.length > 1 && (
          <SegmentedControl<QuickbarOrder>
            label={t('market.quickbar.order.label')}
            size="sm"
            options={[
              { value: 'mine', label: t('market.quickbar.order.mine') },
              { value: 'vs90d', label: t('market.quickbar.order.vs90d') },
            ]}
            value={order}
            onChange={setOrder}
            className="ml-auto"
          />
        )}
        <IconButton
          size="sm"
          icon={<Icon.Market />}
          label={t('market.quickbar.viewInAppraisal')}
          onClick={onViewInAppraisal}
          disabled={items.length === 0}
        />
      </div>
      {items.length === 0 ? (
        <p className="pt-1 text-xs text-text-dim">{t('market.quickbar.empty')}</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          accessibility={{
            announcements: buildQuickbarAnnouncements(items, t),
            screenReaderInstructions: { draggable: t('market.quickbar.drag.instructions') },
          }}
        >
          <SortableContext
            items={shown.map((i) => i.typeId)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="@container max-h-80 overflow-y-auto rounded-xs border border-line">
              {shown.map((item, index) => (
                <QuickbarRow
                  key={item.typeId}
                  item={item}
                  vsPaid={vsPaid?.get(item.typeId)}
                  vs90d={vs90d?.get(item.typeId)}
                  fixed={sorted}
                  selected={item.typeId === selectedTypeId}
                  onSelect={onSelect}
                  onRemove={onRemove}
                  previousTypeId={sorted ? undefined : items[index - 1]?.typeId}
                  nextTypeId={sorted ? undefined : items[index + 1]?.typeId}
                  onReorder={onReorder}
                  reducedMotion={reducedMotion}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
