import { useTranslation } from 'react-i18next';
import { Field, Fields, NativeSelect, Panel } from '@/components/ui';
import {
  ITEM_ACTION_CHOICES,
  SHIP_ACTION_CHOICES,
  useItemActionSetting,
  useShipActionSetting,
} from '@/features/commandPalette/actionSettings';
import type { ActionChoice, EntityActionId } from '@/features/commandPalette/entityActions';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { SettingsFormLoading, SettingsHint } from './settingsFields';

const CHOICE_LABEL_KEYS: Record<EntityActionId, string> = {
  fit: 'commandPalette.actions.fit',
  info: 'commandPalette.actions.info',
  market: 'commandPalette.actions.market',
  assets: 'commandPalette.actions.assets',
  corpAssets: 'commandPalette.actions.corpAssets',
  build: 'commandPalette.actions.newPlan',
};

function ChoiceField({
  id,
  label,
  choices,
  value,
  onChange,
}: {
  id: string;
  label: string;
  choices: readonly ActionChoice[];
  value: ActionChoice;
  onChange: (value: ActionChoice) => void;
}) {
  const { t } = useTranslation();
  return (
    <Field label={label} htmlFor={id}>
      <NativeSelect
        id={id}
        value={value}
        onChange={(event) =>
          onChange(choices.find((choice) => choice === event.target.value) ?? 'auto')
        }
      >
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {choice === 'auto'
              ? t('settings.palette.auto')
              : choice === 'build'
                ? t('industry.buildPlansTab')
                : t(CHOICE_LABEL_KEYS[choice])}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function PaletteSettingsPanel() {
  const { t } = useTranslation();
  const ship = useShipActionSetting((state) => state.value);
  const setShip = useShipActionSetting((state) => state.setValue);
  const item = useItemActionSetting((state) => state.value);
  const setItem = useItemActionSetting((state) => state.setValue);
  const hydrated = useHydratedStore(useShipActionSetting, useItemActionSetting);
  return (
    <Panel title={t('settings.palette.title')}>
      {hydrated ? (
        <div className="space-y-4">
          <SettingsHint>{t('settings.palette.hint')}</SettingsHint>
          <Fields variant="form">
            <ChoiceField
              id="settings-palette-ship"
              label={t('settings.palette.shipLabel')}
              choices={SHIP_ACTION_CHOICES}
              value={ship}
              onChange={(value) => void setShip(value)}
            />
            <ChoiceField
              id="settings-palette-item"
              label={t('settings.palette.itemLabel')}
              choices={ITEM_ACTION_CHOICES}
              value={item}
              onChange={(value) => void setItem(value)}
            />
          </Fields>
        </div>
      ) : (
        <SettingsFormLoading />
      )}
    </Panel>
  );
}
