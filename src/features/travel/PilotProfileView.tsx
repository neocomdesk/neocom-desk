import { ExternalLink } from '@/components/ui/ExternalLink';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CharacterAvatar } from '@/components/ui';
import { AllianceLink, CorporationLink } from '@/features/entities';
import { cx } from '@/lib/cx';
import { characterZkillUrl } from '@/lib/zkillboard';
import { PilotKillActivityView, PilotStandingLine } from './PilotKillActivity';
import { PilotShips } from './PilotShips';
import { PilotThreatBand } from './PilotThreatBand';
import { KillWeek } from '@/features/entities/systemInfo/KillWeek';
import { PilotKillmailsSection } from './PilotKillmailsSection';
import { ZkillRatioMeters, ZkillStatsSection } from './ZkillStatsSection';
import { type PilotProfile } from './pilotLookup';
import { AchievementLine } from '@/features/character/AchievementLine';
import { useAchievementParts } from '@/features/character/useCharacterAchievements';
import { usePilotFigures, usePilotProfileData, type PilotProfileData } from './usePilotProfile';

export function PilotThreatSection({
  profile,
  data,
}: {
  profile: PilotProfile;
  data: PilotProfileData;
}) {
  const { t } = useTranslation();
  const { threat, pilotStats, now, hereSpace, orgMatesHere, lossesUnreadable } = data;
  return (
    <>
      {threat && !threat.pending && (
        <PilotThreatBand
          verdict={threat.verdict}
          gangRatio={pilotStats?.gangRatio ?? null}
          nowMs={now}
          context={{ read: threat.read, hereSpace, orgMatesHere }}
        />
      )}
      {lossesUnreadable && (
        <p className="text-xs text-text-dim stream:hidden">
          {t('travel.pilot.threat.lossesUnknown')}
        </p>
      )}
      <PilotStandingLine
        characterId={profile.characterId}
        corporationId={profile.corporationId}
        allianceId={profile.allianceId}
      />
    </>
  );
}

export function PilotProfileView({ profile }: { profile: PilotProfile }) {
  const { t } = useTranslation();
  const data = usePilotProfileData(profile);
  const { stats, pilotStats, history, index, weekHours, zkillDown } = data;
  const figures = usePilotFigures(profile);

  return (
    <div className="@container/profile space-y-4">
      <PilotIdentity
        profile={profile}
        heading={<h2 className="text-xl font-semibold text-text">{profile.name}</h2>}
      >
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-text-dim">
          <span>
            {t('travel.pilot.securityStatus')}{' '}
            <b className="font-medium text-text tabular-nums">{figures.security}</b>
          </span>
          <span>
            {t('travel.pilot.age')} <b className="font-medium text-text">{figures.age}</b>
          </span>
          <ExternalLink href={characterZkillUrl(profile.characterId)}>
            {t('travel.pilot.zkillboard')}
          </ExternalLink>
        </p>
      </PilotIdentity>
      <PilotThreatSection profile={profile} data={data} />
      {zkillDown && <ZkillStatsSection stats={stats} onRetry={data.retryStats} />}
      <div
        className={cx(
          'grid gap-3',
          pilotStats !== null && '@3xl/profile:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]'
        )}
      >
        {pilotStats && (
          <div className="order-first h-full @3xl/profile:order-last">
            <ZkillRatioMeters stats={pilotStats} />
          </div>
        )}
        {!data.hideActivity && (
          <PilotKillActivityView history={history} onRetry={data.retryHistory} />
        )}
      </div>
      <PilotShips
        kills={history.kind === 'ready' ? history.kills : null}
        flown={pilotStats?.topShips ?? null}
        index={index}
      />
      {weekHours && <KillWeek weekHours={weekHours} subject="pilot" />}
      {!zkillDown && <ZkillStatsSection stats={stats} onRetry={data.retryStats} />}
      <PilotKillmailsSection characterId={profile.characterId} unknown={zkillDown} />
    </div>
  );
}

export function PilotIdentity({
  profile,
  heading,
  children,
}: {
  profile: PilotProfile;
  heading?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { allianceId } = profile;
  const corporationLabel =
    profile.corporationName ?? t('travel.pilot.unnamed', { id: profile.corporationId });
  const allianceLabel = (id: number) => profile.allianceName ?? t('travel.pilot.unnamed', { id });
  const achievementParts = useAchievementParts(profile.achievement);
  return (
    <div className="flex items-start gap-3">
      <CharacterAvatar characterId={profile.characterId} size="lg" alt={profile.name} />
      <div className="min-w-0 space-y-0.5">
        {heading}
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
          <span className="sr-only">{t('travel.pilot.corporation')}: </span>
          <CorporationLink id={profile.corporationId}>{corporationLabel}</CorporationLink>
          {allianceId !== null && (
            <>
              <span aria-hidden className="text-text-dim">
                ·
              </span>
              <span className="sr-only">{t('travel.pilot.alliance')}: </span>
              <AllianceLink id={allianceId}>{allianceLabel(allianceId)}</AllianceLink>
            </>
          )}
        </p>
        <AchievementLine parts={achievementParts} />
        {children}
      </div>
    </div>
  );
}
