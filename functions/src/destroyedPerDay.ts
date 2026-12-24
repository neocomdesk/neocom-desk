import type { Readable } from 'node:stream';
import { isPlainRecord } from './guards.js';
import { destroyedShardKey } from './destroyedKeys.js';
import { readKillmailTar } from './killmailArchive.js';
import { addDays } from './marketOpenPrices.js';

export const DESTROYED_WINDOW_DAYS = 400;

export type DestroyedTally = Map<number, number>;
export interface DestroyedFold {
  tally: DestroyedTally;
  killmails: number;
}
export type DestroyedShardTypes = Record<string, Record<string, number>>;

function bump(tally: DestroyedTally, typeId: unknown, quantity: unknown): void {
  if (!Number.isInteger(typeId) || typeof quantity !== 'number' || !(quantity > 0)) return;
  tally.set(typeId as number, (tally.get(typeId as number) ?? 0) + quantity);
}

function countItems(items: unknown, tally: DestroyedTally): void {
  if (!Array.isArray(items)) return;
  for (const item of items) {
    if (!isPlainRecord(item)) continue;
    bump(tally, item.item_type_id, item.quantity_destroyed);
    countItems(item.items, tally);
  }
}

export function countKillmail(killmail: unknown, tally: DestroyedTally): boolean {
  if (!isPlainRecord(killmail) || !isPlainRecord(killmail.victim)) return false;
  bump(tally, killmail.victim.ship_type_id, 1);
  countItems(killmail.victim.items, tally);
  return true;
}

export async function foldKillmailTar(tar: Readable): Promise<DestroyedFold> {
  const tally: DestroyedTally = new Map();
  const killmails = await readKillmailTar(tar, (killmail) => countKillmail(killmail, tally));
  return { tally, killmails };
}

export function mergeDestroyedDay(
  existing: Record<string, number> | undefined,
  date: string,
  count: number
): Record<string, number> {
  const cutoff = addDays(date, -(DESTROYED_WINDOW_DAYS - 1));
  const kept = Object.entries(existing ?? {}).filter(([d]) => d >= cutoff && d !== date);
  const days: [string, number][] = [...kept, [date, count]];
  return Object.fromEntries(days.sort(([a], [b]) => a.localeCompare(b)));
}

export function groupByShard(tally: DestroyedTally): Map<string, [number, number][]> {
  const byShard = new Map<string, [number, number][]>();
  for (const entry of tally) {
    const key = destroyedShardKey(entry[0]);
    const list = byShard.get(key);
    if (list) list.push(entry);
    else byShard.set(key, [entry]);
  }
  return byShard;
}
