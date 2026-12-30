import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { InfoTooltip } from '@/components/ui';
import { PlaceLink } from '@/features/entities';
import { JumpsLink } from '@/features/route/JumpsLink';
import { formatList } from '@/lib/listFormat';
import { useNearestStation, useStoreHostNames } from './useNearestStation';

export function NearestStationLine({
  corporationId,
  replace,
  onNavigate,
}: {
  corporationId: number;
  replace?: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { loading, station, jumpsStatus } = useNearestStation(corporationId);
  const hosts = useStoreHostNames(corporationId);
  let text: ReactNode;
  if (jumpsStatus === 'no-origin') text = t('loyaltyStore.nearestStation.noOrigin');
  else if (station)
    text = (
      <Trans
        i18nKey="loyaltyStore.nearestStation.found"
        values={{ station: station.stationName }}
        components={{
          station: <PlaceLink id={station.stationId}>{station.stationName}</PlaceLink>,
        }}
      />
    );
  else if (loading || jumpsStatus === 'loading') text = t('loyaltyStore.nearestStation.loading');
  else text = t('loyaltyStore.nearestStation.noStation');
  return (
    <p data-testid="nearest-station" className="text-xs text-text-dim">
      {text}
      {jumpsStatus !== 'no-origin' && station && (
        <JumpsLink
          systemId={station.systemId}
          stationId={station.stationId}
          replace={replace}
          onNavigate={onNavigate}
        >
          {t('loyaltyStore.nearestStation.jumps', { count: station.jumps })}
        </JumpsLink>
      )}
      {hosts.length > 0 && (
        <span className="ml-1.5 inline-flex align-middle">
          <InfoTooltip
            glyph="info"
            label={t('loyaltyStore.nearestStation.hostsLabel')}
            content={t('loyaltyStore.nearestStation.hostedAt', { hosts: formatList(hosts) })}
          />
        </span>
      )}
    </p>
  );
}
