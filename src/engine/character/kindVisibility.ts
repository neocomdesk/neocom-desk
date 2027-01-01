import {
  CHARACTER_BOARD_ITEM_KINDS,
  MOON_HIDE_KEYS,
  type CharacterBoardItem,
  type CharacterBoardItemKind,
  type MoonHideKey,
} from './board';

export type HiddenKindKey = Exclude<CharacterBoardItemKind, 'moonPop'> | MoonHideKey;

export type KindVisibility = 'none' | 'some' | 'all';

const keysOf = (kind: CharacterBoardItemKind): readonly HiddenKindKey[] =>
  kind === 'moonPop' ? MOON_HIDE_KEYS : [kind];

const HIDDEN_KIND_KEYS = CHARACTER_BOARD_ITEM_KINDS.flatMap(keysOf);

export function parseHiddenKeys(raw: readonly unknown[]): HiddenKindKey[] {
  return HIDDEN_KIND_KEYS.filter((key) => raw.includes(key));
}

export function kindVisibility(
  hidden: readonly HiddenKindKey[],
  kind: CharacterBoardItemKind
): KindVisibility {
  const keys = keysOf(kind);
  const count = keys.filter((key) => hidden.includes(key)).length;
  if (count === 0) return 'none';
  return count === keys.length ? 'all' : 'some';
}

export function shownKinds(hidden: readonly HiddenKindKey[]): Set<CharacterBoardItemKind> {
  return new Set(
    CHARACTER_BOARD_ITEM_KINDS.filter((kind) => kindVisibility(hidden, kind) !== 'all')
  );
}

export function hiddenKindCount(hidden: readonly HiddenKindKey[]): number {
  return CHARACTER_BOARD_ITEM_KINDS.filter((kind) => kindVisibility(hidden, kind) !== 'none')
    .length;
}

export function hideKinds(kinds: readonly CharacterBoardItemKind[]): HiddenKindKey[] {
  return kinds.flatMap(keysOf);
}

export function toggleHiddenKind(
  hidden: readonly HiddenKindKey[],
  kind: CharacterBoardItemKind
): HiddenKindKey[] {
  const keys = keysOf(kind);
  const rest = hidden.filter((key) => !keys.includes(key));
  return rest.length < hidden.length ? rest : [...hidden, ...keys];
}

export function filterByKinds(
  items: readonly CharacterBoardItem[],
  hidden: readonly HiddenKindKey[]
): CharacterBoardItem[] {
  const keys = new Set<string>(hidden);
  return items.filter((item) => !keys.has(item.hideAs ?? item.kind));
}
