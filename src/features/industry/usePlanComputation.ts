import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { BuildPlanRecord } from '@/db';
import type { CharacterModifiers } from '@/engine/industry/characterModifiers';
import { industryActivityOf } from '@/engine/industry/types';
import type { CharacterBlueprint } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { toIndustryBlueprint, type BlueprintCatalog } from './blueprintCatalog';
import type { BuildPlanPricingInputs } from './buildPlanPricingInputs';
import { planLocations } from './planLocations';
import { usePlanFacilityContexts } from './usePlanFacilityContexts';
import { usePlanPricing } from './usePlanPricing';
import { usePlanResolution } from './usePlanResolution';

export interface PlanComputationInput {
  plan: BuildPlanRecord;
  catalog: BlueprintCatalog;
  pi: PiData | null;
  pricingInputs: BuildPlanPricingInputs;
  ownedBlueprints: readonly CharacterBlueprint[];
  modifiers: CharacterModifiers;
  refreshTick: number;
  jobRuns?: number | null;
}

export function usePlanComputation({
  plan,
  catalog,
  pi,
  pricingInputs,
  ownedBlueprints,
  modifiers,
  refreshTick,
  jobRuns,
}: PlanComputationInput) {
  const { t } = useTranslation();
  const entry = catalog.byBlueprintTypeID.get(plan.blueprintTypeID) ?? null;
  const blueprint = useMemo(() => (entry ? toIndustryBlueprint(entry.blueprint) : null), [entry]);
  const activity = blueprint ? industryActivityOf(blueprint) : 'manufacturing';
  const includeReactions = plan.includeReactions ?? false;
  const contexts = usePlanFacilityContexts(plan, activity, includeReactions);
  const pricing = usePlanPricing(plan, blueprint, catalog, pi, pricingInputs);
  const productTypeID = entry?.productTypeID ?? null;
  const locations = planLocations(plan, pricing.hub.systemName, t);
  const resolution = usePlanResolution({
    plan,
    catalog,
    pi,
    activity,
    ownedBlueprints,
    modifiers,
    pricing,
    productTypeID,
    craftScopeList: contexts.craftScopeList,
    buildSystemId: locations.buildSystem?.id,
    reactionBuildSystemId: locations.reactionBuildSystem?.id,
    refreshTick,
    jobRuns,
  });
  return {
    entry,
    blueprint,
    activity,
    includeReactions,
    productTypeID,
    pricing,
    resolution,
    ...contexts,
    ...locations,
  };
}
