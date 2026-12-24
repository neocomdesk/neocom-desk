const HEADROOM_SHARE = 0.25;
const MIN_HEADROOM = 5_000_000;

export function suggestedIskBudget(fitPrice: number | null): number | null {
  if (fitPrice === null || fitPrice <= 0) return null;
  const exact = fitPrice + Math.max(fitPrice * HEADROOM_SHARE, MIN_HEADROOM);
  const step = 10 ** (Math.floor(Math.log10(exact)) - 2);
  return Math.ceil(exact / step) * step;
}
