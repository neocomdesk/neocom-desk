import type { ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MenuCheckboxItem,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  RowActionsMenu,
  useOpenAfterMenu,
} from '@/components/ui';
import type { CharacterGroup } from '@/features/character/groups';
import { UNGROUPED_VALUE } from '@/features/character/rosterQueueChip';
import { useActiveCharacter } from '@/stores/activeCharacter';

export interface CharacterRowContextMenuProps {
  characterId: number;
  name: string;
  spFarm?: boolean;
  onToggleSpFarm?: () => void;
  starChoice?: { starred: boolean; onToggle: () => void };
  groupChoice?: {
    groups: readonly CharacterGroup[];
    groupId: string | null;
    onMoveToGroup: (groupId: string | null) => void;
  };
  onRemove: () => void;
  children: ReactElement;
}

const DESTINATIONS = [
  { path: '/overview', labelKey: 'nav.overview' },
  { path: '/skills/trained', labelKey: 'nav.skills' },
  { path: '/industry', labelKey: 'nav.industry' },
  { path: '/planetary-industry', labelKey: 'nav.pi' },
  { path: '/alerts', labelKey: 'nav.alerts' },
] as const;

export function CharacterRowContextMenu({
  characterId,
  name,
  spFarm,
  onToggleSpFarm,
  starChoice,
  groupChoice,
  onRemove,
  children,
}: CharacterRowContextMenuProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { run, onCloseAutoFocus } = useOpenAfterMenu();
  const setActiveCharacter = useActiveCharacter((state) => state.setActiveCharacter);

  async function go(path: string) {
    await setActiveCharacter(characterId);
    navigate(path);
  }

  return (
    <RowActionsMenu
      name={name}
      onCloseAutoFocus={onCloseAutoFocus}
      items={
        <>
          {DESTINATIONS.map((destination) => (
            <MenuItem key={destination.path} onSelect={() => void go(destination.path)}>
              {t(destination.labelKey)}
            </MenuItem>
          ))}
          {spFarm !== undefined && onToggleSpFarm && (
            <MenuItem onSelect={onToggleSpFarm}>
              {t(spFarm ? 'characters.unmarkSpFarmMenuLabel' : 'characters.markSpFarmMenuLabel')}
            </MenuItem>
          )}
          {starChoice && (
            <MenuCheckboxItem checked={starChoice.starred} onCheckedChange={starChoice.onToggle}>
              {t('characters.column.starred')}
            </MenuCheckboxItem>
          )}
          {groupChoice && (
            <MenuSub>
              <MenuSubTrigger>{t('characters.moveToGroup')}</MenuSubTrigger>
              <MenuSubContent>
                <MenuRadioGroup
                  value={groupChoice.groupId ?? UNGROUPED_VALUE}
                  onValueChange={(value) =>
                    groupChoice.onMoveToGroup(value === UNGROUPED_VALUE ? null : value)
                  }
                >
                  <MenuRadioItem value={UNGROUPED_VALUE}>{t('characters.ungrouped')}</MenuRadioItem>
                  {groupChoice.groups.map((group) => (
                    <MenuRadioItem key={group.id} value={group.id}>
                      {group.name}
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuSubContent>
            </MenuSub>
          )}
          <MenuSeparator />
          <MenuItem className="text-danger" onSelect={() => run(onRemove)}>
            {t('characters.removeMenuLabel', { name })}
          </MenuItem>
        </>
      }
    >
      {children}
    </RowActionsMenu>
  );
}
