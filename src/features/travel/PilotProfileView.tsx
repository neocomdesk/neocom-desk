import { fixed1 } from '@/lib/fixedFormat';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { useCallback, useMemo, useState } from 'react';
import { InfoFold } from '@/features/entities/systemInfo/InfoFold';
import { NO_DATA, StatTile } from '@/features/entities/systemInfo/StatTile';
import { countRecent } from '@/engine/pilotList/killActivity';
import { formatNumber } from '@/lib/numberLocale';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useTranslation } from 'react-i18next';
import { CharacterAvatar } from '@/components/ui';
import { AllianceLink, CorporationLink } from '@/features/entities';
import {
  needsDangerRatio,
  needsLossHistory,
  threatVerdict,
} from '@/engine/pilotList/threatVerdict';
import { cx } from '@/lib/cx';
import { useNow } from '@/lib/useNow';
import { characterZkillUrl, fetchPilotStats } from '@/lib/zkillboard';
import { PilotKillActivityView, PilotStandingLine } from './PilotKillActivity';
import { PilotShips } from './PilotShips';
import { threatInContext } from '@/engine/pilotList/threatContext';
import { PilotThreatBand } from './PilotThreatBand';
import { useHereSpace } from './useHereSpace';
import { useLocalThreatContext } from './localThreatContext';
import { KillWeek } from '@/features/entities/systemInfo/KillWeek';
import { usePilotIndex } from './usePilotIndex';
import { usePilotKillHistory } from './usePilotKillHistory';
import { usePilotLossTimes } from './usePilotLossTimes';
import { killerRatio } from './zkillFigures';
import { PilotKillmailsSection } from './PilotKillmailsSection';
import { ZkillRatioMeters, ZkillStatsSection } from './ZkillStatsSection';
import { pilotAge, type PilotProfile } from './pilotLookup';
import { AchievementLine } from '@/features/character/AchievementLine';
import { useAchievementParts } from '@/features/character/useCharacterAchievements';

export interface PilotProfileViewProps {
  profile: PilotProfile;
  inDialog?: boolean;
}

export function PilotProfileView(props: PilotProfileViewProps) {
  const { t } = useTranslation();
  const { characterId } = props.profile;
  const inDialog = props.inDialog ?? false;
  const [attempt, setAttempt] = useState(0);
  const loadStats = useCallback(() => fetchPilotStats(characterId), [characterId]);
  const stats = useKeyedLoad(`${characterId}:${attempt}`, loadStats).data ?? null;
  const { history, retry: retryHistory } = usePilotKillHistory(characterId);
  const index = usePilotIndex(characterId, props.profile.corporationId);
  const weekHours = index === null || index === 'loading' ? null : index.weekHours;
  const now = useNow();
  const ownSpace = useHereSpace().space;
  const reportSpace = useLocalThreatContext((state) => state.space);
  const hereSpace = reportSpace === undefined ? ownSpace : reportSpace;
  const orgMatesHere = useLocalThreatContext((state) => state.matesById.get(characterId) ?? null);
  const pilotStats = stats?.kind === 'stats' ? stats.stats : null;
  const zkillDown = stats?.kind === 'failed';
  const killsUnknown = zkillDown && history.kind === 'ready' && history.kills.length === 0;

  const needsLosses = history.kind === 'ready' && needsLossHistory(history.kills, now);
  const losses = usePilotLossTimes(characterId, needsLosses || inDialog);
  const lossesUnreadable =
    needsLosses &&
    (losses.kind === 'failed' || (losses.kind === 'ready' && losses.timesMs === null));

  const threat = useMemo(() => {
    if (history.kind !== 'ready' || lossesUnreadable || killsUnknown) return null;
    const verdict = threatVerdict({
      kills: history.kills,
      dangerRatio: pilotStats?.dangerRatio ?? null,
      killerRatio: pilotStats ? killerRatio(pilotStats) : null,
      lossTimesMs: losses.kind === 'ready' ? losses.timesMs : null,
      nowMs: now,
    });
    const waitingForRatios = stats === null && needsDangerRatio(history.kills, now);
    const waitingForLosses = needsLosses && losses.kind === 'loading';
    const read = threatInContext(verdict.level, history.kills, now, { hereSpace, orgMatesHere });
    return {
      verdict: { ...verdict, level: read.level },
      read,
      pending: waitingForRatios || waitingForLosses,
    };
  }, [
    history,
    pilotStats,
    stats,
    losses,
    needsLosses,
    lossesUnreadable,
    killsUnknown,
    now,
    hereSpace,
    orgMatesHere,
  ]);

  function retryStats() {
    setAttempt((n) => n + 1);
    if (history.kind === 'failed') retryHistory();
  }
  const hideActivity = killsUnknown || (zkillDown && history.kind === 'failed');

  return (
    <div className="@container/profile space-y-4">
      <PilotIdentity {...props} />
      {inDialog && (
        <PilotFigures
          profile={props.profile}
          killTimes={history.kind === 'ready' ? history.kills.map((kill) => kill.timeMs) : null}
          lossTimes={losses.kind === 'ready' ? losses.timesMs : null}
          nowMs={now}
        />
      )}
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
        characterId={characterId}
        corporationId={props.profile.corporationId}
        allianceId={props.profile.allianceId}
      />
      {zkillDown && <ZkillStatsSection stats={stats} onRetry={retryStats} />}
      {!inDialog && (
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
          {!hideActivity && <PilotKillActivityView history={history} onRetry={retryHistory} />}
        </div>
      )}
      <PilotShips
        kills={history.kind === 'ready' ? history.kills : null}
        flown={pilotStats?.topShips ?? null}
        index={index}
      />
      {inDialog && !hideActivity && (
        <PilotKillActivityView history={history} onRetry={retryHistory} />
      )}
      {inDialog && (pilotStats || weekHours) && (
        <InfoFold title={t('publicInfo.allTime')}>
          <div className="space-y-4">
            {pilotStats && <ZkillRatioMeters stats={pilotStats} />}
            {weekHours && <KillWeek weekHours={weekHours} subject="pilot" />}
            {pilotStats && <ZkillStatsSection stats={stats} onRetry={retryStats} />}
          </div>
        </InfoFold>
      )}
      {!inDialog && weekHours && <KillWeek weekHours={weekHours} subject="pilot" />}
      {!zkillDown && (!inDialog || stats?.kind !== 'stats') && (
        <ZkillStatsSection stats={stats} onRetry={retryStats} />
      )}
      <PilotKillmailsSection characterId={characterId} unknown={zkillDown} />
    </div>
  );
}

export default PilotProfileView;

function PilotFigures({
  profile,
  killTimes,
  lossTimes,
  nowMs,
}: {
  profile: PilotProfile;
  killTimes: readonly number[] | null;
  lossTimes: readonly number[] | null;
  nowMs: number;
}) {
  const { t } = useTranslation();
  const figures = usePilotFigures(profile);
  const recent = (times: readonly number[] | null) =>
    times === null ? NO_DATA : formatNumber(countRecent(times, nowMs));
  return (
    <div className="grid grid-cols-2 gap-3 @2xl/profile:grid-cols-4">
      <StatTile label={t('travel.pilot.securityStatus')} value={figures.security} />
      <StatTile label={t('travel.pilot.age')} value={figures.age} />
      <StatTile
        label={t('killReport.kills')}
        value={recent(killTimes)}
        valueClassName="text-isk-pos"
      />
      <StatTile
        label={t('killReport.losses')}
        value={recent(lossTimes)}
        valueClassName="text-isk-neg"
      />
    </div>
  );
}

function usePilotFigures(profile: PilotProfile) {
  const { t } = useTranslation();
  const [now] = useState(() => new Date());
  const age = pilotAge(profile.birthday, now);
  return {
    security:
      profile.securityStatus === null ? t('common.unknown') : fixed1(profile.securityStatus),
    age:
      age === null
        ? t('common.unknown')
        : t('travel.pilot.ageValue', {
            years: t('travel.pilot.years', { count: age.years }),
            days: t('travel.pilot.days', { count: age.days }),
          }),
  };
}

function PilotIdentity({ profile, inDialog = false }: PilotProfileViewProps) {
  const { t } = useTranslation();
  const figures = usePilotFigures(profile);
  const { allianceId } = profile;
  const corporationLabel =
    profile.corporationName ?? t('travel.pilot.unnamed', { id: profile.corporationId });
  const allianceLabel = (id: number) => profile.allianceName ?? t('travel.pilot.unnamed', { id });
  const achievementParts = useAchievementParts(profile.achievement);
  return (
    <div className="flex items-start gap-3">
      <CharacterAvatar characterId={profile.characterId} size="lg" alt={profile.name} />
      <div className="min-w-0 space-y-0.5">
        {!inDialog && <h2 className="text-xl font-semibold text-text">{profile.name}</h2>}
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
        {!inDialog && (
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
        )}
      </div>
    </div>
  );
}
