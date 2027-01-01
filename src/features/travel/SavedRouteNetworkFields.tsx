import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Spinner } from '@/components/ui';
import { useSolarSystemIndex } from '@/features/route/useSolarSystems';
import { useRouteBridgeQuery, useRouteBridgesEnabled } from '@/features/route/routeBridgeSettings';
import {
  NO_HOLE_OVERRIDES,
  saveRouteHoleDefault,
  useRouteHoleQuery,
} from '@/features/route/routeHoleSettings';
import { AnsiblexGatesDialog, type AnsiblexDialogMode } from './AnsiblexGatesDialog';
import { useAnsiblexGates } from '@/features/route/ansiblexGates';
import { RouteHoleFields } from './RouteRulesPanel';

export function SavedRouteNetworkFields() {
  const { t } = useTranslation();
  const holeQuery = useRouteHoleQuery(NO_HOLE_OVERRIDES);
  const bridgeQuery = useRouteBridgeQuery(null);
  const gateRecords = useAnsiblexGates();
  const systems = useSolarSystemIndex();
  const [dialog, setDialog] = useState<AnsiblexDialogMode | null>(null);

  if (!holeQuery.hydrated || !bridgeQuery.hydrated) return <Spinner />;
  return (
    <>
      <RouteHoleFields
        bare
        shipNote={t('settings.scope.device')}
        query={holeQuery}
        onChange={saveRouteHoleDefault}
        bridges={{
          bridgeQuery,
          onBridgesChange: (enabled) => void useRouteBridgesEnabled.getState().setValue(enabled),
          bridgeCount: gateRecords?.length ?? 0,
          onManageBridges: () => setDialog('search'),
          note: t('settings.scope.device'),
        }}
      />
      {dialog !== null && (
        <AnsiblexGatesDialog mode={dialog} systems={systems} onClose={() => setDialog(null)} />
      )}
    </>
  );
}
