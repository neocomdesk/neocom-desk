import { priceVsMedianPct } from '@/engine/market/priceVsMedian';
import { EsiError } from '@/esi/errors';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { loadPriceHistory } from './priceHistory';

export const DAILY_HISTORY_STALE_MS = DAY_MS - MINUTE_MS;

export async function readPriceVsMedian(
  regionId: number,
  typeId: number,
  nowMs = Date.now(),
  staleAfterMs?: number
): Promise<number | null | 'failed'> {
  try {
    const { points } = await loadPriceHistory(regionId, typeId, { staleAfterMs });
    return priceVsMedianPct(points, nowMs);
  } catch (error) {
    return error instanceof EsiError && error.status === 400 ? null : 'failed';
  }
}

export async function loadPriceVsMedian(
  regionId: number,
  typeId: number,
  nowMs = Date.now(),
  staleAfterMs?: number
): Promise<number | null> {
  const read = await readPriceVsMedian(regionId, typeId, nowMs, staleAfterMs);
  return read === 'failed' ? null : read;
}
