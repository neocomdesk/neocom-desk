import { useTranslation } from 'react-i18next';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { Fields, Panel } from '@/components/ui';
import { SegmentedRow, SettingsPanelLoading } from '@/features/settings/settingsFields';
import { useDefaultCharacterFilter } from '@/features/character/defaultCharacterFilter';
import {
  fromStoredCharacterFilterValue,
  toStoredCharacterFilterValue,
  type CharacterFilterValue,
} from '@/features/character/characterFilterValue';

const CHOICES: readonly CharacterFilterValue[] = ['current', 'all'];

const CHOICE_LABEL_KEYS: Record<CharacterFilterValue, string> = {
  current: 'character.filter.thisCharacter',
  all: 'character.filter.allCharacters',
};

export function DefaultCharactersPanel() {
  const { t } = useTranslation();
  const stored = useDefaultCharacterFilter((state) => state.value);
  const setStored = useDefaultCharacterFilter((state) => state.setValue);
  const hydrated = useHydratedStore(useDefaultCharacterFilter);
  const title = t('settings.charactersShownTitle');

  if (!hydrated) return <SettingsPanelLoading title={title} />;

  return (
    <Panel title={title}>
      <Fields variant="form">
        <SegmentedRow
          label={t('settings.defaultCharacterFilterLabel')}
          hint={t('settings.defaultCharacterFilterHint')}
          options={CHOICES}
          selected={fromStoredCharacterFilterValue(stored)}
          onSelect={(next) => void setStored(toStoredCharacterFilterValue(next))}
          labelFor={(choice) => t(CHOICE_LABEL_KEYS[choice])}
        />
      </Fields>
    </Panel>
  );
}
