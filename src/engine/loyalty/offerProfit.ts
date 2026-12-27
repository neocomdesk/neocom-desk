import { brokerFee, salesTax } from '@/engine/industry/fees';
import { SKILL_IDS } from '@/engine/industry/types';
import type { SkillLevels } from '@/engine/industry/types';
import type { LiquidationBasis } from '@/engine/industry/ownedStockSale';
import type { ResolvedStandings } from '@/engine/market/standings';

export interface LoyaltyOfferProfitInput {
  iskCost: number;
  lpCost: number;
  requiredItemsCost: number | null;
  revenue: number | null;
  buildCost: number;
  playerLp: number | null;
  liquidationBasis: LiquidationBasis;
  skills: SkillLevels;
  standing?: ResolvedStandings;
}

export interface LoyaltyOfferProfit {
  revenue: number | null;
  salesTax: number | null;
  brokerFee: number | null;
  netRevenue: number | null;
  profit: number | null;
  iskPerLp: number | null;
  affordableLp: boolean | null;
}

function saleFees(
  revenue: number,
  basis: LoyaltyOfferProfitInput['liquidationBasis'],
  skills: LoyaltyOfferProfitInput['skills'],
  standing: LoyaltyOfferProfitInput['standing']
): { tax: number; broker: number } {
  const tax = salesTax(revenue, skills[SKILL_IDS.accounting] ?? 0, standing?.feeDiscountFactor);
  const broker =
    basis === 'order'
      ? brokerFee(
          revenue,
          skills[SKILL_IDS.brokerRelations] ?? 0,
          standing?.factionStanding,
          standing?.corpStanding,
          standing?.safetyTaxPct,
          standing?.feeDiscountFactor
        )
      : 0;
  return { tax, broker };
}

export function netProceeds(...args: Parameters<typeof saleFees>): number {
  const { tax, broker } = saleFees(...args);
  return args[0] - tax - broker;
}

export function loyaltyOfferProfit(input: LoyaltyOfferProfitInput): LoyaltyOfferProfit {
  const {
    iskCost,
    lpCost,
    requiredItemsCost,
    revenue,
    buildCost,
    playerLp,
    liquidationBasis,
    skills,
    standing,
  } = input;

  const fees = revenue === null ? null : saleFees(revenue, liquidationBasis, skills, standing);
  const tax = fees?.tax ?? null;
  const broker = fees?.broker ?? null;
  const netRevenue = fees === null || revenue === null ? null : revenue - fees.tax - fees.broker;

  const profit =
    netRevenue === null || requiredItemsCost === null
      ? null
      : netRevenue - iskCost - requiredItemsCost - buildCost;

  const iskPerLp = profit === null || lpCost <= 0 ? null : profit / lpCost;

  return {
    revenue,
    salesTax: tax,
    brokerFee: broker,
    netRevenue,
    profit,
    iskPerLp,
    affordableLp: playerLp === null ? null : playerLp >= lpCost,
  };
}

export function rankByIskPerLp<T>(rows: readonly T[], iskPerLp: (row: T) => number | null): T[] {
  return [...rows].sort((a, b) => {
    const av = iskPerLp(a);
    const bv = iskPerLp(b);
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return bv - av;
  });
}
