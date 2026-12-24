import { useCallback, useEffect, useMemo, useRef } from 'react';
import { buildKillStory, type KillStory, type NearbyKill } from '@/engine/losses/killStory';
import type { StarMapModel } from '@/engine/starMap/model';
import { isStreamMode } from '@/lib/streamMode';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillmailDetail } from '@/lib/zkillboard';
import { fetchRelatedKills } from '@/lib/zkillboardRelated';
import { useStarMapModel } from './starMap/useStarMapModel';

const ROWS = 7;
const STREAM_ROWS = 4;

async function loadSystem(systemId: number, time: number): Promise<NearbyKill[]> {
  const kills = await fetchRelatedKills(systemId, time);
  if (kills === null) throw new Error('zKillboard did not answer');
  return kills;
}

export function killStorySubject(killmailId: number, detail: KillmailDetail): NearbyKill | null {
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
  model: StarMapModel | null;
  load:
    | { status: 'loading' }
    | { status: 'failed'; retry: () => void }
    | { status: 'ready'; story: KillStory };
  coversArea: boolean;
  countedSystems: ReadonlySet<number>;
}

export function useKillStory(subject: NearbyKill): KillStoryData {
  const { systemId, time } = subject;
  const key = `${systemId}:${time}`;
  const mapLoad = useStarMapModel();
  const model = mapLoad.data ?? null;
  const neighbours = model?.neighbours.get(systemId);
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const system = useKeyedLoad(
    key,
    useCallback(() => loadSystem(systemId, time), [systemId, time])
  );
  const nextDoor = useKeyedLoad(
    system.status === 'ready' && neighbours !== undefined ? key : null,
    useCallback(async () => {
      const kills: NearbyKill[] = [];
      for (const id of neighbours ?? []) {
        if (!open.current) break;
        kills.push(...(await loadSystem(id, time)));
      }
      return kills;
    }, [neighbours, time])
  );

  const coversArea = nextDoor.status === 'ready';
  const story = useMemo(
    () =>
      system.data === undefined
        ? null
        : buildKillStory(subject, [...system.data, ...(nextDoor.data ?? [])], {
            maxRows: isStreamMode() ? STREAM_ROWS : ROWS,
          }),
    [subject, system.data, nextDoor.data]
  );
  const countedSystems = useMemo(
    () => new Set(story === null ? [] : [systemId, ...(coversArea ? (neighbours ?? []) : [])]),
    [story, systemId, coversArea, neighbours]
  );
  return {
    model,
    load:
      story !== null
        ? { status: 'ready', story }
        : system.status === 'failed'
          ? { status: 'failed', retry: system.retry }
          : { status: 'loading' },
    coversArea,
    countedSystems,
  };
}
