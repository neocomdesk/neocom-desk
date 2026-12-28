export interface PlanShoppingLine {
  times: number;
  materials: readonly { typeID: number; quantity: number; acquisitionTier?: unknown }[];
}

export function planShopping(
  lines: readonly PlanShoppingLine[],
  owned: ReadonlyMap<number, number>
): { typeID: number; quantity: number }[] {
  const needed = new Map<number, number>();
  for (const { times, materials } of lines) {
    for (const { typeID, quantity, acquisitionTier } of materials) {
      if (acquisitionTier !== undefined) continue;
      needed.set(typeID, (needed.get(typeID) ?? 0) + quantity * times);
    }
  }
  return [...needed].flatMap(([typeID, total]) => {
    const quantity = total - (owned.get(typeID) ?? 0);
    return quantity > 0 ? [{ typeID, quantity }] : [];
  });
}
