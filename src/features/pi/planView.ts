export function loadPercent(used: number, budget: number): number {
  return Math.min(100, Math.round((used / budget) * 100));
}
