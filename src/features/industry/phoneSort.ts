import type { MaterialSourcingMap } from '@/engine/industry/types';
import { isBuilt, materialRowState } from './materialRow';
import type { MaterialTableRow } from './subBuildPlan';

export type PhoneSort = 'plan' | 'total' | 'toBuy' | 'name';

interface PhoneSortInput {
  nameFor: (typeID: number) => string;
  sourcing: MaterialSourcingMap | undefined;
  pricesReady: boolean;
}

export function sortForPhone(
  rows: readonly MaterialTableRow[],
  sort: PhoneSort,
  { nameFor, sourcing, pricesReady }: PhoneSortInput
): readonly MaterialTableRow[] {
  if (sort === 'plan') return rows;
  if (sort === 'name') {
    return [...rows].sort((a, b) => nameFor(a.typeID).localeCompare(nameFor(b.typeID)));
  }
  const amount = (row: MaterialTableRow): number => {
    if (isBuilt(row)) return -Infinity;
    if (sort === 'toBuy') return row.remainingQuantity;
    return materialRowState(row, sourcing, pricesReady).lineCost ?? -Infinity;
  };
  return rows
    .map((row) => ({ row, amount: amount(row) }))
    .sort((a, b) => (a.amount === b.amount ? 0 : b.amount - a.amount))
    .map((entry) => entry.row);
}
