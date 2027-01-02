import type { DaysOfStockPoint } from '@/engine/market/daysOfStock';
import type { MovingAveragePoint } from '@/engine/market/priceHistory';
import type { OpenPriceSide } from '@/engine/market/priceHistoryOpen';

export interface OpenLine {
  regionId: number;
  label: string | undefined;
  region: { color: string; dash: string | undefined };
  primary: boolean;
}

export const SIDES: readonly OpenPriceSide[] = ['buy', 'sell'];

export const BAND_FILL_OPACITY = 0.14;

export const STOCK_KEY = 'daysOfStock';

export const STOCK_STROKE = { color: 'var(--color-text)', dash: '8 4', width: 1.5 };

export const openKey = (regionId: number, side: OpenPriceSide) => `${side}-${regionId}`;

export const regionKey = (regionId: number) => `region-${regionId}`;

export function averageLabel(
  t: (key: string, options?: Record<string, unknown>) => string,
  region?: string
) {
  return region
    ? t('market.priceHistory.regionAverage', { region })
    : t('market.priceHistory.average');
}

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
