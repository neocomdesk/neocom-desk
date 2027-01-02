import type { UsedRun } from '@/db';

export interface ProductionRunInput {
  quantity: number;
  materialCost: number;
  jobFee: number;
  usedRuns?: UsedRun[];
}

export interface ProductionRunInputErrors {
  quantity?: true;
  cost?: true;
}

export function validateProductionRunInput({
  quantity,
  materialCost,
  jobFee,
}: ProductionRunInput): ProductionRunInputErrors {
  const errors: ProductionRunInputErrors = {};
  if (!Number.isInteger(quantity) || quantity <= 0) errors.quantity = true;
  if (materialCost <= 0 && jobFee <= 0) errors.cost = true;
  return errors;
}
