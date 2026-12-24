import { Readable, pipeline } from 'node:stream';
import { gzipSync } from 'node:zlib';
import unbzip2Stream from 'unbzip2-stream';
import { runPool } from './asyncPool.js';
import { DESTROYED_R2_PREFIX } from './destroyedKeys.js';
import {
  DESTROYED_WINDOW_DAYS,
  MIN_PLAUSIBLE_KILLMAILS,
  foldKillmailTar,
  groupByShard,
  killmailArchiveUrl,
  mergeDestroyedDay,
  type DestroyedFold,
  type DestroyedShardTypes,
} from './destroyedPerDay.js';
import { ESI_USER_AGENT } from './esiClient.js';
import { isPlainRecord } from './guards.js';
import { addDays, dateRange, previousUtcDate } from './marketOpenPrices.js';
import { r2ConfigFromEnv } from './publicDataActiveWars.js';
import { createR2Get, createR2Put, type R2Get, type R2Put } from './r2Client.js';

export const DESTROYED_STATE_R2_KEY = `${DESTROYED_R2_PREFIX}last-run.json`;
const STATE_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const SHARD_HEADERS = {
  'Content-Type': 'application/json',
  'Content-Encoding': 'gzip',
  'Cache-Control': 'public, max-age=3600',
};
const WRITE_CONCURRENCY = 32;

export interface PublicDestroyedPerDayDeps {
  get: R2Get;
  put: R2Put;
  now?: () => number;
  foldUrlImpl?: (url: string) => Promise<DestroyedFold | null>;
}

async function foldUrl(url: string): Promise<DestroyedFold | null> {
  const response = await fetch(url, { headers: { 'User-Agent': ESI_USER_AGENT } });
  if (response.status === 404) return null;
  if (!response.ok || !response.body) {
    throw new Error(`EVE Ref killmail archive fetch failed: HTTP ${response.status}`);
  }
  const tar = pipeline(
    Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>),
    unbzip2Stream(),
    () => {}
  );
  return foldKillmailTar(tar);
}

async function publishDay(
  deps: PublicDestroyedPerDayDeps,
  date: string,
  { tally, killmails }: DestroyedFold
): Promise<void> {
  console.info('Destroyed per day fold', { date, killmails, types: tally.size });
  let written = 0;
  await runPool([...groupByShard(tally)], WRITE_CONCURRENCY, async ([key, entries]) => {
    const shard = await deps.get(key);
    const types: DestroyedShardTypes =
      isPlainRecord(shard) && isPlainRecord(shard.types)
        ? (shard.types as DestroyedShardTypes)
        : {};
    const merged: DestroyedShardTypes = { ...types };
    for (const [typeId, count] of entries) {
      merged[typeId] = mergeDestroyedDay(types[typeId], date, count);
    }
    const body = JSON.stringify({ types: merged });
    if (body === JSON.stringify({ types })) return;
    await deps.put(key, gzipSync(body), SHARD_HEADERS);
    written += 1;
  });
  await deps.put(DESTROYED_STATE_R2_KEY, JSON.stringify({ date }), STATE_HEADERS);
  console.info('Destroyed per day published', { date, written });
}

function unpublishedDates(state: unknown, latest: string): string[] {
  if (!isPlainRecord(state) || typeof state.date !== 'string') return [latest];
  const oldest = addDays(latest, -(DESTROYED_WINDOW_DAYS - 1));
  const next = addDays(state.date, 1);
  return dateRange(next > oldest ? next : oldest, latest);
}

export async function publishDestroyedPerDay(deps: PublicDestroyedPerDayDeps): Promise<boolean> {
  const latest = previousUtcDate(new Date((deps.now ?? Date.now)()));
  const dates = unpublishedDates(await deps.get(DESTROYED_STATE_R2_KEY), latest);
  if (dates.length === 0) {
    console.info('Destroyed per day already published', { date: latest });
    return false;
  }
  const unusable: string[] = [];
  let published = false;
  for (const date of dates) {
    const fold = await (deps.foldUrlImpl ?? foldUrl)(killmailArchiveUrl(date));
    if (fold === null && date === latest) {
      console.info('Destroyed per day not posted yet', { date });
    } else if (fold === null) {
      unusable.push(`${date}: no archive`);
    } else if (fold.killmails < MIN_PLAUSIBLE_KILLMAILS) {
      unusable.push(`${date}: ${fold.killmails} killmails`);
    } else {
      await publishDay(deps, date, fold);
      published = true;
    }
  }
  if (unusable.length > 0) {
    throw new Error(`Destroyed per day: nothing published for ${unusable.join(', ')}`);
  }
  return published;
}

export async function runPublicDestroyedPerDay(
  env: Record<string, string | undefined>
): Promise<void> {
  const config = r2ConfigFromEnv(env);
  await publishDestroyedPerDay({ get: createR2Get(config), put: createR2Put(config) });
}
