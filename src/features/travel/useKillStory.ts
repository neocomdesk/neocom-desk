import { useCallback, useMemo } from 'react';
import { buildKillStory, type KillStory, type NearbyKill } from '@/engine/losses/killStory';
import type { StarMapModel } from '@/engine/starMap/model';
import { isStreamMode } from '@/lib/streamMode';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillmailDetail } from '@/lib/zkillboard';
import { fetchRelatedKills } from '@/lib/zkillboardRelated';
import { useStarMapModel } from './starMap/useStarMapModel';

const ROWS = 7;
const STREAM_ROWS = 4;

async function loadHere(systemId: number, time: number): Promise<NearbyKill[]> {
  const kills = await fetchRelatedKills(systemId, time);
  if (kills === null) throw new Error('zKillboard did not answer');
  return kills;
}

async function loadNextDoor(systemIds: readonly number[], time: number): Promise<NearbyKill[]> {
  const kills: NearbyKill[] = [];
  for (const systemId of systemIds) kills.push(...(await loadHere(systemId, time)));
  return kills;
}

function subjectOf(killmailId: number, detail: KillmailDetail): NearbyKill | null {
  const time = Date.parse(detail.time ?? '');
  if (detail.systemId === null || !Number.isFinite(time)) return null;
  return {
    killmailId,
    time,
    systemId: detail.systemId,
    victim: {
      characterId: detail.victimParty.characterId,
      shipTypeId: detail.victim.ship_type_id,
      corporationId: detail.victimParty.corporationId,
    },
    victimName: null,
    attackerIds: (detail.attackers ?? []).flatMap(({ characterId }) => characterId ?? []),
    value: null,
    locationName: null,
  };
}

export interface KillStoryData {
  subject: NearbyKill;
  model: StarMapModel | null;
  story: KillStory | null;
  nextDoor: 'loading' | 'ready' | 'failed';
  failed: boolean;
  retry: () => void;
}

export function useKillStory(
  killmailId: number,
  detail: KillmailDetail | null
): KillStoryData | null {
  const subject = useMemo(
    () => (detail === null ? null : subjectOf(killmailId, detail)),
    [killmailId, detail]
  );
  const mapLoad = useStarMapModel();
  const model = mapLoad.data ?? null;
  const systemId = subject?.systemId ?? 0;
  const time = subject?.time ?? 0;
  const key = subject === null ? null : `${systemId}:${time}`;

  const here = useKeyedLoad(
    key,
    useCallback(() => loadHere(systemId, time), [systemId, time])
  );
  const mapSettled = mapLoad.status === 'ready' || mapLoad.status === 'failed';
  const around = useKeyedLoad(
    here.status === 'ready' && mapSettled ? key : null,
    useCallback(
      () => loadNextDoor(model?.neighbours.get(systemId) ?? [], time),
      [model, systemId, time]
    )
  );
  const story = useMemo(
    () =>
      subject === null || here.data === undefined
        ? null
        : buildKillStory(subject, [...here.data, ...(around.data ?? [])], {
            maxRows: isStreamMode() ? STREAM_ROWS : ROWS,
          }),
    [subject, here.data, around.data]
  );
  if (subject === null) return null;
  return {
    subject,
    model,
    story,
    nextDoor: around.status === 'ready' || around.status === 'failed' ? around.status : 'loading',
    failed: here.status === 'failed',
    retry: here.retry,
  };
}
