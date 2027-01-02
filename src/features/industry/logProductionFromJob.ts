import type { BuildPlanRecord } from '@/db';
import { loadBlueprintCatalog } from './blueprintCatalog';
import { loadNewPlanHubInputs, mostRecentlyUpdatedPlan, newBuildPlan } from './newBuildPlan';
import { createBuildPlans, loadManufacturingPlans } from './buildPlanStore';
import { loadActivityFacilityDefaults } from './facilityDefaults';
import type { ActiveJob } from './jobs';
import { isManufacturingPlan } from './inventionPlan';

export function matchesProductionJob(
  plan: BuildPlanRecord,
  job: Pick<ActiveJob, 'blueprint_type_id'>
): boolean {
  return isManufacturingPlan(plan) && plan.blueprintTypeID === job.blueprint_type_id;
}

export async function createBuildPlanForJob(
  characterId: number,
  job: Pick<ActiveJob, 'blueprint_type_id'>
): Promise<string | null> {
  const catalog = await loadBlueprintCatalog();
  const entry = catalog.byBlueprintTypeID.get(job.blueprint_type_id);
  if (!entry) return null;
  const existing = await loadManufacturingPlans(characterId);
  await loadNewPlanHubInputs();
  const plan = newBuildPlan(
    characterId,
    entry,
    null,
    mostRecentlyUpdatedPlan(existing),
    await loadActivityFacilityDefaults()
  );
  await createBuildPlans([plan]);
  return plan.id;
}
