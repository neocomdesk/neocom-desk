import { rankedSearch } from '@/lib/rankedSearch';
import { fuzzySearch } from '@/lib/fuzzySearch';
import { queryTokens, searchKey, tokenPrefixMatchText } from '@/lib/tokenSearch';
import { BLUEPRINT_ROOT_GROUP_ID } from '@/engine/communities/shareTree';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';
import { rootOf } from './marketTree';

export const MARKET_SEARCH_MIN_QUERY_LENGTH = 3;

export const MARKET_SEARCH_ROW_LIMIT = 50;

const APPAREL_ROOT_GROUP_ID = 1396;
const SPECIAL_EDITION_ROOT_GROUP_ID = 1659;
const SHIP_SKINS_ROOT_GROUP_ID = 1954;
const PERSONALIZATION_ROOT_GROUP_ID = 3628;

const COSMETIC_ROOT_GROUP_IDS: ReadonlySet<number> = new Set([
  APPAREL_ROOT_GROUP_ID,
  SPECIAL_EDITION_ROOT_GROUP_ID,
  SHIP_SKINS_ROOT_GROUP_ID,
  PERSONALIZATION_ROOT_GROUP_ID,
]);

function categoryRank(rootId: number): number {
  if (COSMETIC_ROOT_GROUP_IDS.has(rootId)) return 2;
  return rootId === BLUEPRINT_ROOT_GROUP_ID ? 1 : 0;
}

export interface MarketSearchMatch {
  entry: MarketTypeEntry;
  categoryId: number;
}

export interface MarketSearchResult {
  query: string;
  matches: readonly MarketSearchMatch[];
  categories: readonly { id: number; count: number }[];
  fuzzy: boolean;
}

function rankEntries(
  types: readonly MarketTypeEntry[],
  query: string,
  categoryOf: (entry: MarketTypeEntry) => number
): { entries: MarketTypeEntry[]; fuzzy: boolean } {
  const byName = { primary: (entry: MarketTypeEntry) => entry.name, limit: Infinity };
  const rankOf = (entry: MarketTypeEntry) => categoryRank(categoryOf(entry));

  const asTyped = rankedSearch(types, query, { ...byName, ignoreSeparators: true });
  if (asTyped.length === 0) {
    const tieBreak = (a: MarketTypeEntry, b: MarketTypeEntry) => rankOf(a) - rankOf(b);
    const entries = fuzzySearch(types, query, { ...byName, tieBreak });
    return { entries, fuzzy: entries.length > 0 };
  }

  const key = searchKey(query.trim());
  const tokens = queryTokens(key) ?? [];
  const entries = asTyped
    .map((entry) => {
      const name = searchKey(entry.name);
      return {
        entry,
        exactRank: name === key ? 0 : 1,
        wordStartRank: tokenPrefixMatchText(name, tokens) ? 0 : 1,
        categoryRank: rankOf(entry),
      };
    })
    .sort(
      (a, b) =>
        a.exactRank - b.exactRank ||
        a.wordStartRank - b.wordStartRank ||
        a.categoryRank - b.categoryRank
    )
    .map(({ entry }) => entry);
  return { entries, fuzzy: false };
}

export function searchMarket(
  types: readonly MarketTypeEntry[],
  groupsById: ReadonlyMap<number, MarketGroupNode>,
  query: string
): MarketSearchResult | null {
  if (query.trim().length < MARKET_SEARCH_MIN_QUERY_LENGTH) return null;
  const categoryOf = (entry: MarketTypeEntry) => rootOf(entry.marketGroupId, groupsById);
  const { entries, fuzzy } = rankEntries(types, query, categoryOf);
  const matches = entries.map((entry) => ({ entry, categoryId: categoryOf(entry) }));
  const counts = new Map<number, number>();
  for (const { categoryId } of matches) counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1);
  const categories = [...counts].map(([id, count]) => ({ id, count }));
  return { query, matches, categories, fuzzy };
}

export function marketGroupPath(
  groupId: number,
  groupsById: ReadonlyMap<number, MarketGroupNode>
): string[] {
  const group = groupsById.get(groupId);
  const parent = group?.parentId == null ? undefined : groupsById.get(group.parentId);
  const root = groupsById.get(rootOf(groupId, groupsById));
  return [...new Set([root, parent, group])].flatMap((node) => (node ? [node.name] : []));
}
