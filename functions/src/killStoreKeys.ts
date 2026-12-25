import { HOUR_MS } from './timeConstants.js';

export const KILL_STORE_R2_PREFIX = 'kills/';
export const LATEST_KILLS_SHARDS = 8;
export const DAY_KILLS_SHARDS = 16;

export const LATEST_KILLS_COVER_MS = 2 * HOUR_MS;

export interface LatestKills<Kill> {
  completeAt: number | null;
  since: number | null;
  kills: Kill[];
}

export function latestKillsShardKey(shard: number): string {
  return `${KILL_STORE_R2_PREFIX}latest/${shard}.json`;
}

export function latestKillsKey(regionId: number): string {
  return latestKillsShardKey(regionId % LATEST_KILLS_SHARDS);
}

export function dayKillsShardKey(date: string, shard: number): string {
  return `${KILL_STORE_R2_PREFIX}days/${date}/${shard}.json`;
}

export function dayKillsKey(date: string, regionId: number): string {
  return dayKillsShardKey(date, regionId % DAY_KILLS_SHARDS);
}
