import type { CommittedSupply } from '@/engine/pi/committedSupply';
import { sellBooks, type SellBooks } from '@/engine/pi/planAdvice';
import { cadenceHours } from '../cadenceHours';
import { plannerColonies, type PlannerColonyRow } from '../goalPlannerModel';
import { ownSupply, supplyColony, type SupplyColony } from '../ownSupply';
import type { BuiltColonyAdvice } from '../systemPlanetModel';
import type { PlanAdviceInput } from './types';

export type BuiltRow = PlannerColonyRow & { advice: BuiltColonyAdvice };

export interface AdviceBase {
  rows: PlannerColonyRow[];
  built: BuiltRow[];
  books: SellBooks;
  restartHours: number;
  haulHours: number;
  supply: SupplyColony[];
  restartedSupply: CommittedSupply;
}

export function oncePerInput<T>(
  work: (input: PlanAdviceInput) => T
): (input: PlanAdviceInput) => T {
  const known = new WeakMap<PlanAdviceInput, { value: T }>();
  return (input) => {
    let hit = known.get(input);
    if (!hit) {
      hit = { value: work(input) };
      known.set(input, hit);
    }
    return hit.value;
  };
}

export const adviceBase = oncePerInput((input): AdviceBase => {
  const { snapshot } = input;
  const rows = plannerColonies(snapshot, { ...input.prefs, disabled: new Set() });
  const built = rows.filter((row): row is BuiltRow => row.advice !== null);
  const supply = built.map((row) =>
    supplyColony(row, snapshot.details.get(row.planetId), snapshot.pi)
  );
  return {
    rows,
    built,
    books: sellBooks(input.books, input.market),
    ...cadenceHours(input.cadence),
    supply,
    restartedSupply: ownSupply(supply, 'restarted', snapshot.pi, snapshot.nowMs),
  };
});
