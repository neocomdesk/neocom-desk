import { brokerFeePct, salesTaxPct } from '@/engine/industry/fees';
import type { ResolvedStandings } from '@/engine/market/standings';

export function planFeeRates(context: {
  accountingLevel: number;
  brokerRelationsLevel: number;
  standing?: ResolvedStandings;
}) {
  const { accountingLevel, brokerRelationsLevel, standing } = context;
  const taxPct = salesTaxPct(accountingLevel, standing?.feeDiscountFactor);
  const brokerPct = brokerFeePct(
    brokerRelationsLevel,
    standing?.factionStanding,
    standing?.corpStanding,
    standing?.safetyTaxPct,
    standing?.feeDiscountFactor
  );
  return { taxPct, brokerPct, totalPct: taxPct + brokerPct };
}
