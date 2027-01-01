import { queryTokens, searchKey, tokenPrefixMatch, wordsOf } from '@/lib/tokenSearch';

export interface SearchableItem {
  readonly typeId: number;
  readonly name: string;
  readonly isShip: boolean;
}

interface IndexedItem extends SearchableItem {
  readonly lower: string;
  readonly words: readonly string[];
  readonly weight: number;
}

export type ItemIndex = readonly IndexedItem[];

function weightOf(name: string, isShip: boolean): number {
  if (/ SKIN( \(.*\))?$/.test(name)) return 3;
  if (/ (Blueprint|Reaction Formula)$/.test(name)) return 2;
  return isShip ? 0 : 1;
}

export function buildItemIndex(items: readonly SearchableItem[]): ItemIndex {
  return items.map((item) => {
    const lower = searchKey(item.name);
    return { ...item, lower, words: wordsOf(lower), weight: weightOf(item.name, item.isShip) };
  });
}

function tierOf(item: IndexedItem, q: string, tokens: readonly string[] | null): number | null {
  if (item.lower === q) return 0;
  if (item.lower.startsWith(q)) return 1;
  if (item.lower.includes(q)) return 2;
  if (!tokens || !tokenPrefixMatch(item.words, tokens)) return null;
  return item.lower.startsWith(tokens[0]!) ? 3 : 4;
}

function matchClass(item: IndexedItem, tier: number, q: string): number {
  if (tier === 0) return 0;
  return tier === 2 && !item.lower.includes(` ${q}`) ? 2 : 1;
}

export function searchItems(index: ItemIndex, query: string, limit: number): SearchableItem[] {
  const q = searchKey(query.trim());
  if (!q) return [];
  const tokens = queryTokens(q);
  const hits: { item: IndexedItem; tier: number }[] = [];
  for (const item of index) {
    const tier = tierOf(item, q, tokens);
    if (tier !== null) hits.push({ item, tier });
  }
  return hits
    .sort(
      (a, b) =>
        matchClass(a.item, a.tier, q) - matchClass(b.item, b.tier, q) ||
        a.item.weight - b.item.weight ||
        a.tier - b.tier ||
        a.item.name.localeCompare(b.item.name)
    )
    .slice(0, limit)
    .map(({ item }) => item);
}
