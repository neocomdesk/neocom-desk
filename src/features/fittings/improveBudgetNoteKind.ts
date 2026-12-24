import type { ImproveSettings } from './improveSettings';

export type BudgetNote = 'suggested' | 'none' | 'unpriced';

export function budgetNoteOf({
  source,
  suggested,
  fitPrice,
}: Pick<
  NonNullable<ImproveSettings['budget']>,
  'source' | 'suggested' | 'fitPrice'
>): BudgetNote | null {
  if (source === 'typed') return null;
  if (source === 'suggested') return suggested !== null && fitPrice !== null ? source : null;
  return source;
}
