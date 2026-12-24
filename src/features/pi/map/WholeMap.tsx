import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel, TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { ItemContextMenu } from '@/features/market/ItemContextMenu';
import { cx } from '@/lib/cx';
import { type PiNames } from '../piText';
import { Made, MadeLegend } from './MadeBits';
import { columnLabel, figureValue } from './mapPageText';
import {
  chainTypeIds,
  type MapFigureSource,
  type WholeMapCell,
  type WholeMapColumn,
} from './mapPageView';
import { tierWithCode } from './mapText';

function Cell({
  cell,
  priced,
  names,
  onSelect,
  onPoint,
  selected,
  inChain,
  chainHead,
}: {
  cell: WholeMapCell;
  priced: boolean;
  names: PiNames;
  onSelect: (typeId: number) => void;
  onPoint: (typeId: number | null) => void;
  selected: boolean;
  inChain: boolean;
  chainHead: boolean;
}) {
  const { t } = useTranslation();
  const className = cx(
    'flex min-h-8 w-full items-center gap-2 border-l-2 px-1.5 py-0.5 text-left text-xs',
    focusRingInsetClassName,
    inChain || selected ? 'border-l-accent' : 'border-l-transparent',
    inChain && 'bg-accent/15',
    chainHead && 'ring-1 ring-accent ring-inset',
    cell.dimmed && 'text-text-dim [&_img]:opacity-40'
  );
  const content = (
    <>
      <TypeIcon typeId={cell.typeId} size={32} width={20} height={20} />
      <span className="flex min-w-0 flex-1 gap-1.5">
        {names.type(cell.typeId)}
        <Made planetIds={cell.makerPlanetIds} names={names} />
      </span>
      <span className="shrink-0 font-normal text-text-dim tabular-nums">
        {priced &&
          (cell.figure.kind === 'pending' ? t('piMap.page.pending') : figureValue(cell.figure))}
      </span>
    </>
  );
  return (
    <ItemContextMenu typeId={cell.typeId} itemName={names.type(cell.typeId)}>
      {cell.selectable ? (
        <button
          type="button"
          aria-current={selected ? 'true' : undefined}
          onClick={() => onSelect(cell.typeId)}
          onPointerEnter={(event) => event.pointerType !== 'touch' && onPoint(cell.typeId)}
          onPointerLeave={() => onPoint(null)}
          onFocus={() => onPoint(cell.typeId)}
          onBlur={() => onPoint(null)}
          className={cx(className, rowInteractiveClassName)}
        >
          {content}
        </button>
      ) : (
        <div className={className}>{content}</div>
      )}
    </ItemContextMenu>
  );
}

export function WholeMap({
  columns,
  graph,
  selected,
  owns,
  priced,
  names,
  onSelect,
}: {
  columns: readonly WholeMapColumn[];
  graph: MapFigureSource['graph'];
  selected: number;
  owns: boolean;
  priced: boolean;
  names: PiNames;
  onSelect: (typeId: number) => void;
}) {
  const { t } = useTranslation();
  const [pointed, setPointed] = useState<number | null>(null);
  const shown = pointed ?? selected;
  const chain = useMemo(() => chainTypeIds(shown, graph), [shown, graph]);
  return (
    <Panel
      title={t('piMap.page.every')}
      actions={owns ? <MadeLegend /> : undefined}
      meta={
        <span className="min-w-0 truncate max-md:hidden">
          {owns && `${t('piMap.page.dimmed')} `}
          {t('piMap.page.highlighted', { name: names.type(shown) })}
        </span>
      }
    >
      <div className="overflow-x-auto">
        <div className="grid min-w-[60rem] grid-cols-5 gap-x-3">
          {columns.map((column) => (
            <section key={column.tier}>
              <h3 className="min-h-11 pb-1 text-[0.6875rem] text-text-dim">
                {tierWithCode(t, column.tier)}
                <span className="block">{priced && columnLabel(t, column.tier)}</span>
              </h3>
              {column.rows.map((cell) => (
                <Cell
                  key={cell.typeId}
                  cell={cell}
                  priced={priced}
                  names={names}
                  onSelect={onSelect}
                  onPoint={setPointed}
                  selected={cell.typeId === selected}
                  inChain={chain.has(cell.typeId)}
                  chainHead={cell.typeId === shown}
                />
              ))}
            </section>
          ))}
        </div>
      </div>
    </Panel>
  );
}
