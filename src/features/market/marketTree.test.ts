import { describe, it, expect } from 'vitest';
import { addAncestors } from './marketTree';
import type { MarketGroupNode } from '@/sde/marketTypes';

const GROUPS: MarketGroupNode[] = [
  { id: 1, name: 'Ships', parentId: null, hasTypes: false },
  { id: 2, name: 'Frigates', parentId: 1, hasTypes: true },
  { id: 3, name: 'Cruisers', parentId: 1, hasTypes: true },
  { id: 4, name: 'Blueprints', parentId: null, hasTypes: true },
];

describe('addAncestors', () => {
  const groupsById = new Map(GROUPS.map((g) => [g.id, g]));

  it('adds a group and every ancestor up to the root', () => {
    const into = new Set<number>();
    addAncestors(2, groupsById, into);
    expect(into).toEqual(new Set([2, 1]));
  });

  it('stops at a root with no parent', () => {
    const into = new Set<number>();
    addAncestors(4, groupsById, into);
    expect(into).toEqual(new Set([4]));
  });

  it('is a no-op once the id is already in `into` — the cycle guard', () => {
    const into = new Set([2]);
    addAncestors(2, groupsById, into);
    expect(into).toEqual(new Set([2]));
  });

  it('stops instead of looping forever on a cyclic parentId chain', () => {
    const cyclic = new Map([
      [10, { id: 10, name: 'A', parentId: 11, hasTypes: false }],
      [11, { id: 11, name: 'B', parentId: 10, hasTypes: false }],
    ]);
    const into = new Set<number>();
    addAncestors(10, cyclic, into);
    expect(into).toEqual(new Set([10, 11]));
  });
});
