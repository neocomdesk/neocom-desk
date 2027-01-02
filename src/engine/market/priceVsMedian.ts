import { isPriceDrop, isPriceSpike } from '../../../functions/src/priceZoneRule';

export {
  isPriceDrop,
  isPriceSpike,
  latestTradedAverage,
  pricePosition,
  priceVsMedianPct,
  PRICE_SPIKE_PCT,
  tradedDaysInWindow,
  VS_MEDIAN_MAX_LATEST_AGE_DAYS,
  VS_MEDIAN_MIN_TRADED_DAYS,
  VS_MEDIAN_WINDOW_DAYS,
  type PricePosition,
} from '../../../functions/src/priceZoneRule';

export function isPriceFlagged(pct: number | null | undefined): pct is number {
  return pct != null && (isPriceSpike(pct) || isPriceDrop(pct));
}
