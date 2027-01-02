import { withoutOwned } from '@/engine/industry/jobRecords';
import { jobCostKey, type JobCost, type JobToPrice } from './jobCost';
import { useCallback, useEffect, useMemo } from 'react';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { loadCharacterModifiers } from '@/features/character/characterModifiers';
import { useAsyncLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadPi } from '@/sde/loadSde';
import type { BlueprintCatalog } from './blueprintCatalog';
import { useBuildPlanPricingInputs } from './buildPlanPricingInputs';
import { loadCharacterBlueprints } from './data';
import { shoppingListMaterials } from './subBuildPlan';
import { useComparedBuildResults, type ComparedBuildRow } from './useComparedBuildResults';

const loadPlanetary = () => loadPi().catch(() => null);

function jobCostOf({ result }: ComparedBuildRow, reliable: boolean): JobCost {
  return {
    materialCost: result?.materialCost ?? null,
    reliable,
    materials: result
      ? shoppingListMaterials(result.materials).map(({ typeID, quantity, unitPrice }) => ({
          typeID,
          quantity,
          unitPrice,
        }))
      : [],
  };
}

export function JobCostPricer({
  jobs,
  catalog,
  onPriced,
}: {
  jobs: readonly JobToPrice[];
  catalog: BlueprintCatalog;
  onPriced: (costs: ReadonlyMap<string, JobCost>) => void;
}) {
  const byPilot = useMemo(
    () =>
      [...new Set(jobs.map((job) => job.plan.characterId))].map((characterId) => ({
        characterId,
        jobs: jobs.filter((job) => job.plan.characterId === characterId),
      })),
    [jobs]
  );
  return byPilot.map((pilot) => (
    <PilotPricer
      key={pilot.characterId}
      characterId={pilot.characterId}
      jobs={pilot.jobs}
      catalog={catalog}
      onPriced={onPriced}
    />
  ));
}

function PilotPricer({
  characterId,
  jobs,
  catalog,
  onPriced,
}: {
  characterId: number;
  jobs: readonly JobToPrice[];
  catalog: BlueprintCatalog;
  onPriced: (costs: ReadonlyMap<string, JobCost>) => void;
}) {
  const loadPilot = useCallback(async () => {
    const [owned, modifiers] = await Promise.allSettled([
      loadCharacterBlueprints(characterId),
      loadCharacterModifiers(characterId, Date.now(), {
        skipQueueWithoutScope: true,
        levels: 'effective',
      }),
    ]);
    return {
      ownedBlueprints: owned.status === 'fulfilled' ? (owned.value.cached?.data ?? []) : [],
      modifiers: modifiers.status === 'fulfilled' ? modifiers.value : NO_CHARACTER_MODIFIERS,
      reliable: owned.status === 'fulfilled' && modifiers.status === 'fulfilled',
    };
  }, [characterId]);
  const pilot = useKeyedLoad(String(characterId), loadPilot).data;
  const planetary = useAsyncLoad(loadPlanetary);
  const pricingInputs = useBuildPlanPricingInputs(characterId);
  const ready = pilot !== undefined && planetary.data !== undefined;

  const plans = useMemo(
    () =>
      ready
        ? jobs.map((job) => ({
            ...job.plan,
            id: jobCostKey(job),
            runs: job.runs,
            materialSourcing: withoutOwned(job.plan.materialSourcing),
          }))
        : [],
    [ready, jobs]
  );
  const rows = useComparedBuildResults({
    plans,
    catalog,
    pi: planetary.data ?? null,
    ownedBlueprints: pilot?.ownedBlueprints ?? NO_BLUEPRINTS,
    modifiers: pilot?.modifiers ?? NO_CHARACTER_MODIFIERS,
    pricingInputs,
  });

  const priced = JSON.stringify(
    rows
      .filter((row) => !row.loading && !row.refreshing)
      .map((row) => [row.planId, jobCostOf(row, pilot?.reliable ?? false)])
  );
  useEffect(() => {
    const entries = JSON.parse(priced) as [string, JobCost][];
    if (entries.length > 0) onPriced(new Map(entries));
  }, [priced, onPriced]);

  return null;
}

const NO_BLUEPRINTS: never[] = [];
