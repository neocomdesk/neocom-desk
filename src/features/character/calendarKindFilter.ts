import { createLocalSetting } from '@/lib/useLocalSetting';
import type { CharacterBoardItemKind } from '@/engine/character/board';
import {
  kindVisibility,
  parseHiddenKeys,
  type HiddenKindKey,
  type KindVisibility,
} from '@/engine/character/kindVisibility';

export const CALENDAR_HIDDEN_KINDS_KEY = 'calendarHiddenKinds';

export const DEFAULT_HIDDEN_KINDS: readonly HiddenKindKey[] = [];

export const useCalendarHiddenKinds = createLocalSetting<readonly HiddenKindKey[]>({
  key: CALENDAR_HIDDEN_KINDS_KEY,
  defaultValue: DEFAULT_HIDDEN_KINDS,
  parse: (raw) => (Array.isArray(raw) ? parseHiddenKeys(raw) : null),
  internal: true,
});

export const OPT_IN_KINDS: ReadonlySet<CharacterBoardItemKind> = new Set([
  'structureTimer',
  'structureFuel',
  'corpJob',
  'moonPop',
  'skyhookRaid',
  'mercenaryDen',
]);

export function kindHasFilterRow(
  kind: CharacterBoardItemKind,
  state: {
    hidden: readonly HiddenKindKey[];
    readable: ReadonlySet<CharacterBoardItemKind>;
    reauth: ReadonlySet<CharacterBoardItemKind>;
  }
): boolean {
  if (kindVisibility(state.hidden, kind) !== 'none' || state.reauth.has(kind)) return true;
  return state.readable.has(kind) || !OPT_IN_KINDS.has(kind);
}

export function checkedState(visibility: KindVisibility): boolean | 'indeterminate' {
  if (visibility === 'some') return 'indeterminate';
  return visibility === 'none';
}
