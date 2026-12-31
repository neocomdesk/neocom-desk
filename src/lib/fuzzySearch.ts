import { queryTokens, searchKey, tokenPrefixMatch, wordsOf } from './tokenSearch';

export interface FuzzySearchOptions<T> {
  primary: (item: T) => string;
  tieBreak?: (a: T, b: T) => number;
  limit: number;
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, prev2[j - 2] + 1);
      }
      row.push(best);
    }
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

function allowedEdits(token: string): number {
  if (token.length <= 3 || /\d/.test(token)) return 0;
  if (token.length <= 5) return 1;
  if (token.length <= 8) return 2;
  return 3;
}

function distanceToWord(token: string, word: string): number {
  if (tokenPrefixMatch([word], [token])) return 0;
  const maxEdits = allowedEdits(token);
  if (maxEdits === 0 || word.length < token.length - maxEdits) return Infinity;
  let best = word.length <= token.length + maxEdits ? editDistance(token, word) : Infinity;
  for (const length of [token.length - 1, token.length, token.length + 1]) {
    if (length < word.length) best = Math.min(best, editDistance(token, word.slice(0, length)));
  }
  return best <= maxEdits ? best : Infinity;
}

function memoizedWordDistance(token: string): (word: string) => number {
  const known = new Map<string, number>();
  return (word) => {
    let distance = known.get(word);
    if (distance === undefined) {
      distance = distanceToWord(token, word);
      known.set(word, distance);
    }
    return distance;
  };
}

function distanceToName(
  tokenDistances: readonly ((word: string) => number)[],
  words: readonly string[]
): number {
  let total = 0;
  for (const distanceTo of tokenDistances) {
    let best = Infinity;
    for (const word of words) best = Math.min(best, distanceTo(word));
    if (best === Infinity) return Infinity;
    total += best;
  }
  return total;
}

export function fuzzySearch<T>(
  items: Iterable<T>,
  query: string,
  { primary, tieBreak = () => 0, limit }: FuzzySearchOptions<T>
): T[] {
  const tokens = queryTokens(searchKey(query));
  if (!tokens) return [];
  const tokenDistances = tokens.map(memoizedWordDistance);

  const matches: { item: T; name: string; wordCount: number; distance: number }[] = [];
  for (const item of items) {
    const name = primary(item);
    const words = wordsOf(searchKey(name));
    const distance = distanceToName(tokenDistances, words);
    if (distance < Infinity) matches.push({ item, name, wordCount: words.length, distance });
  }
  matches.sort(
    (a, b) =>
      a.distance - b.distance ||
      tieBreak(a.item, b.item) ||
      a.wordCount - b.wordCount ||
      a.name.localeCompare(b.name)
  );
  return matches.slice(0, limit).map((match) => match.item);
}
