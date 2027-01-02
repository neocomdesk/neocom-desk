import type { OrderFeeContext } from '@/engine/market/orderFees';
import type { MarketHistoryPoint } from '@/engine/market/priceHistory';
import { extractableSp, extractionNet, SP_EXTRACTION_CHUNK_SP } from './spExtraction';

export const FARM_MONTH_DAYS = 30;

export const DEFAULT_TRAINING_SLOT_PLEX = 350;

export function monthlyExtractions(totalSp: number, spPerHour: number): number {
  const trained = spPerHour * 24 * FARM_MONTH_DAYS;
  return (extractableSp(totalSp + trained) - extractableSp(totalSp)) / SP_EXTRACTION_CHUNK_SP;
}

export interface FarmMonthInput {
  extractions: number | null;
  net: number | null;
  extractorPrice: number | null;
  plexPrice: number | null;
  plexCost: number;
}

export interface FarmMonth {
  revenue: number | null;
  extractorCost: number | null;
  plexIsk: number | null;
  profit: number | null;
  breakEvenPlex: number | null;
}

export function farmMonth({
  extractions,
  net,
  extractorPrice,
  plexPrice,
  plexCost,
}: FarmMonthInput): FarmMonth {
  const priced = extractions !== null && net !== null && extractorPrice !== null;
  const plexIsk = plexPrice === null ? null : plexCost * plexPrice;
  const gross = priced ? extractions * net : null;
  return {
    revenue: priced ? extractions * (net + extractorPrice) : null,
    extractorCost:
      extractions === null || extractorPrice === null ? null : extractions * extractorPrice,
    plexIsk,
    profit: gross === null || plexIsk === null ? null : gross - plexIsk,
    breakEvenPlex: gross === null || gross <= 0 ? null : gross / plexCost,
  };
}

export function extractionProfitHistory(
  injector: readonly MarketHistoryPoint[],
  extractor: readonly MarketHistoryPoint[],
  fees: OrderFeeContext
): MarketHistoryPoint[] {
  const extractorByDate = new Map(extractor.map((point) => [point.date, point.average]));
  return injector.flatMap((point) => {
    const net = extractionNet(point.average, extractorByDate.get(point.date) ?? null, fees);
    return net === null ? [] : [{ ...point, average: net }];
  });
}
