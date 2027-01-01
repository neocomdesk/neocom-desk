import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { countRecent } from '@/engine/pilotList/killActivity';
import { InfoFold } from '@/features/entities/systemInfo/InfoFold';
import { KillWeek } from '@/features/entities/systemInfo/KillWeek';
import { NO_DATA, StatTile } from '@/features/entities/systemInfo/StatTile';
import { formatNumber } from '@/lib/numberLocale';
import { PILOT_LIST_PAGE_SIZE } from '@/lib/zkillboard';
import { PilotKillActivityView } from './PilotKillActivity';
import { PilotKillmailsSection } from './PilotKillmailsSection';
import { PilotIdentity, PilotThreatSection } from './PilotProfileView';
import { usePilotFigures, usePilotProfileData } from './usePilotProfile';
import { PilotShips } from './PilotShips';
import { ZkillRatioMeters, ZkillStatsSection } from './ZkillStatsSection';
import type { PilotProfile } from './pilotLookup';

export default function PilotProfileDialogView({
  profile,
  link,
}: {
  profile: PilotProfile;
  link?: ReactNode;
}) {
  const { t } = useTranslation();
  const data = usePilotProfileData(profile, true);
  const { stats, pilotStats, history, losses, index, weekHours, now, zkillDown } = data;
  const figures = usePilotFigures(profile);
  const recent = (timesMs: readonly number[] | null) => {
    if (timesMs === null) return NO_DATA;
    const count = countRecent(timesMs, now);
    return count >= PILOT_LIST_PAGE_SIZE
      ? `${formatNumber(PILOT_LIST_PAGE_SIZE)}+`
      : formatNumber(count);
  };

  return (
    <div className="@container/profile space-y-4">
      <PilotIdentity profile={profile}>{link}</PilotIdentity>
      <div className="grid grid-cols-2 gap-3 @2xl/profile:grid-cols-4">
        <StatTile label={t('travel.pilot.securityStatus')} value={figures.security} />
        <StatTile label={t('travel.pilot.age')} value={figures.ageYears} sub={figures.ageDays} />
        <StatTile
          label={t('killReport.kills')}
          value={recent(
            history.kind === 'ready' && !data.killsUnknown
              ? history.kills.map((kill) => kill.timeMs)
              : null
          )}
          valueClassName="text-isk-pos"
        />
        <StatTile
          label={t('killReport.losses')}
          value={recent(losses.kind === 'ready' ? losses.timesMs : null)}
          valueClassName="text-isk-neg"
        />
      </div>
      <PilotThreatSection profile={profile} data={data} />
      {zkillDown && <ZkillStatsSection stats={stats} onRetry={data.retryStats} />}
      {!data.hideActivity && (
        <PilotKillActivityView history={history} onRetry={data.retryHistory} />
      )}
      <PilotShips
        kills={history.kind === 'ready' ? history.kills : null}
        flown={pilotStats?.topShips ?? null}
        index={index}
      />
      {(pilotStats || weekHours) && (
        <InfoFold title={t('publicInfo.allTime')}>
          <div className="space-y-4">
            {pilotStats && <ZkillRatioMeters stats={pilotStats} />}
            {weekHours && <KillWeek weekHours={weekHours} subject="pilot" />}
            {pilotStats && <ZkillStatsSection stats={stats} onRetry={data.retryStats} />}
          </div>
        </InfoFold>
      )}
      {!zkillDown && !pilotStats && <ZkillStatsSection stats={stats} onRetry={data.retryStats} />}
      <PilotKillmailsSection characterId={profile.characterId} unknown={zkillDown} />
    </div>
  );
}
