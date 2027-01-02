interface Stack {
  type_id: number;
  is_singleton?: boolean;
  is_blueprint_copy?: boolean;
}

function sellable(asset: Stack): boolean {
  return !asset.is_singleton && !asset.is_blueprint_copy;
}

export function vsMedianTypeIds(stacks: readonly { asset: Stack; value: number }[]): number[] {
  const worth = new Map<number, number>();
  for (const { asset, value } of stacks) {
    if (sellable(asset)) worth.set(asset.type_id, (worth.get(asset.type_id) ?? 0) + value);
  }
  return [...worth].sort(([, a], [, b]) => b - a).map(([typeId]) => typeId);
}

export function vsMedianOf(asset: Stack, byType: ReadonlyMap<number, number>): number | undefined {
  return sellable(asset) ? byType.get(asset.type_id) : undefined;
}
