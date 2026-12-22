import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';
import type { JumpsCellValue } from '@/features/route/currentSystem';

export interface StockWhereRow {
  locationId: number;
  label: string;
  systemId: number | null;
  security: number | null;
  jumps: JumpsCellValue;
  quantity: number;
}

export type StockWherePlace = Omit<StockWhereRow, 'locationId' | 'quantity'>;

export function stockWhereRows(
  placements: readonly OwnedStockPlacement[],
  resolve: (heldThere: readonly OwnedStockPlacement[]) => StockWherePlace
): StockWhereRow[] {
  const byLocation = new Map<number, OwnedStockPlacement[]>();
  for (const placement of placements) {
    const held = byLocation.get(placement.locationId);
    if (held) held.push(placement);
    else byLocation.set(placement.locationId, [placement]);
  }
  return [...byLocation]
    .map(([locationId, held]) => ({
      locationId,
      ...resolve(held),
      quantity: held.reduce((sum, p) => sum + p.quantity, 0),
    }))
    .sort(
      (a, b) =>
        jumpCount(a.jumps) - jumpCount(b.jumps) ||
        a.label.localeCompare(b.label) ||
        a.locationId - b.locationId
    );
}

function jumpCount(cell: JumpsCellValue): number {
  return cell.kind === 'value' ? (cell.count ?? Infinity) : Infinity;
}
