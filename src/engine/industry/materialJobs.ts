import { productionOutput, type StockJobInput } from '../stockTargets/inJobs';
import type { OwnedStockScope } from './types';

export interface MaterialJob extends StockJobInput {
  characterId: number;
}

export interface MaterialJobOutput {
  units: (typeID: number, otherScope?: OwnedStockScope) => number;
  elsewhere: number;
  available: boolean;
}

function matches(job: MaterialJob, scope?: OwnedStockScope) {
  return (
    !scope ||
    scope.mode === 'everywhere' ||
    scope.locations.some(
      (location) =>
        location.corporationId === undefined &&
        location.characterId === job.characterId &&
        location.locationId === job.outputLocationId
    )
  );
}

export function materialJobs(
  jobs: readonly MaterialJob[] | undefined,
  typeIds: readonly number[],
  scope?: OwnedStockScope,
  alreadyPlanned?: ReadonlyMap<number, number>
): MaterialJobOutput {
  const { output, elsewhere } = productionOutput(jobs ?? [], typeIds, (job) => matches(job, scope));
  const byType = new Map<number, typeof output>();
  for (const entry of output) {
    byType.set(entry.typeID, [...(byType.get(entry.typeID) ?? []), entry]);
  }
  function units(typeID: number, otherScope?: OwnedStockScope) {
    const total = (byType.get(typeID) ?? []).reduce(
      (sum, entry) => sum + (matches(entry.job, otherScope) ? entry.units : 0),
      0
    );
    return Math.max(0, total - (alreadyPlanned?.get(typeID) ?? 0));
  }
  return { units, elsewhere, available: [...byType.keys()].some((typeID) => units(typeID) > 0) };
}
