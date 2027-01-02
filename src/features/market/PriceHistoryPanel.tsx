import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { guarded } from '@/app/routeChunks';
import { useTranslation } from 'react-i18next';
import {
  calendarDates,
  PRICE_HISTORY_RANGES,
  type PriceHistoryRange,
  filterDateWindow,
  rangeWindow,
  RANGE_DAYS,
  windowIndices,
  type DateWindow,
} from '@/engine/market/priceHistoryWindow';
import { utcDay } from '@/engine/localDay';
import { formatDateWithYear } from '@/lib/formatDateTick';
import type { PriceHistoryTimelineProps } from './PriceHistoryTimeline';
import {
  EmptyState,
  IskAmount,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  CachedNotice,
} from '@/components/ui';
import { cx } from '@/lib/cx';
import { useNow } from '@/lib/useNow';
import { formatMeanCount, formatVolume } from './format';
import { loadPriceHistory } from './priceHistory';
import {
  orderCountWindowDays,
  summarizePriceHistory,
  movingAverage,
  type MarketHistoryPoint,
} from '@/engine/market/priceHistory';
import { priceHeadline } from '@/engine/market/priceTrend';
import { formatSignedPercent, percentDirection } from '@/lib/formatSignedPercent';
import { normalizeCompareRegions } from '@/engine/market/priceHistoryCompare';
import {
  openPricePoints,
  PRICE_SERIES_CHOICES,
  seriesShows,
  summarizeOpenPrices,
  type PriceSeriesChoice,
  type RegionOpenSeries,
} from '@/engine/market/priceHistoryOpen';
import { loadMarketOpenPrices, type HubOpenPrices } from './marketOpenPrices';
import { loadDestroyedPerDay, type DestroyedSeries } from './destroyedPerDay';
import { daysOfStock, stockReadings } from '@/engine/market/daysOfStock';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { COMPARED_HUBS, TRADE_HUBS, type ComparedHub } from '@/market/hubs';
import { seriesChoiceLabel } from './priceHistoryLabels';
import { usePriceHistoryRange } from './priceHistoryRangePref';
import { usePriceHistorySeries } from './priceHistorySeriesPref';
import { usePriceHistoryDaysOfStock } from './priceHistoryDaysOfStockPref';
import { marketIskDecimals } from '@/lib/isk';
import type { MarketRegionEntry } from '@/sde/marketTypes';
import type { ComparedRegionSeries, DaysOfStockLine } from './priceHistoryLines';
import { CompareRegionsPicker } from './CompareRegionsPicker';
import { useHydratedStore } from '@/lib/useHydratedStore';

const MOVING_AVERAGE_WINDOW_DAYS = 7;
const MOVING_AVERAGE_WINDOW_DAYS_SHORT = 3;

function movingAverageWindowDays(shownDays: number): number {
  return shownDays <= RANGE_DAYS['7d']
    ? MOVING_AVERAGE_WINDOW_DAYS_SHORT
    : MOVING_AVERAGE_WINDOW_DAYS;
}

const LazyPriceHistoryChart = lazy(() => guarded(() => import('./PriceHistoryChart')));

export interface PriceHistoryCompare {
  regionIds: readonly number[];
  onChange: (next: number[]) => void;
  regions: readonly MarketRegionEntry[];
  picksPrimary?: boolean;
}

interface PriceHistoryPanelProps {
  regionId: number;
  typeId: number;
  itemName: string;
  now?: Date;
  compare?: PriceHistoryCompare;
  stockStationId?: number;
}

type RegionHistoryState =
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'ready';
      points: readonly MarketHistoryPoint[];
      cachedAt: number | null;
    };

const NO_REGIONS: readonly number[] = [];

function regionNameOf(regions: readonly MarketRegionEntry[] | undefined, id: number): string {
  return regions?.find((region) => region.id === id)?.name ?? String(id);
}

function useComparedHistories(typeId: number, regionIds: readonly number[]) {
  const [byKey, setByKey] = useState<ReadonlyMap<string, RegionHistoryState>>(new Map());
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const regionId of regionIds) {
      const key = `${regionId}:${typeId}`;
      if (requested.current.has(key)) continue;
      requested.current.add(key);
      loadPriceHistory(regionId, typeId).then(
        (result) =>
          setByKey((prev) =>
            new Map(prev).set(key, {
              status: 'ready',
              points: result.points,
              cachedAt: result.fromCache ? result.fetchedAt : null,
            })
          ),
        () => {
          requested.current.delete(key);
          setByKey((prev) => new Map(prev).set(key, { status: 'error' }));
        }
      );
    }
  }, [typeId, regionIds]);
  return useMemo(
    () =>
      regionIds.map(
        (regionId): RegionHistoryState =>
          byKey.get(`${regionId}:${typeId}`) ?? { status: 'loading' }
      ),
    [byKey, regionIds, typeId]
  );
}

function useOpenSeries(typeId: number, regionIds: readonly number[]) {
  const [byKey, setByKey] = useState<ReadonlyMap<string, HubOpenPrices | null>>(new Map());
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const regionId of regionIds) {
      const key = `${regionId}:${typeId}`;
      if (requested.current.has(key)) continue;
      requested.current.add(key);
      void loadMarketOpenPrices(regionId, typeId).then((series) =>
        setByKey((prev) => new Map(prev).set(key, series))
      );
    }
  }, [typeId, regionIds]);
  return useMemo(() => {
    const series = new Map<number, HubOpenPrices>();
    const missing = new Set<number>();
    for (const regionId of regionIds) {
      const key = `${regionId}:${typeId}`;
      if (!byKey.has(key)) continue;
      const stored = byKey.get(key);
      if (stored) series.set(regionId, stored);
      else missing.add(regionId);
    }
    return { series, missing };
  }, [byKey, regionIds, typeId]);
}

function ChartFallback({ label }: { label: string }) {
  return <Spinner block="panel" label={label} />;
}

export function PriceHistoryPanel({
  regionId,
  typeId,
  itemName,
  now: nowProp,
  compare,
  stockStationId,
}: PriceHistoryPanelProps) {
  const { t } = useTranslation();
  const tick = useNow();
  const now = useMemo(() => nowProp ?? new Date(tick), [nowProp, tick]);
  const compareIds = useMemo(
    () => normalizeCompareRegions(compare?.regionIds ?? NO_REGIONS, regionId),
    [compare?.regionIds, regionId]
  );
  const loadPrimary = useCallback(() => loadPriceHistory(regionId, typeId), [regionId, typeId]);
  const primary = useKeyedLoad(`${regionId}:${typeId}`, loadPrimary);
  const points = primary.data?.points ?? null;
  const primaryCachedAt = primary.data?.fromCache ? primary.data.fetchedAt : null;
  const comparedHistories = useComparedHistories(
    typeId,
    points && points.length > 0 ? compareIds : NO_REGIONS
  );
  const openRegionIds = useMemo(() => [regionId, ...compareIds], [regionId, compareIds]);
  const { series: openSeries, missing: openMissing } = useOpenSeries(typeId, openRegionIds);
  const loadDestroyed = useCallback(() => loadDestroyedPerDay(typeId), [typeId]);
  const destroyed = useKeyedLoad(`destroyed:${typeId}`, loadDestroyed).data ?? null;
  const stockHub = COMPARED_HUBS.find(
    (hub) => hub.stationId === stockStationId && hub.regionId === regionId
  );
  useHydratedStore(usePriceHistoryDaysOfStock);
  const range = usePriceHistoryRange((state) => state.value);
  const setRange = usePriceHistoryRange((state) => state.setValue);
  useHydratedStore(usePriceHistoryRange);
  const cachedAt = comparedHistories.reduce<number | null>(
    (oldest, state) =>
      state.status === 'ready' &&
      state.cachedAt !== null &&
      (oldest === null || state.cachedAt < oldest)
        ? state.cachedAt
        : oldest,
    primaryCachedAt
  );

  if (primary.status === 'loading') return <ChartFallback label={t('common.loading')} />;

  if (primary.status === 'failed') {
    return (
      <EmptyState
        title={t('market.priceHistory.errorTitle')}
        hint={t('market.priceHistory.errorHint')}
        className="py-8"
      />
    );
  }

  if (!points || points.length === 0) {
    return (
      <EmptyState
        title={t('market.priceHistory.emptyTitle')}
        hint={t('market.priceHistory.emptyHint')}
        className="py-8"
      />
    );
  }

  return (
    <>
      {cachedAt !== null && <CachedNotice className="px-1 pt-2" fetchedAt={cachedAt} />}
      <RangedHistory
        points={points}
        range={range}
        onRangeChange={(next) => void setRange(next)}
        itemName={itemName}
        now={now}
        primaryRegionId={regionId}
        compare={compare}
        compareIds={compareIds}
        comparedHistories={comparedHistories}
        openSeries={openSeries}
        openMissing={openMissing}
        destroyed={destroyed}
        stockHub={stockHub}
      />
    </>
  );
}

function Stat({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cx('flex items-baseline gap-1.5', className)}>
      <span className="text-text-dim">{label}</span>
      {children}
    </span>
  );
}

const CHANGE_TONE = {
  above: 'text-isk-pos',
  below: 'text-isk-neg',
  level: 'text-text-dim',
} as const;

interface RangedHistoryProps {
  points: readonly MarketHistoryPoint[];
  range: PriceHistoryRange;
  onRangeChange: (range: PriceHistoryRange) => void;
  itemName: string;
  now: Date;
  primaryRegionId: number;
  compare: PriceHistoryCompare | undefined;
  compareIds: readonly number[];
  comparedHistories: readonly RegionHistoryState[];
  openSeries: ReadonlyMap<number, HubOpenPrices>;
  openMissing: ReadonlySet<number>;
  destroyed: DestroyedSeries | null;
  stockHub: ComparedHub | undefined;
}

function RangedHistory({
  points,
  range,
  onRangeChange,
  itemName,
  now,
  primaryRegionId,
  compare,
  compareIds,
  comparedHistories,
  openSeries,
  openMissing,
  destroyed,
  stockHub,
}: RangedHistoryProps) {
  const { t } = useTranslation();
  const stockShown = usePriceHistoryDaysOfStock((state) => state.value);
  const setStockShown = usePriceHistoryDaysOfStock((state) => state.setValue);
  const [custom, setCustom] = useState<DateWindow | null>(null);
  const [firstDay, lastDay] = useMemo(() => {
    const open = openSeries.get(primaryRegionId);
    const dates = [
      ...points,
      ...(open ? openPricePoints(open.series) : []),
      ...comparedHistories.flatMap((state) => (state.status === 'ready' ? state.points : [])),
    ]
      .map((p) => p.date)
      .sort();
    return [dates[0]!, dates.at(-1)!];
  }, [points, openSeries, primaryRegionId, comparedHistories]);
  const calendar = useMemo(() => calendarDates(firstDay, lastDay), [firstDay, lastDay]);
  const today = utcDay(now.getTime());
  const shownWindow = useMemo(
    () => custom ?? rangeWindow(range, firstDay, now),
    [custom, range, firstDay, now]
  );
  const selected = useMemo(() => windowIndices(calendar, shownWindow), [calendar, shownWindow]);
  const timelineRows = useMemo(() => {
    const averages = new Map(points.map((p) => [p.date, p.average]));
    return calendar.map((date) => ({ date, average: averages.get(date) }));
  }, [points, calendar]);
  const timeline: Omit<PriceHistoryTimelineProps, 'inset'> = {
    rows: timelineRows,
    selected,
    onChange: ({ from, to }) => setCustom({ from, to: to === lastDay ? today : to }),
  };
  const shownDays = useMemo(
    () => ({
      from: shownWindow.from > firstDay ? shownWindow.from : firstDay,
      to: shownWindow.to < lastDay ? shownWindow.to : lastDay,
    }),
    [shownWindow, firstDay, lastDay]
  );
  const daysOfStockLine = useMemo<DaysOfStockLine | null>(() => {
    if (!stockHub) return null;
    const open = openSeries.get(primaryRegionId);
    const readings = open?.stationId === stockHub.stationId ? stockReadings(open.series) : [];
    return {
      station: stockHub.stationLabel,
      region: stockHub.regionName,
      shown: stockShown,
      onShownChange: (shown) => void setStockShown(shown),
      loading: !open && !openMissing.has(primaryRegionId),
      series:
        readings.length === 0
          ? null
          : {
              from: readings[0]!.date,
              points: filterDateWindow(daysOfStock(readings, points), shownWindow),
            },
    };
  }, [
    stockHub,
    openSeries,
    openMissing,
    primaryRegionId,
    stockShown,
    setStockShown,
    points,
    shownWindow,
  ]);
  const series = usePriceHistorySeries((state) => state.value);
  const setSeries = usePriceHistorySeries((state) => state.setValue);
  useHydratedStore(usePriceHistorySeries);
  const openPrices = useMemo<RegionOpenSeries[]>(
    () =>
      [...openSeries.entries()]
        .map(([regionId, stored]) => ({
          regionId,
          station: TRADE_HUBS.find((hub) => hub.stationId === stored.stationId)?.stationLabel,
          points: filterDateWindow(openPricePoints(stored.series), shownWindow),
        }))
        .filter((o) => o.points.length > 0),
    [openSeries, shownWindow]
  );
  const primaryOpen = useMemo(
    () => openPrices.find((o) => o.regionId === primaryRegionId),
    [openPrices, primaryRegionId]
  );
  const openSummary = useMemo(
    () => (primaryOpen ? summarizeOpenPrices(primaryOpen.points) : null),
    [primaryOpen]
  );
  const regions = compare?.regions;
  const comparisons = useMemo<ComparedRegionSeries[]>(
    () =>
      compareIds.map((regionId, i) => {
        const state = comparedHistories[i] ?? { status: 'loading' };
        return {
          regionId,
          name: regionNameOf(regions, regionId),
          status: state.status,
          points: state.status === 'ready' ? filterDateWindow(state.points, shownWindow) : [],
        };
      }),
    [compareIds, comparedHistories, regions, shownWindow]
  );
  const filtered = useMemo(() => filterDateWindow(points, shownWindow), [points, shownWindow]);
  const summary = useMemo(
    () => summarizePriceHistory(filtered, orderCountWindowDays(shownWindow, points[0]!.date, now)),
    [filtered, points, shownWindow, now]
  );
  const filteredMovingAverage = useMemo(() => {
    const windowDays = movingAverageWindowDays(selected[1] - selected[0]);
    return filterDateWindow(movingAverage(points, windowDays), shownWindow);
  }, [points, selected, shownWindow]);

  const headline = useMemo(() => priceHeadline(filtered), [filtered]);

  const rangeOptions = PRICE_HISTORY_RANGES.map((r) => ({
    value: r,
    label: t(`market.priceHistory.range${r}`),
  }));

  return (
    <div className="@container">
      <div className="flex flex-col gap-2 px-1 pt-2 pb-2">
        {headline && (
          <p className="flex flex-wrap items-baseline gap-x-2 text-xs">
            <span className="text-text-dim">
              {filtered.at(-1)!.date === points.at(-1)!.date
                ? t('market.priceHistory.latest')
                : t('market.priceHistory.averageOn', {
                    date: formatDateWithYear(filtered.at(-1)!.date),
                  })}
            </span>
            <IskAmount
              value={headline.average}
              decimals={marketIskDecimals(headline.average)}
              className="text-xl font-semibold text-text tabular-nums"
            />
            {headline.change !== null && (
              <span
                className={cx(
                  'text-sm tabular-nums',
                  CHANGE_TONE[percentDirection(headline.change * 100)]
                )}
              >
                {custom || range === 'all'
                  ? t('market.priceHistory.changeBetween', {
                      change: formatSignedPercent(headline.change * 100),
                      from: formatDateWithYear(filtered[0]!.date),
                      to: formatDateWithYear(filtered.at(-1)!.date),
                    })
                  : t('market.priceHistory.change', {
                      change: formatSignedPercent(headline.change * 100),
                      range: t(`market.priceHistory.range${range}`),
                    })}
              </span>
            )}
          </p>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:flex sm:flex-wrap sm:gap-x-4">
          {summary ? (
            <>
              <Stat label={t('market.priceHistory.summaryHi')}>
                <IskAmount value={summary.hi} decimals={marketIskDecimals(summary.hi)} />
              </Stat>
              <Stat label={t('market.priceHistory.summaryLo')}>
                <IskAmount value={summary.lo} decimals={marketIskDecimals(summary.lo)} />
              </Stat>
              <Stat label={t('market.priceHistory.summaryMedian')}>
                <IskAmount value={summary.median} decimals={marketIskDecimals(summary.median)} />
              </Stat>
              {typeof openSummary?.buyMedian === 'number' && seriesShows(series, 'buy') && (
                <Stat label={t('market.priceHistory.summaryBuyMedian')}>
                  <IskAmount
                    value={openSummary.buyMedian}
                    decimals={marketIskDecimals(openSummary.buyMedian)}
                  />
                </Stat>
              )}
              {typeof openSummary?.sellMedian === 'number' && seriesShows(series, 'sell') && (
                <Stat label={t('market.priceHistory.summarySellMedian')}>
                  <IskAmount
                    value={openSummary.sellMedian}
                    decimals={marketIskDecimals(openSummary.sellMedian)}
                  />
                </Stat>
              )}
              <Stat label={t('market.priceHistory.summaryOrdersPerDay')}>
                <span className="tabular-nums">{formatMeanCount(summary.meanOrderCount)}</span>
              </Stat>
              <Stat
                label={t('market.priceHistory.summaryVolume')}
                className="col-span-2 sm:col-auto"
              >
                <span className="tabular-nums">{formatVolume(summary.totalVolume)}</span>
              </Stat>
            </>
          ) : (
            <span className="text-text-dim">{t('market.priceHistory.summaryNone')}</span>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2 stream:hidden @2xl:flex @2xl:items-center @2xl:justify-end">
          <SegmentedControl
            label={t('market.priceHistory.range')}
            options={rangeOptions}
            value={custom ? null : range}
            onChange={(next) => {
              setCustom(null);
              onRangeChange(next);
            }}
            uppercase={false}
            fill
            className="col-span-2 whitespace-nowrap @2xl:order-last @2xl:inline-flex @2xl:w-fit @2xl:shrink-0"
          />
          {compare && (
            <CompareRegionsPicker
              primaryRegionId={compare.picksPrimary ? 0 : primaryRegionId}
              selected={compare.picksPrimary ? [primaryRegionId, ...compareIds] : compareIds}
              required={compare.picksPrimary}
              onChange={compare.onChange}
              regions={compare.regions}
              className="w-full min-w-0 @2xl:w-auto"
            />
          )}
          <Select
            value={series}
            onValueChange={(value) => void setSeries(value as PriceSeriesChoice)}
          >
            <SelectTrigger
              size="md"
              aria-label={t('market.priceHistory.series')}
              className={cx('w-full min-w-0 @2xl:w-32', !compare && 'col-span-2')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRICE_SERIES_CHOICES.map((choice) => (
                <SelectItem key={choice} value={choice}>
                  {seriesChoiceLabel(t, choice)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <Suspense fallback={<ChartFallback label={t('common.loading')} />}>
        <LazyPriceHistoryChart
          points={filtered}
          itemName={itemName}
          movingAverage={filteredMovingAverage}
          comparisons={comparisons}
          primaryRegionName={regions ? regionNameOf(regions, primaryRegionId) : undefined}
          primaryRegionId={primaryRegionId}
          openPrices={openPrices}
          series={series}
          openMissing={openMissing}
          destroyed={destroyed}
          daysOfStock={daysOfStockLine}
          timeline={timeline}
          shownDays={shownDays}
        />
      </Suspense>
    </div>
  );
}
