import type { MarketGroupNode } from '@/sde/marketTypes';

export function addAncestors(
  id: number,
  groupsById: ReadonlyMap<number, MarketGroupNode>,
  into: Set<number>
): void {
  let cur: number | null = id;
  while (cur !== null && !into.has(cur)) {
    into.add(cur);
    cur = groupsById.get(cur)?.parentId ?? null;
  }
}

export function rootOf(id: number, groupsById: ReadonlyMap<number, MarketGroupNode>): number {
  const seen = new Set<number>();
  let cur = id;
  for (;;) {
    seen.add(cur);
    const parent = groupsById.get(cur)?.parentId ?? null;
    if (parent === null || seen.has(parent)) return cur;
    cur = parent;
  }
}
