export type PlanCall = 'sell' | 'ownUse' | 'buy' | 'unknown';

export function planCall(
  profit: number | null,
  totalCost: number | null,
  revenue: number | null
): PlanCall {
  if (profit === null || totalCost === null || revenue === null) return 'unknown';
  if (profit > 0) return 'sell';
  return totalCost <= revenue ? 'ownUse' : 'buy';
}
