import { priceVsMedianPct } from '@/engine/market/priceVsMedian';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { loadPriceHistory } from './priceHistory';

export const DAILY_HISTORY_STALE_MS = DAY_MS - MINUTE_MS;

export async function loadPriceVsMedian(
  regionId: number,
  typeId: number,
  nowMs = Date.now(),
  staleAfterMs?: number
): Promise<number | null> {
  try {
    const { points } = await loadPriceHistory(regionId, typeId, { staleAfterMs });
    return priceVsMedianPct(points, nowMs);
  } catch {
    return null;
  }
}
