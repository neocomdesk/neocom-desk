import { scalePx } from '@/lib/fontScale';
import { ChartTooltipShell } from '@/components/ui/ChartTooltipShell';
import {
  ResponsiveContainer,
  ComposedChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Area,
  Bar,
  Line,
  type TooltipContentProps,
} from 'recharts';
import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, InfoTooltip, type LegendFilter } from '@/components/ui';
import { focusRingInsetClassName } from '@/components/ui/controlStyles';
import {
  COMPACT_COUNT_Y_AXIS_WIDTH,
  COMPACT_ISK_Y_AXIS_WIDTH,
  GROUPED_NUMBER_Y_AXIS_MARGIN_LEFT,
  GROUPED_NUMBER_Y_AXIS_WIDTH,
} from '@/lib/chartAxis';
import { formatCompactNumber } from '@/lib/compactNumber';
import { cx } from '@/lib/cx';
import { formatDateTick, formatDateWithYear } from '@/lib/formatDateTick';
import { formatIsk, formatIskCompact, formatMarketIsk } from '@/lib/isk';
import { useIsPhone } from '@/lib/useIsPhone';
import { formatMeanCount, formatPriceRange, formatVolume } from './format';
import {
  compareRegionStroke,
  openPriceStroke,
  PRIMARY_REGION_STROKE,
} from './compareRegionStrokes';
import { chartOpenSideLabel } from './priceHistoryLabels';
import type { MarketHistoryPoint, MovingAveragePoint } from '@/engine/market/priceHistory';
import { joinRegionAverages } from '@/engine/market/priceHistoryCompare';
import type { DaysOfStockPoint } from '@/engine/market/daysOfStock';
import {
  joinOpenPrices,
  seriesShows,
  type PriceSeriesChoice,
  type RegionOpenSeries,
} from '@/engine/market/priceHistoryOpen';
import { calendarDates } from '@/engine/market/priceHistoryWindow';
import type { DestroyedSeries } from './destroyedPerDay';
import { chartPriceDomain, type ChartRow } from './priceHistoryDomain';
import {
  averageLabel,
  BAND_FILL_OPACITY,
  openKey,
  regionKey,
  SIDES,
  STOCK_KEY,
  STOCK_STROKE,
  type OpenLine,
} from './priceHistoryLines';
import { PriceHistoryLegend } from './PriceHistoryLegend';
import { PriceHistoryTable } from './PriceHistoryTable';
import { PriceHistoryTimeline, type PriceHistoryTimelineProps } from './PriceHistoryTimeline';
import { usePriceZoom } from './usePriceZoom';

export interface ComparedRegionSeries {
  regionId: number;
  name: string;
  status: 'loading' | 'error' | 'ready';
  points: readonly MovingAveragePoint[];
}

export interface DaysOfStockLine {
  station: string;
  region: string;
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  loading: boolean;
  series: { from: string; points: readonly DaysOfStockPoint[] } | null;
}

interface PriceHistoryChartProps {
  points: MarketHistoryPoint[];
  itemName: string;
  movingAverage?: readonly MovingAveragePoint[];
  comparisons?: readonly ComparedRegionSeries[];
  primaryRegionName?: string;
  primaryRegionId?: number;
  openPrices?: readonly RegionOpenSeries[];
  series?: PriceSeriesChoice;
  openMissing?: ReadonlySet<number>;
  destroyed?: DestroyedSeries | null;
  daysOfStock?: DaysOfStockLine | null;
  timeline?: PriceHistoryTimelineProps;
}

const NO_COMPARISONS: readonly ComparedRegionSeries[] = [];
const NO_OPEN: readonly RegionOpenSeries[] = [];
const NO_MISSING: ReadonlySet<number> = new Set();

const SYNC_ID = 'market-price-history';

const CURVE_TYPE = 'linear';

const PLOT_MARGIN_RIGHT = 8;

const DAYS_PER_YEAR = 365;

const AXIS_TICK = { fontSize: '0.6875rem', fill: 'var(--color-text-dim)' };

const NO_HIDDEN: ReadonlySet<string> = new Set();

const STOCK_HIDDEN: ReadonlySet<string> = new Set([STOCK_KEY]);

function priceTickDecimals(span: number): number {
  if (span < 1) return 3;
  if (span < 10) return 2;
  if (span < 100) return 1;
  return 0;
}

export function HistoryTooltip({
  active,
  payload,
  comparisons,
  primaryAverageLabel,
  comparedAverageLabel,
  openLines,
  series,
  hidden = NO_HIDDEN,
  showsStock = false,
}: TooltipContentProps & {
  comparisons: readonly ComparedRegionSeries[];
  primaryAverageLabel: string;
  comparedAverageLabel: (c: ComparedRegionSeries) => string;
  openLines: readonly OpenLine[];
  series: PriceSeriesChoice;
  hidden?: ReadonlySet<string>;
  showsStock?: boolean;
}): React.ReactElement | null {
  const { t } = useTranslation();
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as ChartRow | undefined;
  if (!point) return null;
  const drawn = comparisons.filter((c) => c.status === 'ready');
  const primaryOpen = openLines.find((l) => l.primary);
  const shows = (key: string) => !hidden.has(key);
  const sideRows = (line: OpenLine) =>
    SIDES.filter((side) => seriesShows(series, side) && shows(openKey(line.regionId, side))).map(
      (side) => {
        const value = point[side][line.regionId];
        return (
          <p key={`${line.regionId}-${side}`}>
            {chartOpenSideLabel(t, side, line.label)}:{' '}
            {value === undefined ? t('market.priceHistory.noOrders') : formatMarketIsk(value)}
          </p>
        );
      }
    );
  return (
    <ChartTooltipShell>
      <p className="font-semibold text-text">{point.dateLabel}</p>
      {primaryOpen && sideRows(primaryOpen)}
      {point.average !== undefined && (
        <>
          {!primaryOpen && shows('average') && (
            <p>
              {primaryAverageLabel}: {formatMarketIsk(point.average)}
            </p>
          )}
          {shows('range') && (
            <p>
              {t('market.priceHistory.tradedRange')}:{' '}
              {formatPriceRange(point.lowest ?? 0, point.highest ?? 0)}
            </p>
          )}
          {shows('volume') && (
            <p>
              {t('market.priceHistory.volume')}: {formatVolume(point.volume ?? 0)}
            </p>
          )}
          {shows('orderCount') && (
            <p>
              {t('market.priceHistory.orderCount')}: {formatVolume(point.orderCount ?? 0)}
            </p>
          )}
        </>
      )}
      {point.destroyed !== undefined && shows('destroyed') && (
        <p>
          {t('market.priceHistory.destroyed')}: {formatVolume(point.destroyed)}
        </p>
      )}
      {showsStock && point.daysOfStock && (
        <p>
          {t('market.priceHistory.daysOfStockRow', {
            days: formatMeanCount(point.daysOfStock.days),
            units: formatVolume(point.daysOfStock.units),
            sold: formatVolume(Math.round(point.daysOfStock.soldPerDay)),
          })}
        </p>
      )}
      {drawn.map((c) => {
        const open = openLines.find((l) => l.regionId === c.regionId);
        if (open) return <Fragment key={c.regionId}>{sideRows(open)}</Fragment>;
        if (!shows(regionKey(c.regionId))) return null;
        const value = point.comparison[c.regionId];
        return (
          <p key={c.regionId}>
            {comparedAverageLabel(c)}:{' '}
            {value === undefined ? t('market.priceHistory.noTrades') : formatMarketIsk(value)}
          </p>
        );
      })}
    </ChartTooltipShell>
  );
}

export default function PriceHistoryChart({
  points,
  itemName,
  movingAverage = [],
  comparisons = NO_COMPARISONS,
  primaryRegionName,
  primaryRegionId,
  openPrices = NO_OPEN,
  series = 'both',
  openMissing = NO_MISSING,
  destroyed = null,
  daysOfStock = null,
  timeline,
}: PriceHistoryChartProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const priceAxisWidth = scalePx(isPhone ? COMPACT_ISK_Y_AXIS_WIDTH : GROUPED_NUMBER_Y_AXIS_WIDTH);
  const ordersAxisWidth = isPhone ? 0 : scalePx(COMPACT_COUNT_Y_AXIS_WIDTH);
  const [hiddenFor, setHiddenFor] = useState({ itemName, hidden: NO_HIDDEN });
  const hidden = hiddenFor.itemName === itemName ? hiddenFor.hidden : NO_HIDDEN;
  const legendFilter = useMemo<LegendFilter>(
    () => ({ hidden, onHiddenChange: (next) => setHiddenFor({ itemName, hidden: next }) }),
    [hidden, itemName]
  );
  const shows = (key: string) => !hidden.has(key);

  const drawnComparisons = useMemo(
    () => comparisons.filter((c) => c.status === 'ready'),
    [comparisons]
  );
  const openLines = useMemo<OpenLine[]>(() => {
    const stationOf = new Map(
      openPrices.filter((o) => o.points.length > 0).map((o) => [o.regionId, o.station])
    );
    const named = drawnComparisons.length > 0;
    const labelOf = (regionId: number, name: string | undefined) =>
      stationOf.get(regionId) ?? (named ? name : undefined);
    const lines: OpenLine[] = [];
    if (primaryRegionId !== undefined && stationOf.has(primaryRegionId)) {
      lines.push({
        regionId: primaryRegionId,
        label: labelOf(primaryRegionId, primaryRegionName),
        region: PRIMARY_REGION_STROKE,
        primary: true,
      });
    }
    comparisons.forEach((c, slot) => {
      if (c.status === 'ready' && stationOf.has(c.regionId)) {
        lines.push({
          regionId: c.regionId,
          label: labelOf(c.regionId, c.name),
          region: compareRegionStroke(slot),
          primary: false,
        });
      }
    });
    return lines;
  }, [openPrices, primaryRegionId, primaryRegionName, comparisons, drawnComparisons]);
  const drawsOpen = series !== 'average';
  const drawnOpenLines = useMemo(() => (drawsOpen ? openLines : []), [drawsOpen, openLines]);
  const primaryHasOpen = openLines.some((l) => l.primary);
  const primaryOpen = drawnOpenLines.some((l) => l.primary);
  const compared = drawnComparisons.length > 0;
  const lacksOpen = (regionId: number | undefined) =>
    drawsOpen && regionId !== undefined && openMissing.has(regionId);
  const lineAverageLabel = (regionId: number | undefined, region: string | undefined) => {
    if (!lacksOpen(regionId)) return averageLabel(t, region);
    return region
      ? t('market.priceHistory.regionAverageNoOrderData', { region })
      : t('market.priceHistory.averageNoOrderData');
  };
  const comparedAverageLabel = (c: ComparedRegionSeries) => lineAverageLabel(c.regionId, c.name);
  const tradedRangeLabel = t('market.priceHistory.tradedRange');
  const noOrderDataTip = (regionId: number | undefined, label: string) =>
    lacksOpen(regionId) ? (
      <InfoTooltip
        glyph="info"
        label={t('common.aboutLabel', { label })}
        content={t('market.priceHistory.noOrderDataTip')}
      />
    ) : undefined;
  const joined = useMemo(() => {
    const ids = new Set(openLines.map((l) => l.regionId));
    return joinOpenPrices(
      joinRegionAverages(points, drawnComparisons),
      openPrices.filter((o) => ids.has(o.regionId))
    );
  }, [points, drawnComparisons, openPrices, openLines]);

  const stockSeries = daysOfStock?.shown ? daysOfStock.series : null;
  const chartData = useMemo<ChartRow[]>(() => {
    const byDate = new Map(joined.map((day) => [day.date, day]));
    const first = joined[0]?.date;
    const last = joined.at(-1)?.date;
    const dates = first && last ? calendarDates(first, last) : [];
    const formatDate = dates.length > DAYS_PER_YEAR ? formatDateWithYear : formatDateTick;
    const maByDate = new Map(movingAverage.map((p) => [p.date, p.average]));
    const stockByDate = new Map(stockSeries?.points.map((p) => [p.date, p]));
    return dates.map((date) => {
      const day = byDate.get(date);
      const primary = day?.primary;
      return {
        ...primary,
        date,
        dateLabel: formatDate(date),
        range: primary ? [primary.lowest, primary.highest] : undefined,
        movingAverage: maByDate.get(date),
        comparison: day?.averages ?? {},
        buy: day?.buy ?? {},
        sell: day?.sell ?? {},
        destroyed:
          destroyed && date >= destroyed.from && date <= destroyed.asOf
            ? (destroyed.counts.get(date) ?? 0)
            : undefined,
        daysOfStock: stockByDate.get(date),
      };
    });
  }, [joined, movingAverage, destroyed, stockSeries]);
  const drawsDestroyed = chartData.some((row) => row.destroyed !== undefined);
  const drawsStock = chartData.some((row) => row.daysOfStock !== undefined);
  const stockFilter = useMemo<LegendFilter | null>(
    () =>
      daysOfStock && {
        hidden: daysOfStock.shown ? NO_HIDDEN : STOCK_HIDDEN,
        onHiddenChange: (next) => daysOfStock.onShownChange(!next.has(STOCK_KEY)),
      },
    [daysOfStock]
  );
  const stockLabel = daysOfStock
    ? t('market.priceHistory.daysOfStockAt', { station: daysOfStock.station })
    : '';

  const shownSides = SIDES.filter((side) => seriesShows(series, side));
  const shownOpen = drawnOpenLines.flatMap((line) =>
    shownSides
      .filter((side) => !hidden.has(openKey(line.regionId, side)))
      .map((side) => ({ regionId: line.regionId, side }))
  );
  const averagedComparisons = drawnComparisons.filter(
    (c) => !drawnOpenLines.some((l) => l.regionId === c.regionId)
  );
  const shownComparisonIds = averagedComparisons
    .map((c) => c.regionId)
    .filter((id) => !hidden.has(regionKey(id)));
  const fitDomain = chartPriceDomain(chartData, {
    range: shows('range'),
    average: !primaryOpen && shows('average'),
    movingAverage: !primaryOpen && shows('movingAverage'),
    comparisonIds: shownComparisonIds,
    open: shownOpen,
  });
  const zoom = usePriceZoom(fitDomain, priceAxisWidth + GROUPED_NUMBER_Y_AXIS_MARGIN_LEFT);
  const priceDomain = zoom.domain;
  const drawsPrice =
    shows('range') ||
    (!primaryOpen && shows('average')) ||
    (movingAverage.length > 0 && !primaryOpen && shows('movingAverage')) ||
    shownComparisonIds.length > 0 ||
    shownOpen.length > 0;

  const priceDecimals =
    priceDomain[0] >= 10_000 ? 0 : priceTickDecimals(priceDomain[1] - priceDomain[0]);

  const legendKeys = [
    'range',
    ...(primaryOpen ? [] : ['average']),
    ...(movingAverage.length > 0 && !primaryOpen ? ['movingAverage'] : []),
    'volume',
    'orderCount',
    ...(drawsDestroyed && destroyed ? ['destroyed'] : []),
    ...drawnOpenLines.flatMap((line) => shownSides.map((side) => openKey(line.regionId, side))),
    ...averagedComparisons.filter((c) => c.points.length > 0).map((c) => regionKey(c.regionId)),
  ];
  const primaryAverageLabel = lineAverageLabel(
    primaryRegionId,
    compared ? primaryRegionName : undefined
  );
  const historyTooltip = (props: TooltipContentProps) => (
    <HistoryTooltip
      {...props}
      comparisons={comparisons}
      primaryAverageLabel={primaryAverageLabel}
      comparedAverageLabel={comparedAverageLabel}
      openLines={drawnOpenLines}
      series={series}
      hidden={hidden}
      showsStock={drawsStock}
    />
  );

  return (
    <div>
      <div role="group" aria-label={t('market.priceHistory.chartLabel', { item: itemName })}>
        <div className="relative">
          {zoom.zoomed && (
            <Button size="sm" className="absolute top-2 right-3 z-10" onClick={zoom.reset}>
              {t('market.priceHistory.resetZoom')}
            </Button>
          )}
          <div
            {...zoom.surface}
            role="group"
            tabIndex={0}
            aria-label={t('market.priceHistory.priceScale')}
            className={cx(
              'w-full cursor-grab touch-pan-y select-none active:cursor-grabbing',
              focusRingInsetClassName,
              isPhone ? 'h-60' : 'h-80'
            )}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                syncId={SYNC_ID}
                margin={{
                  top: 8,
                  right: PLOT_MARGIN_RIGHT + (drawsStock ? 0 : ordersAxisWidth),
                  left: GROUPED_NUMBER_Y_AXIS_MARGIN_LEFT,
                  bottom: 0,
                }}
              >
                <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
                <XAxis dataKey="date" height={0} tick={false} axisLine={false} />
                <YAxis
                  stroke="var(--color-accent)"
                  allowDataOverflow
                  tick={drawsPrice ? AXIS_TICK : false}
                  width={priceAxisWidth}
                  domain={priceDomain}
                  tickFormatter={(value: number) =>
                    isPhone && priceDecimals === 0
                      ? formatIskCompact(value)
                      : formatIsk(value, priceDecimals)
                  }
                />
                {drawsStock && (
                  <YAxis
                    yAxisId={STOCK_KEY}
                    orientation="right"
                    hide={isPhone}
                    stroke={STOCK_STROKE.color}
                    tick={AXIS_TICK}
                    width={ordersAxisWidth}
                    domain={[0, 'auto']}
                    tickFormatter={(value: number) => formatCompactNumber(value)}
                  />
                )}
                <Tooltip content={historyTooltip} />
                {shows('range') && (
                  <Area
                    isAnimationActive={false}
                    type={CURVE_TYPE}
                    dataKey="range"
                    stroke="none"
                    fill="var(--color-accent-dim)"
                    fillOpacity={BAND_FILL_OPACITY}
                    connectNulls
                    name={tradedRangeLabel}
                  />
                )}
                {!primaryOpen && shows('average') && (
                  <Line
                    isAnimationActive={false}
                    type={CURVE_TYPE}
                    dataKey="average"
                    stroke={PRIMARY_REGION_STROKE.color}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    name={primaryAverageLabel}
                  />
                )}
                {drawnOpenLines.flatMap((line) =>
                  shownSides
                    .filter((side) => shows(openKey(line.regionId, side)))
                    .map((side) => (
                      <Line
                        key={openKey(line.regionId, side)}
                        isAnimationActive={false}
                        type={CURVE_TYPE}
                        dataKey={(row: ChartRow) => row[side][line.regionId]}
                        stroke={openPriceStroke(line.region, side).color}
                        strokeWidth={openPriceStroke(line.region, side).width}
                        strokeDasharray={openPriceStroke(line.region, side).dash}
                        dot={false}
                        name={chartOpenSideLabel(t, side, line.label)}
                      />
                    ))
                )}
                {movingAverage.length > 0 && !primaryOpen && shows('movingAverage') && (
                  <Line
                    isAnimationActive={false}
                    type={CURVE_TYPE}
                    dataKey="movingAverage"
                    stroke="var(--color-text-dim)"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    dot={false}
                    connectNulls
                    name={t('market.priceHistory.movingAverage')}
                  />
                )}
                {comparisons.map((c, slot) =>
                  c.status === 'ready' &&
                  shows(regionKey(c.regionId)) &&
                  !drawnOpenLines.some((l) => l.regionId === c.regionId) ? (
                    <Line
                      key={c.regionId}
                      isAnimationActive={false}
                      type={CURVE_TYPE}
                      dataKey={(row: ChartRow) => row.comparison[c.regionId]}
                      stroke={compareRegionStroke(slot).color}
                      strokeWidth={1.5}
                      strokeDasharray={compareRegionStroke(slot).dash}
                      dot={false}
                      connectNulls
                      name={comparedAverageLabel(c)}
                    />
                  ) : null
                )}
                {drawsStock && (
                  <Line
                    isAnimationActive={false}
                    yAxisId={STOCK_KEY}
                    type={CURVE_TYPE}
                    dataKey={(row: ChartRow) => row.daysOfStock?.days}
                    stroke={STOCK_STROKE.color}
                    strokeWidth={STOCK_STROKE.width}
                    strokeDasharray={STOCK_STROKE.dash}
                    dot={false}
                    name={stockLabel}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={isPhone ? 'h-24 w-full' : 'h-28 w-full'}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              syncId={SYNC_ID}
              margin={{
                top: 4,
                right: PLOT_MARGIN_RIGHT,
                left: GROUPED_NUMBER_Y_AXIS_MARGIN_LEFT,
                bottom: 0,
              }}
            >
              <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                stroke="var(--color-text-dim)"
                tick={AXIS_TICK}
                tickFormatter={(date: string) =>
                  chartData.length > DAYS_PER_YEAR ? formatDateWithYear(date) : formatDateTick(date)
                }
              />
              <Tooltip content={drawsPrice ? () => null : historyTooltip} />
              <YAxis
                yAxisId="volume"
                stroke="var(--color-text-dim)"
                tick={shows('volume') ? AXIS_TICK : false}
                width={priceAxisWidth}
                tickFormatter={(value: number) =>
                  isPhone ? formatCompactNumber(value) : formatVolume(value)
                }
              />
              <YAxis
                yAxisId="orders"
                orientation="right"
                hide={isPhone}
                stroke="var(--color-series-order-count)"
                tick={shows('orderCount') ? AXIS_TICK : false}
                width={ordersAxisWidth}
                tickFormatter={(value: number) => formatCompactNumber(value)}
              />
              <YAxis yAxisId="destroyed" hide width={0} />
              {shows('volume') && (
                <Bar
                  isAnimationActive={false}
                  yAxisId="volume"
                  dataKey="volume"
                  fill="var(--color-line-bright)"
                  name={t('market.priceHistory.volume')}
                />
              )}
              {shows('orderCount') && (
                <Line
                  isAnimationActive={false}
                  yAxisId="orders"
                  type={CURVE_TYPE}
                  dataKey="orderCount"
                  stroke="var(--color-series-order-count)"
                  strokeWidth={1.5}
                  dot={false}
                  connectNulls
                  name={t('market.priceHistory.orderCount')}
                />
              )}
              {drawsDestroyed && shows('destroyed') && (
                <Line
                  isAnimationActive={false}
                  yAxisId="destroyed"
                  type={CURVE_TYPE}
                  dataKey="destroyed"
                  stroke="var(--color-text)"
                  strokeWidth={1.5}
                  strokeDasharray="1 3"
                  dot={false}
                  connectNulls
                  name={t('market.priceHistory.destroyed')}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {timeline && <PriceHistoryTimeline {...timeline} />}

      <PriceHistoryTable
        itemName={itemName}
        joined={joined}
        openLines={openLines}
        drawnComparisons={drawnComparisons}
        primaryHasOpen={primaryHasOpen}
        legendKeys={legendKeys}
        legendFilter={legendFilter}
        legend={
          <PriceHistoryLegend
            filter={legendFilter}
            tradedRangeLabel={tradedRangeLabel}
            openLines={drawnOpenLines}
            series={series}
            primaryOpen={primaryOpen}
            primaryAverageLabel={primaryAverageLabel}
            primaryAverageNote={noOrderDataTip(primaryRegionId, primaryAverageLabel)}
            showsMovingAverage={movingAverage.length > 0 && !primaryOpen}
            destroyed={drawsDestroyed ? destroyed : null}
            daysOfStock={daysOfStock}
            stockFilter={stockFilter}
            stockLabel={stockLabel}
            comparisons={comparisons}
            comparedAverageLabel={comparedAverageLabel}
            noOrderDataTip={noOrderDataTip}
          />
        }
      />
    </div>
  );
}
