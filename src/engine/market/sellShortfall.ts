import { walkSellBook } from '@/engine/industry/depthPrice';
import type { HubOrder } from '@/engine/market/haulingMarket';

export const PRICE_WALL_RATIO = 1.1;

export type SellShortfall =
  | { kind: 'none'; need: number }
  | { kind: 'short' | 'wall'; need: number; listed: number; best: number; avg: number };

export function sellShortfall(
  orders: readonly HubOrder[],
  stationId: number,
  need: number
): SellShortfall | null {
  if (need <= 0) return null;
  const walk = walkSellBook(orders, stationId, need);
  if (walk === null) return { kind: 'none', need };
  const { listed, best, avg, covered } = walk;
  if (!covered) return { kind: 'short', need, listed, best, avg };
  return avg > best * PRICE_WALL_RATIO ? { kind: 'wall', need, listed, best, avg } : null;
}
