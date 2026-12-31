import { describe, it, expect } from 'vitest';
import {
  filterMarketTree,
  addAncestors,
  summarizeSearchCategories,
  MARKET_TREE_MATCH_LIMIT,
  MARKET_TREE_OPEN_ROW_LIMIT,
} from './marketTree';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';

const GROUPS: MarketGroupNode[] = [
  { id: 1, name: 'Ships', parentId: null, hasTypes: false },
  { id: 2, name: 'Frigates', parentId: 1, hasTypes: true },
  { id: 3, name: 'Cruisers', parentId: 1, hasTypes: true },
  { id: 4, name: 'Blueprints', parentId: null, hasTypes: true },
];

const TYPES: MarketTypeEntry[] = [
  { typeId: 587, name: 'Rifter', marketGroupId: 2, volume: 1 },
  { typeId: 597, name: 'Punisher', marketGroupId: 2, volume: 1 },
  { typeId: 620, name: 'Rupture', marketGroupId: 3, volume: 1 },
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

describe('filterMarketTree', () => {
  it('returns null (no filter) for a query under 3 characters', () => {
    expect(filterMarketTree(GROUPS, TYPES, 'ri')).toBeNull();
    expect(filterMarketTree(GROUPS, TYPES, '')).toBeNull();
  });

  it('matches a leaf item and keeps its whole ancestor chain visible, hiding unrelated branches', () => {
    const result = filterMarketTree(GROUPS, TYPES, 'rifte');
    expect(result).not.toBeNull();
    expect(result?.visibleGroupIds).toEqual(new Set([1, 2]));
    expect(result?.matchedTypesByGroup.get(2)?.map((t) => t.name)).toEqual(['Rifter']);
    expect(result?.totalMatches).toBe(1);
    expect(result?.capped).toBe(false);
  });

  it('is case-insensitive and matches substrings, not just prefixes', () => {
    const result = filterMarketTree(GROUPS, TYPES, 'unis');
    expect(result?.matchedTypesByGroup.get(2)?.map((t) => t.name)).toEqual(['Punisher']);
    expect(result?.visibleGroupIds).toEqual(new Set([1, 2]));
  });

  it('excludes a branch with no matching descendant entirely', () => {
    const result = filterMarketTree(GROUPS, TYPES, 'rifter');
    expect(result?.visibleGroupIds.has(3)).toBe(false);
    expect(result?.visibleGroupIds.has(4)).toBe(false);
  });

  it('caps total displayed matches and reports when it has capped them', () => {
    const manyTypes: MarketTypeEntry[] = Array.from(
      { length: MARKET_TREE_MATCH_LIMIT + 10 },
      (_, i) => ({ typeId: i, name: `Widget ${i}`, marketGroupId: 2, volume: 1 })
    );
    const result = filterMarketTree(GROUPS, manyTypes, 'widget');
    expect(result?.totalMatches).toBe(MARKET_TREE_MATCH_LIMIT + 10);
    expect(result?.capped).toBe(true);
    expect(result?.matchedTypesByGroup.get(2)?.length).toBe(MARKET_TREE_MATCH_LIMIT);
  });

  it('pins an item whose name equals the query (case-insensitive) as bestMatch', () => {
    const types: MarketTypeEntry[] = [
      { typeId: 1, name: 'Rifter Blueprint', marketGroupId: 4, volume: 1 },
      ...TYPES,
    ];
    expect(filterMarketTree(GROUPS, types, 'RIFTER')?.bestMatch?.typeId).toBe(587);
    expect(filterMarketTree(GROUPS, types, '  rifter ')?.bestMatch?.typeId).toBe(587);
  });

  it('leaves the pinned bestMatch out of the tree so it is not listed twice', () => {
    const result = filterMarketTree(GROUPS, TYPES, 'rifter');
    expect(result?.bestMatch?.typeId).toBe(587);
    expect(result?.matchedTypesByGroup.size).toBe(0);
    expect(result?.visibleGroupIds.size).toBe(0);
    expect(result?.totalMatches).toBe(1);
  });

  it('has no bestMatch when no name equals the query', () => {
    expect(filterMarketTree(GROUPS, TYPES, 'rift')?.bestMatch).toBeNull();
    expect(filterMarketTree(GROUPS, TYPES, 'nonexistent')?.bestMatch).toBeNull();
  });

  it('reports no match anywhere as an empty result, not an error', () => {
    const result = filterMarketTree(GROUPS, TYPES, 'nonexistent');
    expect(result?.visibleGroupIds.size).toBe(0);
    expect(result?.totalMatches).toBe(0);
    expect(result?.capped).toBe(false);
  });

  describe('ranking', () => {
    const SHIPS = 1;
    const BLUEPRINTS = 2;
    const SKINS = 1954;
    const roots: MarketGroupNode[] = [
      { id: SHIPS, name: 'Ships', parentId: null, hasTypes: true },
      { id: BLUEPRINTS, name: 'Blueprints & Reactions', parentId: null, hasTypes: true },
      { id: SKINS, name: 'Ship SKINs', parentId: null, hasTypes: false },
      { id: 90, name: 'Battleship SKINs', parentId: SKINS, hasTypes: true },
    ];
    const type = (typeId: number, name: string, marketGroupId: number): MarketTypeEntry => ({
      typeId,
      name,
      marketGroupId,
      volume: 1,
    });
    const skins = Array.from({ length: MARKET_TREE_MATCH_LIMIT }, (_, i) =>
      type(100 + i, `Raven Livery ${i} SKIN`, 90)
    );
    const shownIds = (types: readonly MarketTypeEntry[], query: string) =>
      [...(filterMarketTree(roots, types, query)?.matchedTypesByGroup.values() ?? [])]
        .flat()
        .map((t) => t.typeId);

    it.each(['raven', 'ravne'])('never lets SKINs push a ship out of the cap: %s', (query) => {
      const ids = shownIds([...skins, type(1, 'Raven State Issue', SHIPS)], query);
      expect(ids).toHaveLength(MARKET_TREE_MATCH_LIMIT);
      expect(ids[0]).toBe(1);
    });

    it('keeps an exact blueprint name inside the cap', () => {
      const ships = Array.from({ length: MARKET_TREE_MATCH_LIMIT }, (_, i) =>
        type(200 + i, `Raven Blueprint Hull ${i}`, SHIPS)
      );
      const result = filterMarketTree(
        roots,
        [...ships, type(2, 'Raven Blueprint', BLUEPRINTS)],
        'raven blueprint'
      );
      expect(result?.bestMatch?.typeId).toBe(2);
    });

    it('finds a name typed without its space', () => {
      const types = [type(5, 'Rocket Fuel', SHIPS), type(6, 'Rocket Launcher', SHIPS)];
      expect(shownIds(types, 'rocketfuel')).toEqual([5]);
    });

    it('pins a quoted name typed without its quotes', () => {
      const types = [type(7, "'Augmented' Wasp", SHIPS)];
      expect(filterMarketTree(roots, types, 'augmented wasp')?.bestMatch?.typeId).toBe(7);
    });

    it('puts a word that starts with the query above one that only contains it', () => {
      const types = [type(3, 'Vigilant', SHIPS), type(4, 'Gila Blueprint', BLUEPRINTS)];
      expect(shownIds(types, 'gila')).toEqual([4, 3]);
    });
  });

  describe('when nothing matches exactly', () => {
    it('falls back to close matches for a typo', () => {
      const result = filterMarketTree(GROUPS, TYPES, 'rifetr');
      expect(result?.fuzzy).toBe(true);
      expect(result?.totalMatches).toBe(1);
      expect(result?.matchedTypesByGroup.get(2)?.map((t) => t.name)).toEqual(['Rifter']);
      expect(result?.visibleGroupIds).toEqual(new Set([2, 1]));
    });

    it('does not use the fallback when a plain match exists', () => {
      expect(filterMarketTree(GROUPS, TYPES, 'rifte')?.fuzzy).toBe(false);
    });

    it('stays empty when nothing is close', () => {
      const result = filterMarketTree(GROUPS, TYPES, 'zzzzzz');
      expect(result?.fuzzy).toBe(false);
      expect(result?.totalMatches).toBe(0);
    });
  });
});

describe('summarizeSearchCategories', () => {
  const groupsById = new Map(GROUPS.map((g) => [g.id, g]));

  it('counts matched items per top-level category', () => {
    const result = filterMarketTree(GROUPS, TYPES, 'rif')!;
    const { countsByRoot } = summarizeSearchCategories(groupsById, result);
    expect(countsByRoot.get(1)).toBe(1);
    expect(countsByRoot.has(4)).toBe(false);
  });

  it('opens a lone category by default', () => {
    const many: MarketTypeEntry[] = Array.from({ length: 30 }, (_, i) => ({
      typeId: 1000 + i,
      name: `Rifter ${i}`,
      marketGroupId: 2,
      volume: 1,
    }));
    const result = filterMarketTree(GROUPS, many, 'rifter')!;
    expect(summarizeSearchCategories(groupsById, result).openByDefault).toBe(true);
  });

  it('opens several categories only when their rows fit, else starts them collapsed', () => {
    const entry = (n: number, group: number): MarketTypeEntry => ({
      typeId: 2000 + n,
      name: `Widget ${n}`,
      marketGroupId: group,
      volume: 1,
    });
    const fits = Array.from({ length: MARKET_TREE_OPEN_ROW_LIMIT }, (_, i) =>
      entry(i, i % 2 ? 2 : 4)
    );
    const over = [...fits, entry(99, 4)];
    expect(
      summarizeSearchCategories(groupsById, filterMarketTree(GROUPS, fits, 'widget')!).openByDefault
    ).toBe(true);
    expect(
      summarizeSearchCategories(groupsById, filterMarketTree(GROUPS, over, 'widget')!).openByDefault
    ).toBe(false);
  });
});
