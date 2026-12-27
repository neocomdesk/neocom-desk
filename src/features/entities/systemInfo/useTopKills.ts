import { useCallback } from 'react';
import { countTopKills, type TopCount, type TopKills } from '@/engine/route/topKills';
import { isNpcStationId, isStargateId } from '@/esi/locationIds';
import { resolveNames } from '@/features/character/names';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import type { ZkillRead } from '@/lib/zkillboard';
import type { SystemTopEntry, SystemTopLists } from '@/lib/zkillboardSystemStats';
import {
  getUniverseMoon,
  getUniversePlanet,
  getUniverseStargate,
  getUniverseStation,
} from '@/sde/universeRecords';
import type { SystemKillsLoad } from './useSystemKills';

export const TOP_WINDOWS = ['1h', '24h', '7d'] as const;
export type TopWindow = (typeof TOP_WINDOWS)[number];

export const TOP_ROWS = 5;
const LOCATION_CANDIDATES = TOP_ROWS * 2;

export interface TopKillLists {
  ships: readonly TopCount[];
  corporations: readonly SystemTopEntry[];
  locations: readonly SystemTopEntry[];
  capped: boolean;
}

async function locationName(id: number): Promise<string | null> {
  const reads = isStargateId(id)
    ? [getUniverseStargate]
    : isNpcStationId(id)
      ? [getUniverseStation]
      : [getUniversePlanet, getUniverseMoon];
  for (const read of reads) {
    const record = await read(id).catch(() => null);
    if (record?.data) return record.data.name;
  }
  return null;
}

async function named(counted: TopKills, capped: boolean): Promise<TopKillLists> {
  const corporations = counted.corporations.slice(0, TOP_ROWS);
  const locations = counted.locations.slice(0, LOCATION_CANDIDATES);
  const [corpNames, locationNames] = await Promise.all([
    resolveNames(corporations.map((entry) => entry.id)),
    Promise.all(locations.map((entry) => locationName(entry.id))),
  ]);
  return {
    ships: counted.ships,
    corporations: corporations.flatMap((entry) => {
      const name = corpNames.get(entry.id);
      return name ? [{ ...entry, name }] : [];
    }),
    locations: locations
      .flatMap((entry, i) => {
        const name = locationNames[i];
        return name ? [{ ...entry, name }] : [];
      })
      .slice(0, TOP_ROWS),
    capped,
  };
}

export function useTopKills(
  systemId: number,
  window: TopWindow,
  week: SystemTopLists,
  day: SystemKillsLoad
): AsyncLoad<ZkillRead<TopKillLists>> {
  const fromDay = window === '1h' || window === '24h';
  const dayRead = fromDay ? day.data : undefined;
  const load = useCallback(async (): Promise<ZkillRead<TopKillLists>> => {
    if (window === '7d') return { ok: true, value: { ...week, capped: false } };
    if (!dayRead) throw new Error('day kills not read');
    if (!dayRead.ok) return dayRead;
    const { kills, readAt, capped } = dayRead.value;
    const windowMs = window === '1h' ? HOUR_MS : DAY_MS;
    return { ok: true, value: await named(countTopKills(kills, readAt, windowMs), capped) };
  }, [window, week, dayRead]);
  const key = `${systemId}:${window}:${dayRead?.ok ? dayRead.value.readAt : (dayRead?.reason ?? '')}`;
  const top = useKeyedLoad(key, load, fromDay && dayRead === undefined);
  const retry = () => {
    if (fromDay) day.retry();
    top.retry();
  };
  if (top.status === 'failed') {
    return { status: 'ready', data: { ok: false, reason: 'http' }, retry };
  }
  return { ...top, retry };
}
