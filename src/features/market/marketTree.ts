import { rankedSearch } from '@/lib/rankedSearch';
import { fuzzySearch } from '@/lib/fuzzySearch';
import { queryTokens, searchKey, tokenPrefixMatchText } from '@/lib/tokenSearch';
import { BLUEPRINT_ROOT_GROUP_ID } from '@/engine/communities/shareTree';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';

export const MARKET_TREE_MIN_QUERY_LENGTH = 3;

export const MARKET_TREE_MATCH_LIMIT = 50;

const APPAREL_ROOT_GROUP_ID = 1396;
const SPECIAL_EDITION_ROOT_GROUP_ID = 1659;
const SHIP_SKINS_ROOT_GROUP_ID = 1954;
const PERSONALIZATION_ROOT_GROUP_ID = 3628;

const RANKED_LAST_ROOT_GROUP_IDS: ReadonlySet<number> = new Set([
  BLUEPRINT_ROOT_GROUP_ID,
  APPAREL_ROOT_GROUP_ID,
  SPECIAL_EDITION_ROOT_GROUP_ID,
  SHIP_SKINS_ROOT_GROUP_ID,
  PERSONALIZATION_ROOT_GROUP_ID,
]);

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

export interface MarketTreeFilterResult {
  visibleGroupIds: ReadonlySet<number>;
  matchedTypesByGroup: ReadonlyMap<number, MarketTypeEntry[]>;
  bestMatch: MarketTypeEntry | null;
  totalMatches: number;
  capped: boolean;
  fuzzy: boolean;
}

function searchByRelevance(
  types: readonly MarketTypeEntry[],
  query: string,
  groupsById: ReadonlyMap<number, MarketGroupNode>
): { matches: MarketTypeEntry[]; exact: MarketTypeEntry | null; fuzzy: boolean } {
  const byName = { primary: (entry: MarketTypeEntry) => entry.name, limit: Infinity };
  const categoryRank = (entry: MarketTypeEntry) =>
    RANKED_LAST_ROOT_GROUP_IDS.has(rootOf(entry.marketGroupId, groupsById)) ? 1 : 0;

  const asTyped = rankedSearch(types, query, { ...byName, ignoreSeparators: true });
  if (asTyped.length === 0) {
    const tieBreak = (a: MarketTypeEntry, b: MarketTypeEntry) => categoryRank(a) - categoryRank(b);
    const matches = fuzzySearch(types, query, { ...byName, tieBreak });
    return { matches, exact: null, fuzzy: matches.length > 0 };
  }

  const key = searchKey(query.trim());
  const tokens = queryTokens(key) ?? [];
  const ranked = asTyped
    .map((entry) => {
      const name = searchKey(entry.name);
      return {
        entry,
        exactRank: name === key ? 0 : 1,
        wordStartRank: tokenPrefixMatchText(name, tokens) ? 0 : 1,
        categoryRank: categoryRank(entry),
      };
    })
    .sort(
      (a, b) =>
        a.exactRank - b.exactRank ||
        a.wordStartRank - b.wordStartRank ||
        a.categoryRank - b.categoryRank
    );
  return {
    matches: ranked.map(({ entry }) => entry),
    exact: ranked[0].exactRank === 0 ? ranked[0].entry : null,
    fuzzy: false,
  };
}

export function filterMarketTree(
  groups: readonly MarketGroupNode[],
  types: readonly MarketTypeEntry[],
  query: string
): MarketTreeFilterResult | null {
  if (query.trim().length < MARKET_TREE_MIN_QUERY_LENGTH) return null;

  const groupsById = new Map(groups.map((g) => [g.id, g]));
  const { matches, exact: bestMatch, fuzzy } = searchByRelevance(types, query, groupsById);
  const totalMatches = matches.length;
  const capped = totalMatches > MARKET_TREE_MATCH_LIMIT;
  const shown = capped ? matches.slice(0, MARKET_TREE_MATCH_LIMIT) : matches;

  const visibleGroupIds = new Set<number>();
  const matchedTypesByGroup = new Map<number, MarketTypeEntry[]>();

  for (const type of shown) {
    if (type === bestMatch) continue;
    let list = matchedTypesByGroup.get(type.marketGroupId);
    if (!list) {
      list = [];
      matchedTypesByGroup.set(type.marketGroupId, list);
    }
    list.push(type);
    addAncestors(type.marketGroupId, groupsById, visibleGroupIds);
  }

  return { visibleGroupIds, matchedTypesByGroup, bestMatch, totalMatches, capped, fuzzy };
}

export const MARKET_TREE_OPEN_ROW_LIMIT = 12;

export interface SearchCategorySummary {
  countsByRoot: ReadonlyMap<number, number>;
  openByDefault: boolean;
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

export function summarizeSearchCategories(
  groupsById: ReadonlyMap<number, MarketGroupNode>,
  result: MarketTreeFilterResult
): SearchCategorySummary {
  const countsByRoot = new Map<number, number>();
  let total = 0;
  for (const [groupId, items] of result.matchedTypesByGroup) {
    const root = rootOf(groupId, groupsById);
    countsByRoot.set(root, (countsByRoot.get(root) ?? 0) + items.length);
    total += items.length;
  }
  return {
    countsByRoot,
    openByDefault: countsByRoot.size <= 1 || total <= MARKET_TREE_OPEN_ROW_LIMIT,
  };
}
