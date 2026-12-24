import { gzipSync } from 'node:zlib';
import { runPool } from './asyncPool.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import { readFeedHead, readKillFeed, type KillFeedDeps, type StoredKill } from './killFeed.js';
import {
  DAY_KILLS_SHARDS,
  KILL_STORE_R2_PREFIX,
  LATEST_KILLS_SHARDS,
  dayKillsKey,
  dayKillsShardKey,
  latestKillsKey,
  latestKillsShardKey,
} from './killStoreKeys.js';
import { addDays, dateRange } from './marketOpenPrices.js';
import { r2ConfigFromEnv } from './publicDataActiveWars.js';
import {
  createR2Delete,
  createR2Get,
  createR2Put,
  type R2Delete,
  type R2Get,
  type R2Put,
} from './r2Client.js';
import { DAY_MS, HOUR_MS, MINUTE_MS, utcDay, utcDayOf } from './timeConstants.js';

export const KILL_STORE_STATE_R2_KEY = `${KILL_STORE_R2_PREFIX}state.json`;
export const KILL_STORE_DAYS = 90;
export const FIRST_RUN_FILES = 20_000;
export const MAX_FILES_PER_RUN = 4_000;
const MAX_BACKLOG_FILES = 60_000;
const RECENT_DAYS_WRITE_EVERY_MS = 55 * MINUTE_MS;
const LATE_DAYS_WRITE_EVERY_MS = DAY_MS;
const HELD_SINCE_SEEN_MS = 3 * HOUR_MS;
const HELD_SINCE_KILL_MS = 6 * HOUR_MS;
const R2_CONCURRENCY = 16;

const jsonHeaders = (cacheControl: string) => ({
  'Content-Type': 'application/json',
  'Content-Encoding': 'gzip',
  'Cache-Control': cacheControl,
});
const STATE_HEADERS = jsonHeaders('no-store');
const LATEST_HEADERS = jsonHeaders('public, max-age=120');
const DAY_HEADERS = jsonHeaders('public, max-age=300');

interface HeldKill {
  kill: StoredKill;
  seenAt: number;
  inDayFile: boolean;
}

export interface KillStoreState {
  cursor: number;
  since: number | null;
  completeAt: number | null;
  recentDaysWrittenAt: number;
  lateDaysWrittenAt: number;
  prunedThrough: string;
  held: HeldKill[];
}

export interface KillStoreDeps extends KillFeedDeps {
  get: R2Get;
  put: R2Put;
  remove: R2Delete;
}

function parseState(raw: unknown): KillStoreState | null {
  if (raw === null) return null;
  if (
    !isPlainRecord(raw) ||
    !isFiniteNumber(raw.cursor) ||
    !isFiniteNumber(raw.recentDaysWrittenAt) ||
    !isFiniteNumber(raw.lateDaysWrittenAt) ||
    typeof raw.prunedThrough !== 'string' ||
    !Array.isArray(raw.held)
  ) {
    throw new Error(`${KILL_STORE_STATE_R2_KEY}: not a kill store run record`);
  }
  return raw as unknown as KillStoreState;
}

function mergeKills(existing: readonly StoredKill[], added: readonly StoredKill[]): StoredKill[] {
  const byId = new Map([...existing, ...added].map((kill) => [kill.killmail_id, kill]));
  return [...byId.values()].sort((a, b) => b.killmail_id - a.killmail_id);
}

async function readDayKills(get: R2Get, key: string): Promise<StoredKill[]> {
  const body = await get(key);
  if (body === null) return [];
  if (!isPlainRecord(body) || !Array.isArray(body.kills)) throw new Error(`${key}: not a kill day`);
  return body.kills as StoredKill[];
}

async function writeDays(deps: KillStoreDeps, kills: readonly StoredKill[]): Promise<number> {
  const byKey = new Map<string, StoredKill[]>();
  for (const kill of kills) {
    const key = dayKillsKey(utcDayOf(kill.killmail_time), kill.region_id);
    byKey.set(key, [...(byKey.get(key) ?? []), kill]);
  }
  await runPool([...byKey], R2_CONCURRENCY, async ([key, added]) => {
    const merged = mergeKills(await readDayKills(deps.get, key), added);
    await deps.put(key, gzipSync(JSON.stringify({ kills: merged })), DAY_HEADERS);
  });
  return byKey.size;
}

async function writeLatest(
  deps: KillStoreDeps,
  state: KillStoreState,
  isRecent: (kill: StoredKill) => boolean
): Promise<void> {
  const shards = Array.from({ length: LATEST_KILLS_SHARDS }, (_, shard) => shard);
  await runPool(shards, R2_CONCURRENCY, async (shard) => {
    const key = latestKillsShardKey(shard);
    const kills = mergeKills(
      [],
      state.held
        .map(({ kill }) => kill)
        .filter((kill) => isRecent(kill) && latestKillsKey(kill.region_id) === key)
    );
    const body = JSON.stringify({ completeAt: state.completeAt, since: state.since, kills });
    await deps.put(key, gzipSync(body), LATEST_HEADERS);
  });
}

async function pruneDays(deps: KillStoreDeps, prunedThrough: string, through: string) {
  const keys = dateRange(addDays(prunedThrough, 1), through).flatMap((date) =>
    Array.from({ length: DAY_KILLS_SHARDS }, (_, shard) => dayKillsShardKey(date, shard))
  );
  await runPool(keys, R2_CONCURRENCY, deps.remove);
}

export async function updateKillStore(deps: KillStoreDeps): Promise<KillStoreState> {
  const startedAt = deps.now();
  const oldestKept = utcDay(startedAt - KILL_STORE_DAYS * DAY_MS);
  const pruneThrough = addDays(oldestKept, -1);
  const stored = parseState(await deps.get(KILL_STORE_STATE_R2_KEY));
  const head = await readFeedHead(deps);
  const lostPlace = stored === null || head - stored.cursor > MAX_BACKLOG_FILES;
  const batch = await readKillFeed(deps, {
    cursor: lostPlace ? head - FIRST_RUN_FILES : stored.cursor,
    head,
    maxFiles: MAX_FILES_PER_RUN,
  });

  const fresh = batch.kills
    .filter((kill) => utcDayOf(kill.killmail_time) >= oldestKept)
    .map((kill) => ({ kill, seenAt: startedAt, inDayFile: false }));
  const held = [...(stored?.held ?? []), ...fresh];
  const yesterday = addDays(utcDay(startedAt), -1);
  const isRecent = (kill: StoredKill) => utcDayOf(kill.killmail_time) >= yesterday;
  const lastRecent = stored?.recentDaysWrittenAt ?? 0;
  const lastLate = stored?.lateDaysWrittenAt ?? 0;
  const recentDue = startedAt - lastRecent >= RECENT_DAYS_WRITE_EVERY_MS;
  const lateDue = startedAt - lastLate >= LATE_DAYS_WRITE_EVERY_MS;
  const isDue = (kill: StoredKill) => (isRecent(kill) ? recentDue : lateDue);
  const dayFiles = await writeDays(
    deps,
    held.filter(({ kill, inDayFile }) => !inDayFile && isDue(kill)).map(({ kill }) => kill)
  );

  const continuous = (lostPlace ? null : stored.since) ?? batch.firstUploadedAt;
  const state: KillStoreState = {
    cursor: batch.cursor,
    since: batch.gapBefore ?? continuous,
    completeAt: batch.completeAt ?? stored?.completeAt ?? null,
    recentDaysWrittenAt: recentDue ? startedAt : lastRecent,
    lateDaysWrittenAt: lateDue ? startedAt : lastLate,
    prunedThrough: pruneThrough,
    held: held
      .map((entry) => (isDue(entry.kill) ? { ...entry, inDayFile: true } : entry))
      .filter(
        ({ kill, seenAt, inDayFile }) =>
          !inDayFile ||
          (startedAt - seenAt < HELD_SINCE_SEEN_MS &&
            startedAt - Date.parse(kill.killmail_time) < HELD_SINCE_KILL_MS)
      ),
  };
  await writeLatest(deps, state, isRecent);
  if (stored) await pruneDays(deps, stored.prunedThrough, pruneThrough);
  await deps.put(KILL_STORE_STATE_R2_KEY, gzipSync(JSON.stringify(state)), STATE_HEADERS);
  console.info('Kill store updated', {
    newKills: fresh.length,
    behind: head - state.cursor,
    held: state.held.length,
    dayFiles,
    since: state.since,
    completeAt: state.completeAt,
    stoppedBy: batch.stoppedBy,
  });
  if (batch.stoppedBy !== null) throw new Error(`Kill feed stopped early: ${batch.stoppedBy}`);
  return state;
}

export async function runKillStore(
  env: Record<string, string | undefined>,
  systems: readonly { id: number; regionId: number }[]
): Promise<void> {
  const config = r2ConfigFromEnv(env);
  const regions = new Map(systems.map((system) => [system.id, system.regionId]));
  await updateKillStore({
    get: createR2Get(config),
    put: createR2Put(config),
    remove: createR2Delete(config),
    fetchImpl: fetch,
    sleepImpl: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: Date.now,
    regionOf: (systemId) => regions.get(systemId),
  });
}
