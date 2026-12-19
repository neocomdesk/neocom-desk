import { useMemo, type ReactElement } from 'react';
import type { BuildPlanRecord } from '@/db';
import type { CharacterModifiers } from '@/engine/industry/characterModifiers';
import type { CharacterBlueprint } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { toIndustryBlueprint, type BlueprintCatalog } from './blueprintCatalog';
import type { BuildPlanPricingInputs } from './buildPlanPricingInputs';
import { planLocations } from './planLocations';
import { industryActivityOf } from '@/engine/industry/types';
import { usePlanFacilityContexts } from './usePlanFacilityContexts';
import { usePlanPricing } from './usePlanPricing';
import { usePlanResolution } from './usePlanResolution';
import { useTranslation } from 'react-i18next';
import type { OriginalBreakEvenInput } from '@/engine/industry/originalBreakEven';
import { planVerdictOf } from './planPricing/planVerdict';
import { useProfitBasis } from './profitBasisSetting';

export interface FedPlanProfitProps {
  plan: BuildPlanRecord;
  catalog: BlueprintCatalog;
  pi: PiData | null;
  pricingInputs: BuildPlanPricingInputs;
  ownedBlueprints: readonly CharacterBlueprint[];
  modifiers: CharacterModifiers;
  children: (build: OriginalBreakEvenInput['build']) => ReactElement;
}

export function FedPlanProfit({
  plan,
  catalog,
  pi,
  pricingInputs,
  ownedBlueprints,
  modifiers,
  children,
}: FedPlanProfitProps) {
  const { t } = useTranslation();
  const entry = catalog.byBlueprintTypeID.get(plan.blueprintTypeID) ?? null;
  const blueprint = useMemo(() => (entry ? toIndustryBlueprint(entry.blueprint) : null), [entry]);
  const activity = blueprint ? industryActivityOf(blueprint) : 'manufacturing';
  const { craftScopeList } = usePlanFacilityContexts(
    plan,
    activity,
    plan.includeReactions ?? false
  );
  const pricing = usePlanPricing(plan, blueprint, catalog, pi, pricingInputs);
  const { buildSystem, reactionBuildSystem } = planLocations(plan, pricing.hub.systemName, t);
  const profitBasis = useProfitBasis((state) => state.value);
  const { resolved, snapshot, ownedSale, pricesReady } = usePlanResolution({
    plan,
    catalog,
    pi,
    activity,
    ownedBlueprints,
    modifiers,
    pricing,
    productTypeID: entry?.productTypeID ?? null,
    craftScopeList,
    buildSystemId: buildSystem?.id,
    reactionBuildSystemId: reactionBuildSystem?.id,
    refreshTick: 0,
  });
  const productTypeID = entry?.productTypeID ?? null;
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
