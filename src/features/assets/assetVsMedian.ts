import { isSellableStack } from '@/engine/market/sellableStack';

interface Stack {
  type_id: number;
  is_singleton?: boolean;
  is_blueprint_copy?: boolean;
}

export function vsMedianTypeIds(stacks: readonly { asset: Stack; value: number }[]): number[] {
  const worth = new Map<number, number>();
  for (const { asset, value } of stacks) {
    if (isSellableStack(asset)) worth.set(asset.type_id, (worth.get(asset.type_id) ?? 0) + value);
  }
  return [...worth].sort(([, a], [, b]) => b - a).map(([typeId]) => typeId);
}

export function vsMedianOf(asset: Stack, byType: ReadonlyMap<number, number>): number | undefined {
  return isSellableStack(asset) ? byType.get(asset.type_id) : undefined;
}
