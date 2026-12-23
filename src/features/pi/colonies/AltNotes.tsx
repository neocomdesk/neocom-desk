import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { formatList } from '@/lib/listFormat';
import type { RosterCharacter } from '../roster';

const namesOf = (pilots: readonly RosterCharacter[]) => formatList(pilots.map(({ name }) => name));

export function AltNotes({
  notLoaded,
  noColonies,
  skipped,
  notRefreshed,
  onSwitch,
}: {
  notLoaded: readonly RosterCharacter[];
  noColonies: readonly RosterCharacter[];
  skipped: readonly RosterCharacter[];
  notRefreshed: readonly RosterCharacter[];
  onSwitch: (characterId: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {notLoaded.map(({ characterId, name }) => (
        <div
          key={characterId}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-text-dim"
        >
          <span>{t('piColonies.page.notLoaded', { name })}</span>
          <Button size="sm" onClick={() => onSwitch(characterId)}>
            {t('pi.altColonies.switchTo', { name })}
          </Button>
        </div>
      ))}
      {notRefreshed.length > 0 && (
        <p className="text-xs text-warning">
          {t('pi.altColonies.notRefreshed', { names: namesOf(notRefreshed) })}
        </p>
      )}
      {noColonies.length > 0 && (
        <p className="text-xs text-text-dim">
          {t('pi.altColonies.noColonies', { names: namesOf(noColonies) })}
        </p>
      )}
      {skipped.length > 0 && (
        <p className="text-xs text-warning">
          {t('pi.altColonies.skipped', { names: namesOf(skipped) })}
        </p>
      )}
    </>
  );
}
