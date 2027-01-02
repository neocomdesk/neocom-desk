import type { DaysOfStockPoint } from '@/engine/market/daysOfStock';
import type { MarketHistoryPoint } from '@/engine/market/priceHistory';
import type { OpenPriceSide } from '@/engine/market/priceHistoryOpen';

export interface ChartRow extends Partial<Omit<MarketHistoryPoint, 'date'>> {
  date: string;
  dateLabel: string;
  range: [number, number] | undefined;
  movingAverage: number | undefined;
  comparison: Readonly<Record<number, number>>;
  buy: Readonly<Record<number, number>>;
  sell: Readonly<Record<number, number>>;
  destroyed: number | undefined;
  daysOfStock?: DaysOfStockPoint;
}

export interface PlottedPrices {
  range: boolean;
  average: boolean;
  movingAverage: boolean;
  comparisonIds: readonly number[];
  open: readonly { regionId: number; side: OpenPriceSide }[];
}

const OUTLIER_SHARE = 0.05;
const OUTLIER_REACH = 0.25;

const present = (values: (number | undefined)[]) =>
  values.filter((value): value is number => value !== undefined);

function bulkEdge(sortedFromEdge: readonly number[]): number {
  return sortedFromEdge[Math.floor((sortedFromEdge.length - 1) * OUTLIER_SHARE)]!;
}

export function chartPriceDomain(
  rows: readonly ChartRow[],
  plotted: PlottedPrices
): [number, number] {
  const lines = present(
    rows.flatMap((row) => [
      ...(plotted.average ? [row.average] : []),
      ...(plotted.movingAverage ? [row.movingAverage] : []),
      ...plotted.comparisonIds.map((id) => row.comparison[id]),
      ...plotted.open.map(({ regionId, side }) => row[side][regionId]),
    ])
  );
  const lows = present(plotted.range ? rows.map((row) => row.lowest) : []).sort((a, b) => a - b);
  const highs = present(plotted.range ? rows.map((row) => row.highest) : []).sort((a, b) => b - a);
  let lo = Math.min(...lines, ...(lows.length ? [bulkEdge(lows)] : []));
  let hi = Math.max(...lines, ...(highs.length ? [bulkEdge(highs)] : []));
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  const reach = Math.max((hi - lo) * OUTLIER_REACH, Math.abs(lo) * 0.02);
  if (lows.length && lows[0]! >= lo - reach) lo = Math.min(lo, lows[0]!);
  if (highs.length && highs[0]! <= hi + reach) hi = Math.max(hi, highs[0]!);
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.05 || 1;
    return [lo - pad, hi + pad];
  }
  return [lo, hi];
}
