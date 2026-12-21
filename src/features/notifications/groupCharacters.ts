import type { Translate } from '@/lib/translate';
import { firesByCharacter } from './alertSections';
import type { AlertTypeGroup } from './alertGroups';

const NAMED = 3;

export function groupCharacterLine(
  t: Translate,
  group: AlertTypeGroup,
  nameOf: (characterId: number) => string
): string {
  const split = firesByCharacter(group.entries);
  if (split.length === 1) return nameOf(split[0].characterId);
  const named = split
    .slice(0, NAMED)
    .map((part) => `${nameOf(part.characterId)} ${part.entries.length}`)
    .join(' · ');
  const rest = split.length - NAMED;
  return rest > 0 ? `${named} · ${t('alerts.panel.moreCharacters', { count: rest })}` : named;
}
