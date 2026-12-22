import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Spinner } from '@/components/ui';
import { FilterChip } from '@/components/ui/FilterChip';
import * as Icon from '@/components/ui/icons';
import { serviceCounts } from '@/engine/starMap/stationServices';
import { CorporationLogoGlyph } from '@/features/character/CorporationLogoGlyph';
import { loadSystemStations, STATION_SERVICES, type SystemStation } from '@/features/places';
import { cx } from '@/lib/cx';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadAgents } from '@/sde/agents';
import type { StationServiceKey } from '@/sde/marketTypes';
import { loadNpcCorporations } from '@/sde/npcCorporations';
import { CorporationLink, PlaceLink } from '../EntityLink';
import { InfoSection } from './InfoSection';
import { NO_DATA } from './StatTile';
import { withoutSystemName } from './withoutSystemName';

const TABLE_CLASS =
  'lg:grid lg:grid-cols-[minmax(0,1fr)_repeat(5,auto)_auto] lg:items-center lg:gap-x-3';
const TABLE_ROW_CLASS = 'lg:col-span-full lg:grid lg:grid-cols-subgrid lg:items-center';

function byName(a: SystemStation, b: SystemStation): number {
  return a.name.localeCompare(b.name, undefined, { numeric: true });
}

export function StationsSection({
  systemId,
  systemName,
}: {
  systemId: number;
  systemName: string;
}) {
  const { t } = useTranslation();
  const load = useAsyncLoad(loadSystemStations);
  const corporationsLoad = useAsyncLoad(loadNpcCorporations);
  const agentsLoad = useAsyncLoad(loadAgents);
  const corporations = corporationsLoad.data;
  const agents = agentsLoad.data;
  const failedDetails = [corporationsLoad, agentsLoad].filter((l) => l.status === 'failed');
  const [picked, setPicked] = useState<readonly StationServiceKey[]>([]);
  const stations = useMemo(
    () => [...(load.data?.get(systemId) ?? [])].sort(byName),
    [load.data, systemId]
  );
  const agentLevels = useMemo(() => {
    const levels = new Map<number, number[]>();
    for (const agent of agents?.agents ?? [])
      levels.set(agent.stationId, [...(levels.get(agent.stationId) ?? []), agent.level]);
    return levels;
  }, [agents]);
  const counts = serviceCounts(stations, STATION_SERVICES);
  const shown = stations.filter((s) => picked.every((service) => s.services.includes(service)));
  const toggle = (service: StationServiceKey) =>
    setPicked((current) =>
      current.includes(service) ? current.filter((s) => s !== service) : [...current, service]
    );
  const serviceName = (service: StationServiceKey) =>
    t(`travel.starMap.nearest.service.${service}`);
  const agentsText = (stationId: number) => {
    const levels = agentLevels.get(stationId);
    if (!levels) return null;
    const lowest = Math.min(...levels);
    const highest = Math.max(...levels);
    return t('placeInfo.system.agentLevels', {
      agents: levels.length,
      levels: lowest === highest ? lowest : `${lowest}–${highest}`,
    });
  };

  let body;
  if (load.status === 'failed') {
    body = (
      <p role="alert" className="flex flex-wrap items-center gap-2 text-sm">
        {t('placeInfo.system.stationsFailed')}
        <Button size="sm" onClick={load.retry}>
          {t('common.retry')}
        </Button>
      </p>
    );
  } else if (load.status === 'loading') {
    body = <Spinner size="sm" showLabel className="text-sm" />;
  } else if (stations.length === 0) {
    body = <p className="text-sm text-text-dim">{t('placeInfo.system.noStations')}</p>;
  } else {
    body = (
      <div className={TABLE_CLASS}>
        <div className={cx(TABLE_ROW_CLASS, 'mb-2')}>
          <span aria-hidden="true" className="hidden text-xs text-text-dim lg:block">
            {t('placeInfo.system.filterServices')}
          </span>
          <div
            role="group"
            aria-label={t('placeInfo.system.filterServices')}
            className="flex flex-wrap gap-1.5 lg:contents"
          >
            {STATION_SERVICES.map((service) => {
              const count = counts.get(service) ?? 0;
              return (
                <span key={service} className="lg:justify-self-center">
                  <FilterChip
                    label={serviceName(service)}
                    count={count}
                    selected={picked.includes(service)}
                    disabled={count === 0 && !picked.includes(service)}
                    onToggle={() => toggle(service)}
                  />
                </span>
              );
            })}
          </div>
          <span aria-hidden="true" className="hidden text-right text-xs text-text-dim lg:block">
            {t('placeInfo.agents')}
          </span>
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-text-dim lg:col-span-full">
            {t('placeInfo.system.noStationsWithServices')}
          </p>
        ) : (
          <ul className={cx(TABLE_ROW_CLASS, 'grid gap-2 md:grid-cols-2 lg:gap-y-0')}>
            {shown.map((station) => {
              const owner =
                station.ownerCorporationId === undefined
                  ? undefined
                  : corporations?.corporationById(station.ownerCorporationId);
              const agentsHere = agentsText(station.id);
              return (
                <li
                  key={station.id}
                  className={cx(
                    TABLE_ROW_CLASS,
                    'max-lg:rounded-xs max-lg:border max-lg:border-line max-lg:bg-panel-2 max-lg:p-2 lg:border-t lg:border-line lg:py-1.5'
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CorporationLogoGlyph
                      characterId={null}
                      corporationId={station.ownerCorporationId}
                      size="md"
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm">
                        <PlaceLink id={station.id}>
                          {withoutSystemName(station.name, systemName)}
                        </PlaceLink>
                      </p>
                      {owner && (
                        <p className="text-xs">
                          <CorporationLink id={owner.id}>{owner.name}</CorporationLink>
                        </p>
                      )}
                    </div>
                  </div>
                  {STATION_SERVICES.map((service) => (
                    <span key={service} className="hidden justify-center lg:flex">
                      {station.services.includes(service) ? (
                        <>
                          <Icon.Done
                            aria-hidden="true"
                            size={Icon.ICON_SIZE.md}
                            className="text-success"
                          />
                          <span className="sr-only">{serviceName(service)}</span>
                        </>
                      ) : (
                        <span aria-hidden="true" className="text-text-dim">
                          {NO_DATA}
                        </span>
                      )}
                    </span>
                  ))}
                  <span className="hidden text-right text-xs tabular-nums lg:block">
                    {agentsHere && <span className="sr-only">{t('placeInfo.agents')} </span>}
                    {agentsHere ?? (agents && <span aria-hidden="true">{NO_DATA}</span>)}
                  </span>
                  <div className="mt-1.5 text-xs text-text-dim lg:hidden">
                    <p>{station.services.map(serviceName).join(' · ')}</p>
                    {agentsHere && (
                      <p>
                        {t('placeInfo.agents')} <span className="text-text">{agentsHere}</span>
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }
  return (
    <InfoSection title={t('placeInfo.system.npcStations')} meta={stations.length || undefined}>
      {body}
      {failedDetails.length > 0 && stations.length > 0 && (
        <p role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-dim">
          {t('placeInfo.stationFailed')}
          <Button size="sm" onClick={() => failedDetails.forEach((l) => l.retry())}>
            {t('common.retry')}
          </Button>
        </p>
      )}
    </InfoSection>
  );
}
