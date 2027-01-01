import { useTranslation } from 'react-i18next';
import { Fields, Panel } from '@/components/ui';
import { RefiningSetupFields } from '@/features/refining/RefiningSetupFields';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { SettingsPanelLoading } from '@/features/settings/settingsFields';

export function RefiningDefaultsPanel() {
  const { t } = useTranslation();
  const refining = useRefiningSetup();
  return (
    <Panel title={t('settings.refiningTitle')}>
      {refining.hydrated ? (
        <Fields variant="form">
          <RefiningSetupFields refining={refining} />
        </Fields>
      ) : (
        <SettingsPanelLoading />
      )}
    </Panel>
  );
}
