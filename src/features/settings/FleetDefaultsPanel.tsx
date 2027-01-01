import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { usePayoutDefaults, useReimbursementSettings } from '@/features/fleets/fleetSettings';
import { PayoutDefaultsFields, RuleSets } from '@/features/fleets/reimbursement/FleetSettingsForm';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { SettingsPanelLoading } from './settingsFields';

export function FleetDefaultsPanel() {
  const { t } = useTranslation();
  const hydrated = useHydratedStore(usePayoutDefaults, useReimbursementSettings);
  const payouts = t('fleets.settings.payoutDefaults');
  const sets = t('fleets.reimbursement.sets');

  if (!hydrated) return <SettingsPanelLoading title={payouts} />;

  return (
    <>
      <Panel title={payouts}>
        <PayoutDefaultsFields />
      </Panel>
      <Panel title={sets}>
        <RuleSets />
      </Panel>
    </>
  );
}
