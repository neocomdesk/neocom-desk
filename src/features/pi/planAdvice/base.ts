import { sellBooks, type SellBooks } from '@/engine/pi/planAdvice';
import { cadenceHours } from '../cadenceHours';
import { plannerColonies, type PlannerColonyRow } from '../goalPlannerModel';
import type { BuiltColonyAdvice } from '../systemPlanetModel';
import type { ColonyWinsInput } from './analyseColony';
import type { PlanAdviceInput } from './types';

export type BuiltRow = PlannerColonyRow & { advice: BuiltColonyAdvice };

export interface AdviceBase {
  rows: PlannerColonyRow[];
  built: BuiltRow[];
  books: SellBooks;
  restartHours: number;
  haulHours: number;
}

export function adviceBase(input: PlanAdviceInput): AdviceBase {
  const rows = plannerColonies(input.snapshot, { ...input.prefs, disabled: new Set() });
  return {
    rows,
    built: rows.filter((row): row is BuiltRow => row.advice !== null),
    books: sellBooks(input.books, input.market),
    ...cadenceHours(input.cadence),
  };
}

export function winsInput(
  input: PlanAdviceInput,
  base: AdviceBase,
  row: BuiltRow
): Omit<ColonyWinsInput, 'factoryWins'> {
  const { snapshot } = input;
  const detail = snapshot.details.get(row.planetId);
  return {
    row,
    pins: detail?.pins ?? [],
    routes: detail?.routes ?? [],
    books: base.books,
    pi: snapshot.pi,
    nowMs: snapshot.nowMs,
    restartHours: base.restartHours,
    haulHours: base.haulHours,
  };
}
