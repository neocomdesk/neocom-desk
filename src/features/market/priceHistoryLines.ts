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
