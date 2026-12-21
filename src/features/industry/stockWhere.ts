import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';

export interface StockWhereRow {
  locationId: number;
  label: string;
  systemId: number | null;
  jumps: number | null;
  quantity: number;
}

export function stockWhereRows(
  placements: readonly OwnedStockPlacement[],
  resolve: (placement: OwnedStockPlacement) => { label: string; systemId: number | null },
  jumpsTo: (systemId: number) => number | null
): StockWhereRow[] {
  const merged = new Map<number, StockWhereRow>();
  for (const placement of placements) {
    const existing = merged.get(placement.locationId);
    if (existing) {
      existing.quantity += placement.quantity;
      continue;
    }
    const { label, systemId } = resolve(placement);
    merged.set(placement.locationId, {
      locationId: placement.locationId,
      label,
      systemId,
      jumps: systemId === null ? null : jumpsTo(systemId),
      quantity: placement.quantity,
    });
  }
  return [...merged.values()].sort(
    (a, b) =>
      (a.jumps ?? Infinity) - (b.jumps ?? Infinity) ||
      a.label.localeCompare(b.label) ||
      a.locationId - b.locationId
  );
}
