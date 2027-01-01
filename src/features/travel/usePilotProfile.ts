import { fixed1 } from '@/lib/fixedFormat';
import { useCallback, useMemo, useState } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useTranslation } from 'react-i18next';
import {
  needsDangerRatio,
  needsLossHistory,
  threatVerdict,
} from '@/engine/pilotList/threatVerdict';
import { useNow } from '@/lib/useNow';
import { fetchPilotStats } from '@/lib/zkillboard';
import { threatInContext } from '@/engine/pilotList/threatContext';
import { useHereSpace } from './useHereSpace';
import { useLocalThreatContext } from './localThreatContext';
import { usePilotIndex } from './usePilotIndex';
import { usePilotKillHistory } from './usePilotKillHistory';
import { usePilotLossTimes } from './usePilotLossTimes';
import { killerRatio } from './zkillFigures';
import { pilotAge, type PilotProfile } from './pilotLookup';

export function usePilotProfileData(profile: PilotProfile, alwaysReadLosses = false) {
  const { characterId } = profile;
  const [attempt, setAttempt] = useState(0);
  const loadStats = useCallback(() => fetchPilotStats(characterId), [characterId]);
  const stats = useKeyedLoad(`${characterId}:${attempt}`, loadStats).data ?? null;
  const { history, retry: retryHistory } = usePilotKillHistory(characterId);
  const index = usePilotIndex(characterId, profile.corporationId);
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
  const losses = usePilotLossTimes(characterId, needsLosses || alwaysReadLosses);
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

  return {
    stats,
    pilotStats,
    retryStats,
    history,
    retryHistory,
    index,
    weekHours,
    now,
    hereSpace,
    orgMatesHere,
    losses,
    lossesUnreadable,
    zkillDown,
    killsUnknown,
    hideActivity: killsUnknown || (zkillDown && history.kind === 'failed'),
    threat,
  };
}

export type PilotProfileData = ReturnType<typeof usePilotProfileData>;

export function usePilotFigures(profile: PilotProfile) {
  const { t } = useTranslation();
  const [now] = useState(() => new Date());
  const age = pilotAge(profile.birthday, now);
  const years = age === null ? null : t('travel.pilot.years', { count: age.years });
  const days = age === null ? null : t('travel.pilot.days', { count: age.days });
  return {
    ageYears: years ?? t('common.unknown'),
    ageDays: days ?? undefined,
    security:
      profile.securityStatus === null ? t('common.unknown') : fixed1(profile.securityStatus),
    age: age === null ? t('common.unknown') : t('travel.pilot.ageValue', { years, days }),
  };
}
