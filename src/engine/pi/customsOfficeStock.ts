export interface OfficeStockLine {
  typeId: number;
  units: number;
}

export function linkedOfficeIds(
  links: Readonly<Record<number, number>>,
  planetId: number
): number[] {
  return Object.keys(links)
    .map(Number)
    .filter((officeId) => links[officeId] === planetId);
}

export function officeStock(
  assets: readonly { location_id: number; type_id: number; quantity: number }[],
  officeIds: readonly number[]
): OfficeStockLine[] {
  const units = new Map<number, number>();
  for (const asset of assets) {
    if (!officeIds.includes(asset.location_id)) continue;
    units.set(asset.type_id, (units.get(asset.type_id) ?? 0) + asset.quantity);
  }
  return [...units].map(([typeId, total]) => ({ typeId, units: total }));
}
