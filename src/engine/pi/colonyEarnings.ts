import type { PiData } from '@/sde/types';
import { CUSTOMS_TAXABLE_VALUE, IMPORT_TAXABLE_FRACTION, isP0, piTier } from './chain';
import type { PiTier } from './types';

export interface ColonyEarningsOptions {
  saleableOutputPerHour: ReadonlyMap<number, number>;
  prices: Readonly<Record<number, number>>;
  revenuePrices?: Readonly<Record<number, number>>;
  taxRate: number;
  salesTaxPct: number;
}

export interface ColonyEarnings {
  iskPerHour: number | null;
  unpriced: number[];
}

interface InputCostOptions extends Omit<ColonyEarningsOptions, 'saleableOutputPerHour'> {
  drawPerHour: ReadonlyMap<number, number>;
  ownPerHour: ReadonlyMap<number, number>;
}

function tierOf(typeId: number, pi: PiData): PiTier | null {
  if (isP0(typeId, pi)) return 0;
  if (!pi.schematics[String(typeId)]) return null;
  try {
    return piTier(typeId, pi);
  } catch {
    return null;
  }
}

export function colonyEarnings(opts: ColonyEarningsOptions, pi: PiData): ColonyEarnings {
  const { saleableOutputPerHour, prices, taxRate, salesTaxPct } = opts;
  const revenueBook = opts.revenuePrices ?? prices;

  const unpriced: number[] = [];
  let total = 0;
  let havePriced = false;

  for (const [typeId, unitsPerHour] of saleableOutputPerHour) {
    if (!Number.isFinite(unitsPerHour) || unitsPerHour <= 0) continue;

    const price = revenueBook[typeId];
    if (price == null || !Number.isFinite(price)) {
      unpriced.push(typeId);
      continue;
    }

    const tier = tierOf(typeId, pi);
    if (tier === null) {
      unpriced.push(typeId);
      continue;
    }

    const netPrice = price * (1 - salesTaxPct / 100);
    const marginPerUnit = netPrice - taxRate * CUSTOMS_TAXABLE_VALUE[tier];
    total += unitsPerHour * marginPerUnit;
    havePriced = true;
  }

  return { iskPerHour: havePriced ? total : null, unpriced };
}

export function inputCosts(
  opts: InputCostOptions,
  pi: PiData
): { iskPerHour: number; unpriced: number[] } {
  const { drawPerHour, ownPerHour, prices, taxRate, salesTaxPct } = opts;
  const saleBook = opts.revenuePrices ?? prices;
  const unpriced: number[] = [];
  let iskPerHour = 0;
  for (const [typeId, unitsPerHour] of drawPerHour) {
    const own = Math.min(unitsPerHour, ownPerHour.get(typeId) ?? 0);
    const bought = unitsPerHour - own;
    const tier = tierOf(typeId, pi);
    const ownCost = own > 0 ? own * saleBook[typeId] * (1 - salesTaxPct / 100) : 0;
    const boughtCost = bought > 0 ? bought * prices[typeId] : 0;
    const cost = ownCost + boughtCost;
    if (tier === null || !Number.isFinite(cost)) {
      unpriced.push(typeId);
      continue;
    }
    const customs = taxRate * CUSTOMS_TAXABLE_VALUE[tier] * IMPORT_TAXABLE_FRACTION;
    iskPerHour += cost + unitsPerHour * customs;
  }
  return { iskPerHour, unpriced };
}
