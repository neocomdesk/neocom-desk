import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel, SearchInput, TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { NativeSelect } from '@/components/ui/NativeSelect';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { ItemContextMenu } from '@/features/market/ItemContextMenu';
import { cx } from '@/lib/cx';
import { type PiNames, planetTypeName } from '../piText';
import { Made, MadeLegend } from './MadeBits';
import { columnLabel, listFigure } from './mapPageText';
import type { MapFilter, MapListGroup } from './mapPageView';
import { tierWithCode } from './mapText';

export function ProductPicker({
  groups,
  selected,
  onSelect,
  filter,
  onFilter,
  query,
  onQuery,
  owns,
  priced,
  planetTypes,
  names,
}: {
  groups: readonly MapListGroup[];
  selected: number;
  onSelect: (typeId: number) => void;
  filter: MapFilter;
  onFilter: (filter: MapFilter) => void;
  query: string;
  onQuery: (query: string) => void;
  owns: boolean;
  priced: boolean;
  planetTypes: readonly PlanetType[];
  names: PiNames;
}) {
  const { t } = useTranslation();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !row) return;
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop + 32 || top + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  }, [selected]);

  return (
    <Panel padded={false} fill className="flex min-w-0 flex-col max-lg:max-h-80 lg:h-[34rem]">
      <div className="space-y-2 border-b border-line p-2">
        <SearchInput
          placeholder={t('piMap.page.find')}
          aria-label={t('piMap.page.find')}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
        <NativeSelect
          aria-label={t('piMap.page.filterLabel')}
          size="sm"
          value={filter}
          onChange={(event) => onFilter(event.target.value as MapFilter)}
        >
          {owns && <option value="mine">{t('piMap.page.filterMine')}</option>}
          {owns && <option value="now">{t('piMap.page.filterNow')}</option>}
          <option value="any">{t('piMap.page.filterAll')}</option>
          {planetTypes.map((type) => (
            <option key={type} value={type}>
              {t('piMap.page.filterType', { type: planetTypeName(t, type) })}
            </option>
          ))}
        </NativeSelect>
        {owns && <MadeLegend />}
      </div>
      <div ref={list} data-testid="pi-map-list" className="min-h-0 flex-1 overflow-y-auto">
        {groups.length === 0 && (
          <p className="px-3 py-2 text-xs text-text-dim">{t('piMap.page.noMatch')}</p>
        )}
        {groups.map((group) => (
          <section key={group.tier}>
            <h3 className="sticky top-0 flex justify-between gap-2 bg-panel-2 px-3 py-1 text-[0.6875rem] text-text-dim">
              <span>{tierWithCode(t, group.tier)}</span>
              <span className="text-right">{priced && columnLabel(t, group.tier)}</span>
            </h3>
            {group.rows.map((row) => (
              <ItemContextMenu
                key={row.typeId}
                typeId={row.typeId}
                itemName={names.type(row.typeId)}
              >
                <button
                  type="button"
                  aria-current={row.typeId === selected ? 'true' : undefined}
                  onClick={() => onSelect(row.typeId)}
                  className={cx(
                    'flex min-h-9 w-full items-center gap-2 border-l-2 px-2.5 py-1 text-left text-xs',
                    rowInteractiveClassName,
                    focusRingInsetClassName,
                    row.typeId === selected
                      ? 'border-l-accent bg-panel-2 text-accent'
                      : 'border-l-transparent'
                  )}
                >
                  <TypeIcon typeId={row.typeId} size={32} width={24} height={24} />
                  <span className="flex min-w-0 flex-1 gap-1.5">
                    {names.type(row.typeId)}
                    <Made planetIds={row.makerPlanetIds} names={names} />
                    {row.stopped && (
                      <span className="text-[0.6875rem] text-danger">
                        {t('piMap.page.stoppedMark')}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-text-dim tabular-nums">
                    {priced ? listFigure(t, row.figure) : ''}
                  </span>
                </button>
              </ItemContextMenu>
            ))}
          </section>
        ))}
      </div>
    </Panel>
  );
}
