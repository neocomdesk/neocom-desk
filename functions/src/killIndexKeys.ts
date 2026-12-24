import { KILL_STORE_R2_PREFIX } from './killStoreKeys.js';

export const KILL_INDEX_R2_PREFIX = `${KILL_STORE_R2_PREFIX}index/`;

export const KILL_INDEX = {
  pilots: { shards: 1024, days: 180 },
  corporations: { shards: 1024, days: 90 },
  alliances: { shards: 256, days: 90 },
} as const;

export type KillIndexKind = keyof typeof KILL_INDEX;

export const KILL_INDEX_KINDS = Object.keys(KILL_INDEX) as KillIndexKind[];

export type LossRow = [
  killmailId: number,
  minute: number,
  systemId: number,
  shipTypeId: number,
  pilotAttackers: number,
  fit: number[],
  characterId: number,
  corporationId: number,
  allianceId: number,
];

export type KillRow = [
  killmailId: number,
  minute: number,
  systemId: number,
  victimShipTypeId: number,
  victimCorporationId: number,
  victimAllianceId: number,
  pilotAttackers: number,
  shipsFlown: number[],
];

export interface KillIndexEntry {
  losses: LossRow[];
  kills: KillRow[];
}

export interface KillIndexCoverage {
  from: string;
  through: string;
  missing: string[];
}

export interface KillIndexShard extends KillIndexCoverage {
  entries: Record<string, KillIndexEntry>;
}

export function killIndexShardKey(kind: KillIndexKind, shard: number): string {
  return `${KILL_INDEX_R2_PREFIX}${kind}/${shard}.json`;
}

export function killIndexKey(kind: KillIndexKind, id: number): string {
  return killIndexShardKey(kind, id % KILL_INDEX[kind].shards);
}
