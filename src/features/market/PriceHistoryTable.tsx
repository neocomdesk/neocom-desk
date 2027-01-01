import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  LegendFilterActions,
  type DataTableColumn,
  type LegendFilter,
} from '@/components/ui';
import { ColumnPickerMenu } from '@/components/ui/ColumnPickerMenu';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { TableScroll } from '@/components/ui/TableScroll';
import { useTableExport } from '@/components/ui/useTableExport';
import type { OpenPriceSide, OpenJoinedDay } from '@/engine/market/priceHistoryOpen';
import { formatMarketIsk } from '@/lib/isk';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useIsPhone } from '@/lib/useIsPhone';
import { formatPriceRange, formatVolume } from './format';
import {
  DEFAULT_VISIBLE_PRICE_HISTORY_COLUMNS,
  PRICE_HISTORY_COLUMN_IDS,
  leanPriceHistoryColumns,
  useVisiblePriceHistoryColumns,
  type PriceHistoryColumnId,
} from './priceHistoryColumns';
import { priceHistoryCsvColumns, type PriceHistoryTableRow } from './priceHistoryCsv';
import { openSideLabel } from './priceHistoryLabels';
import { averageLabel, SIDES, type OpenLine } from './priceHistoryLines';
import type { ComparedRegionSeries } from './priceHistoryLines';

const DASH = '—';

interface PriceHistoryTableProps {
  itemName: string;
  joined: readonly OpenJoinedDay[];
  openLines: readonly OpenLine[];
  drawnComparisons: readonly ComparedRegionSeries[];
  primaryHasOpen: boolean;
  legend: ReactNode;
  legendKeys: string[];
  legendFilter: LegendFilter;
}

export function PriceHistoryTable({
  itemName,
  joined,
  openLines,
  drawnComparisons,
  primaryHasOpen,
  legend,
  legendKeys,
  legendFilter,
}: PriceHistoryTableProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const tableRows = useMemo<PriceHistoryTableRow[]>(
    () =>
      joined.flatMap(({ date, primary, averages, buy, sell }) =>
        primary || Object.keys(buy).length > 0 || Object.keys(sell).length > 0
          ? [{ ...primary, date, comparison: averages, buy, sell }]
          : []
      ),
    [joined]
  );

  const storedColumns = useVisiblePriceHistoryColumns((state) => state.value);
  const setStoredColumns = useVisiblePriceHistoryColumns((state) => state.setValue);
  useHydratedStore(useVisiblePriceHistoryColumns);
  const visibleColumns =
    isPhone && storedColumns === DEFAULT_VISIBLE_PRICE_HISTORY_COLUMNS
      ? leanPriceHistoryColumns(primaryHasOpen)
      : storedColumns;

  const dateColumn = useMemo<DataTableColumn<PriceHistoryTableRow>>(
    () => ({
      id: 'date',
      header: t('market.priceHistory.date'),
      stickyStart: true,
      render: (p) => <span className="whitespace-nowrap">{p.date}</span>,
      sortValue: (p) => p.date,
    }),
    [t]
  );
  const columnsById = useMemo<
    Record<PriceHistoryColumnId, DataTableColumn<PriceHistoryTableRow>[]>
  >(() => {
    const priceCell = (value: number | undefined) =>
      value === undefined ? t('market.priceHistory.noOrders') : formatMarketIsk(value);
    const sideColumn = (
      line: OpenLine,
      side: OpenPriceSide
    ): DataTableColumn<PriceHistoryTableRow> => ({
      id: `${side}-${line.regionId}`,
      header: openSideLabel(t, side, line.label),
      render: (p) => priceCell(p[side]?.[line.regionId]),
      sortValue: (p) => p[side]?.[line.regionId],
    });
    const primaryLine = openLines.find((l) => l.primary);
    return {
      average: [
        {
          id: 'average',
          header: t('market.priceHistory.average'),
          render: (p) => (p.average === undefined ? DASH : formatMarketIsk(p.average)),
          sortValue: (p) => p.average,
        },
      ],
      buy: primaryLine ? [sideColumn(primaryLine, 'buy')] : [],
      sell: primaryLine ? [sideColumn(primaryLine, 'sell')] : [],
      range: [
        {
          id: 'range',
          header: t('market.priceHistory.priceRange'),
          render: (p) =>
            p.lowest === undefined || p.highest === undefined
              ? DASH
              : formatPriceRange(p.lowest, p.highest),
          sortValue: (p) => p.highest,
        },
      ],
      volume: [
        {
          id: 'volume',
          header: t('market.priceHistory.volume'),
          render: (p) => (p.volume === undefined ? DASH : formatVolume(p.volume)),
          sortValue: (p) => p.volume,
        },
      ],
      orderCount: [
        {
          id: 'orderCount',
          header: t('market.priceHistory.orderCount'),
          render: (p) => (p.orderCount === undefined ? DASH : formatVolume(p.orderCount)),
          sortValue: (p) => p.orderCount,
        },
      ],
      compared: drawnComparisons.flatMap((c): DataTableColumn<PriceHistoryTableRow>[] => {
        const line = openLines.find((l) => l.regionId === c.regionId);
        if (line) return SIDES.map((side) => sideColumn(line, side));
        return [
          {
            id: `region-${c.regionId}`,
            header: averageLabel(t, c.name),
            render: (p) => {
              const value = p.comparison?.[c.regionId];
              return value === undefined
                ? t('market.priceHistory.noTrades')
                : formatMarketIsk(value);
            },
            sortValue: (p) => p.comparison?.[c.regionId],
          },
        ];
      }),
    };
  }, [t, drawnComparisons, openLines]);
  const availableColumns = useMemo(
    () => PRICE_HISTORY_COLUMN_IDS.filter((id) => columnsById[id].length > 0),
    [columnsById]
  );
  const columns = useMemo(
    () => [
      dateColumn,
      ...availableColumns
        .filter((id) => visibleColumns.includes(id))
        .flatMap((id) => columnsById[id]),
    ],
    [dateColumn, availableColumns, visibleColumns, columnsById]
  );
  const pickerColumns = useMemo(() => {
    const entries = availableColumns.map((id) => {
      const first = columnsById[id][0]!;
      return [
        id,
        id === 'compared' ? { ...first, header: t('market.priceHistory.columnCompared') } : first,
      ] as const;
    });
    return Object.fromEntries(entries) as Record<
      PriceHistoryColumnId,
      DataTableColumn<PriceHistoryTableRow>
    >;
  }, [availableColumns, columnsById, t]);
  function toggleColumn(id: PriceHistoryColumnId) {
    void setStoredColumns(
      visibleColumns.includes(id)
        ? visibleColumns.filter((existing) => existing !== id)
        : [...visibleColumns, id]
    );
  }

  const csvColumns = useMemo(
    () =>
      priceHistoryCsvColumns(
        t,
        drawnComparisons.map(({ regionId, name }) => ({
          regionId,
          name,
          open: openLines.some((l) => l.regionId === regionId),
        })),
        openLines.map((l) => ({ regionId: l.regionId, name: l.label }))
      ),
    [t, drawnComparisons, openLines]
  );
  const tableExport = useTableExport<PriceHistoryTableRow>({
    surface: 'market-price-history',
    rows: tableRows,
    columns: csvColumns,
  });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pr-3 md:flex-nowrap">
        {legend}
        <div className="ml-auto flex items-center gap-1">
          <LegendFilterActions
            keys={legendKeys}
            filter={legendFilter}
            className="mr-2 text-[0.6875rem]"
          />
          <ColumnPickerMenu
            rows={tableRows}
            available={availableColumns}
            visible={visibleColumns}
            columnsById={pickerColumns}
            onToggle={toggleColumn}
            buttonLabel={t('market.priceHistory.columnsButton')}
            menuTitle={t('market.priceHistory.columnsMenuTitle')}
            size="sm"
          />
          <TableActionsMenu name={t('market.tabHistory')} tableExport={tableExport} />
        </div>
      </div>

      <TableScroll>
        <DataTable
          hideEmptyColumns
          {...tableExport.tableProps}
          columns={columns}
          rows={tableRows}
          rowKey={(p) => p.date}
          label={t('market.priceHistory.chartLabel', { item: itemName })}
          responsive="table"
          defaultSort={{ columnId: 'date', direction: 'desc' }}
        />
      </TableScroll>
    </>
  );
}
