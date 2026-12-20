import type { ReactElement } from 'react';
import type { OriginalBreakEvenInput } from '@/engine/industry/originalBreakEven';
import { planVerdictOf } from './planPricing/planVerdict';
import { useProfitBasis } from './profitBasisSetting';
import { usePlanComputation, type PlanComputationInput } from './usePlanComputation';

export type FedPlanProfitProps = Omit<PlanComputationInput, 'refreshTick'> & {
  children: (build: OriginalBreakEvenInput['build']) => ReactElement;
};

export function FedPlanProfit({ children, ...input }: FedPlanProfitProps) {
  const profitBasis = useProfitBasis((state) => state.value);
  const { blueprint, productTypeID, pricing, resolution } = usePlanComputation({
    ...input,
    refreshTick: 0,
  });
  const { resolved, snapshot, ownedSale, pricesReady } = resolution;
  const { plan, modifiers } = input;
  const perRun = blueprint?.products[0]?.quantity;
  const { figures } = planVerdictOf(resolved, {
    snapshot,
    productTypeID,
    productQuantity: perRun === undefined ? null : perRun * plan.runs,
    profitBasis,
    modifiers,
    standing: pricing.standing,
    ownedSale,
  });
  const result = resolved.result;
  if (!snapshot || !pricesReady || !result || figures?.profit == null) return children(null);
  const blueprintCost = result.materials
    .filter((line) => line.typeID === plan.blueprintTypeID && line.acquisitionTier)
    .reduce((total, line) => total + line.lineCost, 0);
  return children({ profit: figures.profit, blueprintCost, runs: plan.runs });
}
