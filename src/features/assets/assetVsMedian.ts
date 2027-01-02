interface Stack {
  type_id: number;
  is_singleton?: boolean;
  is_blueprint_copy?: boolean;
}

function sellable(asset: Stack): boolean {
  return !asset.is_singleton && !asset.is_blueprint_copy;
}

export function vsMedianTypeIds(stacks: readonly { asset: Stack; value: number }[]): number[] {
  return stacks
    .filter((stack) => sellable(stack.asset))
    .sort((a, b) => b.value - a.value)
    .map((stack) => stack.asset.type_id);
}

export function vsMedianOf(asset: Stack, byType: ReadonlyMap<number, number>): number | undefined {
  return sellable(asset) ? byType.get(asset.type_id) : undefined;
}
