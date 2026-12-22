import { outbidPrice, roundPriceUp, undercutPrice } from '@/engine/market/priceTick';
import type { ResolvedStandings } from '@/engine/market/standings';
import { breakEvenPriceAtRate, brokerFee, brokerFeePct, salesTax, salesTaxPct } from './fees';

export interface MinListingPriceInput {
  totalCost: number | null;
  quantity: number;
  targetMarginPct: number;
  accountingLevel: number;
  brokerRelationsLevel: number;
  standing?: ResolvedStandings;
}

export type MinListingPriceFailure = 'missingCosts' | 'noOutput' | 'invalidTarget' | 'unreachable';

export type MinListingPrice =
  { ok: true; price: number; marginPct: number } | { ok: false; reason: MinListingPriceFailure };

const MAX_REVENUE_ISK = 1e15;

export function minListingPrice({
  totalCost,
  quantity,
  targetMarginPct,
  accountingLevel,
  brokerRelationsLevel,
  standing,
}: MinListingPriceInput): MinListingPrice {
  const fail = (reason: MinListingPriceFailure) => ({ ok: false, reason }) as const;
  if (!(targetMarginPct >= 0 && targetMarginPct < 100)) return fail('invalidTarget');
  if (totalCost === null) return fail('missingCosts');
  if (!(quantity > 0)) return fail('noOutput');

  const { factionStanding, corpStanding, safetyTaxPct = 0, feeDiscountFactor } = standing ?? {};
  const deductedPct =
    salesTaxPct(accountingLevel, feeDiscountFactor) + targetMarginPct + safetyTaxPct;
  const brokerPct = brokerFeePct(
    brokerRelationsLevel,
    factionStanding,
    corpStanding,
    0,
    feeDiscountFactor
  );
  if (deductedPct + brokerPct >= 100) return fail('unreachable');
  const unrounded = breakEvenPriceAtRate(totalCost, quantity, deductedPct, brokerPct);
  if (unrounded === null || !(unrounded * quantity <= MAX_REVENUE_ISK)) return fail('unreachable');

  const marginAt = (price: number): number => {
    const gross = price * quantity;
    const tax = salesTax(gross, accountingLevel, feeDiscountFactor);
    const broker = brokerFee(
      gross,
      brokerRelationsLevel,
      factionStanding,
      corpStanding,
      safetyTaxPct,
      feeDiscountFactor
    );
    return ((gross - tax - broker - totalCost) / gross) * 100;
  };
  const meets = (price: number) => marginAt(price) >= targetMarginPct;

  let price = roundPriceUp(unrounded);
  while (price !== null && !meets(price)) price = outbidPrice(price);
  if (price === null) return fail('unreachable');
  for (let lower = undercutPrice(price); lower !== null && meets(lower);) {
    price = lower;
    lower = undercutPrice(price);
  }
  return { ok: true, price, marginPct: marginAt(price) };
}
