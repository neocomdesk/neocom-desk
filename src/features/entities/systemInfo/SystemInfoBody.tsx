import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { SecurityStatus } from '@/components/SecurityStatus';
import { TabPanel, Tabs } from '@/components/ui/Tabs';
import { useTabsId } from '@/components/ui/tabPanel';
import { SetDestinationButton } from '@/features/market/SetDestinationButton';
import { useAvoidSystem } from '@/features/route/useAvoidSystem';
import { useCurrentSystem, useJumpRangeFilter } from '@/features/route/currentSystem';
import { YoursHereFold } from '@/features/travel/starMap/panel/yoursHereSection';
import { parseInfoTab } from '@/lib/entityInfo';
import { getEntityInfoNavigator } from '@/stores/entityInfoNavigator';
import { PlaceLink } from '../EntityLink';
import { ActivitySection } from './ActivitySection';
import { CostIndexSection } from './CostIndexSection';
import { NeighboursSection } from './NeighboursSection';
import { PlanetsTab } from './PlanetsTab';
import { PvpTab } from './PvpTab';
import { StationsSection } from './StationsSection';
import { StructuresSection } from './StructuresSection';
import { useSystemPlace } from './useSystemPlace';

function JumpsFromYou({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const current = useCurrentSystem();
  const { jumps, jumpsStatus } = useJumpRangeFilter(current, 'any');
  if (jumpsStatus !== 'ready') return null;
  const away = jumps?.get(systemId);
  return (
    <>
      {' · '}
      {away === undefined
        ? t('travel.starMap.panel.noRoute')
        : away === 0
          ? t('travel.starMap.panel.here')
          : t('travel.starMap.nearest.jumps', { count: away })}
    </>
  );
}

const SYSTEM_TABS = ['overview', 'pvp', 'stations', 'planets'] as const;
type SystemTab = (typeof SYSTEM_TABS)[number];

function systemTab(id: string | null): SystemTab {
  return SYSTEM_TABS.find((tab) => tab === id) ?? 'overview';
}

export function SystemInfoBody({
  systemId,
  security,
  regionId,
  regionName,
  systemName,
  signedIn,
}: {
  systemId: number;
  security: number | null;
  regionId: number | null | undefined;
  regionName: string | null | undefined;
  systemName: string;
  signedIn: boolean;
}) {
  const { t } = useTranslation();
  const place = useSystemPlace(systemId);
  const { isAvoided } = useAvoidSystem(systemId);
  const tabsId = useTabsId();
  const { search } = useLocation();
  const [tab, setTab] = useState(() => systemTab(parseInfoTab(search)));
  const pickTab = (id: string) => {
    const next = systemTab(id);
    setTab(next);
    getEntityInfoNavigator()?.setTab(next === 'overview' ? null : next);
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-text-dim">
          {security != null && <SecurityStatus security={security} />}
          {regionId != null && regionName && (
            <>
              {security != null && ' · '}
              <PlaceLink id={regionId}>{regionName}</PlaceLink>
            </>
          )}
          {place.constellation && ` · ${place.constellation}`}
          {place.sovereignty &&
            ` · ${t('placeInfo.system.heldBy', { alliance: place.sovereignty })}`}
          {signedIn && <JumpsFromYou systemId={systemId} />}
          {isAvoided && (
            <>
              {' · '}
              <span className="text-danger">{t('travel.starMap.panel.avoided')}</span>
            </>
          )}
        </p>
        <SetDestinationButton locationId={systemId} placeName={systemName} routeLink={null} />
      </div>
      <div>
        <Tabs
          tabsId={tabsId}
          label={systemName}
          value={tab}
          onChange={pickTab}
          tabs={[
            { id: 'overview', label: t('placeInfo.system.tabOverview') },
            { id: 'pvp', label: t('placeInfo.system.tabPvp') },
            { id: 'stations', label: t('placeInfo.stations') },
            { id: 'planets', label: t('placeInfo.planets') },
          ]}
        />
        <TabPanel tabsId={tabsId} tabId={tab} className="-mt-px md:min-h-[min(31.5rem,55dvh)]">
          {tab === 'overview' && (
            <div className="space-y-4">
              <ActivitySection systemId={systemId} />
              <div className="grid gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
                {signedIn && (
                  <div
                    className="border-t border-line pt-3"
                    aria-label={t('placeInfo.system.yours')}
                  >
                    <YoursHereFold systemId={systemId} />
                  </div>
                )}
                <NeighboursSection systemId={systemId} />
                <CostIndexSection systemId={systemId} security={security} />
              </div>
            </div>
          )}
          {tab === 'pvp' && <PvpTab systemId={systemId} />}
          {tab === 'stations' && (
            <div className="space-y-4">
              <StationsSection systemId={systemId} systemName={systemName} />
              <StructuresSection systemId={systemId} systemName={systemName} />
            </div>
          )}
          {tab === 'planets' && <PlanetsTab systemId={systemId} systemName={systemName} />}
        </TabPanel>
      </div>
    </div>
  );
}
