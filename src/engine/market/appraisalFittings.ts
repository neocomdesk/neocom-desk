import { fittingItemCounts } from '@/engine/fittings/fittingExport';
import type { Fitting } from '@/engine/fittings/types';

export function parseHullCount(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const count = Number(text);
  return Number.isSafeInteger(count) ? count : null;
}

export function fittingDemand(
  fits: readonly { fitting: Fitting; hulls: number }[]
): Map<number, number> | null {
  const demand = new Map<number, number>();
  for (const { fitting, hulls } of fits) {
    if (hulls === 0) continue;
    for (const [typeId, quantity] of fittingItemCounts({ ...fitting, implantSet: undefined })) {
      const total = (demand.get(typeId) ?? 0) + quantity * hulls;
      if (!Number.isSafeInteger(quantity * hulls) || !Number.isSafeInteger(total)) return null;
      demand.set(typeId, total);
    }
  }
  return demand;
}

export function fittingShoppingText(
  demand: ReadonlyMap<number, number>,
  nameFor: (typeId: number) => string
): string {
  return [...demand].map(([typeId, quantity]) => `${nameFor(typeId)}\t${quantity}`).join('\n');
}

export interface BuyEstimate {
  types: number;
  total: number;
  unpriced: number;
}

export function buyEstimate(
  rows: readonly { quantity: number; need?: number; sellEach: number | null }[]
): BuyEstimate {
  const estimate = { types: 0, total: 0, unpriced: 0 };
  for (const row of rows) {
    const need = row.need ?? row.quantity;
    if (need <= 0) continue;
    estimate.types += 1;
    if (row.sellEach === null) estimate.unpriced += 1;
    else estimate.total += row.sellEach * need;
  }
  return estimate;
}
