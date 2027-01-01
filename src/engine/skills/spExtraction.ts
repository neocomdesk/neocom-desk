import { orderFees, type OrderFeeContext } from '@/engine/market/orderFees';

export const SP_EXTRACTION_FLOOR_SP = 5_000_000;

export const SP_EXTRACTION_CHUNK_SP = 500_000;

export function extractableSp(totalSp: number): number {
  return Math.max(0, totalSp - SP_EXTRACTION_FLOOR_SP);
}

export function isSpExtractionReady(totalSp: number, thresholdSp: number): boolean {
  return extractableSp(totalSp) >= thresholdSp;
}

export function extractorCount(totalSp: number): number {
  return Math.floor(extractableSp(totalSp) / SP_EXTRACTION_CHUNK_SP);
}

export const LARGE_SKILL_INJECTOR_TYPE_ID = 40520;

export const SKILL_EXTRACTOR_TYPE_ID = 40519;

export function extractionNet(
  injectorSell: number | null,
  extractorSell: number | null,
  fees: OrderFeeContext
): number | null {
  if (injectorSell === null || extractorSell === null) return null;
  const injectorOrder = { price: injectorSell, is_buy_order: false };
  return orderFees(injectorOrder, fees).finalPrice - extractorSell;
}

export function readyExtractionTotals(
  lots: readonly { net: number | null; count: number }[]
): { total: number; low: number; high: number } | null {
  const priced = lots.flatMap(({ net, count }) => (net === null ? [] : [{ net, count }]));
  if (priced.length === 0 || priced.length < lots.length) return null;
  return {
    total: priced.reduce((sum, { net, count }) => sum + net * count, 0),
    low: Math.min(...priced.map(({ net }) => net)),
    high: Math.max(...priced.map(({ net }) => net)),
  };
}

export function extractionTotalIsk(totalSp: number, net: number | null): number | null {
  return net === null ? null : net * extractorCount(totalSp);
}
