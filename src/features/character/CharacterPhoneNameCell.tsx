import { useTranslation } from 'react-i18next';
import { CharacterAvatar, RowMoreActions } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { CharacterRecord } from '@/db';
import { NeedsLoginAction } from '@/features/character/NeedsLoginAction';

export function CharacterPhoneNameCell({
  character,
  starred,
}: {
  character: CharacterRecord;
  starred: boolean;
}) {
  const { t } = useTranslation();
  const { characterId, name } = character;
  return (
    <span className="flex items-center gap-1">
      <CharacterAvatar
        characterId={characterId}
        size="sm"
        loading="lazy"
        alt={t('characters.portraitAlt', { name })}
      />
      <span className="w-18 min-w-0">
        <span className="line-clamp-3 leading-tight font-medium wrap-break-word">
          {starred && (
            <>
              <Icon.Pin
                weight="fill"
                size={Icon.ICON_SIZE.sm}
                aria-hidden="true"
                className="mr-0.5 inline text-accent"
              />
              <span className="sr-only">{t('characters.column.starred')} </span>
            </>
          )}
          {name}
        </span>
        <NeedsLoginAction characterId={characterId} name={name} label="" />
      </span>
      <RowMoreActions className="-mr-2.5 -ml-2" />
    </span>
  );
}
