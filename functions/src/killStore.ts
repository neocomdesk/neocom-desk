import { gzipSync } from 'node:zlib';
import { runPool } from './asyncPool.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import {
  FIGHTS_R2_KEY,
  findFights,
  mergeFights,
  type FightKill,
  type FightList,
} from './fights.js';
import { readFeedHead, readKillFeed, type KillFeedDeps, type StoredKill } from './killFeed.js';
import {
  DAY_KILLS_SHARDS,
  KILL_STORE_R2_PREFIX,
  LATEST_KILLS_COVER_MS,
  LATEST_KILLS_SHARDS,
  dayKillsKey,
  dayKillsShardKey,
  latestKillsKey,
  latestKillsShardKey,
  type LatestKills,
} from './killStoreKeys.js';
import { addDays, dateRange } from './marketOpenPrices.js';
import {
  createR2Delete,
  createR2Get,
  createR2Put,
  r2ConfigFromEnv,
  type R2Delete,
  type R2Get,
  type R2Put,
} from './r2Client.js';
import { sleep } from './sleep.js';
import { DAY_MS, HOUR_MS, MINUTE_MS, utcDay, utcDayOf } from './timeConstants.js';

export const KILL_STORE_STATE_R2_KEY = `${KILL_STORE_R2_PREFIX}state.json`;
export const KILL_STORE_DAYS = 90;
export const FIRST_RUN_FILES = 20_000;
export const MAX_FILES_PER_RUN = 4_000;
const MAX_BACKLOG_FILES = 60_000;
const HEAD_LAG_FILES = 1_000;
const RECENT_DAYS_WRITE_EVERY_MS = 55 * MINUTE_MS;
const LATE_DAYS_WRITE_EVERY_MS = DAY_MS;
const HELD_AFTER_DAY_WRITE_MS = HOUR_MS;
const REPEAT_RUN_MS = 8 * MINUTE_MS;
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
  dayFileAt: number | null;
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

const isTimeOrNull = (value: unknown): value is number | null =>
  value === null || isFiniteNumber(value);

function parseState(raw: unknown): KillStoreState | null {
  if (raw === null) return null;
  if (isPlainRecord(raw)) {
    const { cursor, since, completeAt, recentDaysWrittenAt, lateDaysWrittenAt } = raw;
    const { prunedThrough, held } = raw;
    if (
      isFiniteNumber(cursor) &&
      isTimeOrNull(since) &&
      isTimeOrNull(completeAt) &&
      isFiniteNumber(recentDaysWrittenAt) &&
      isFiniteNumber(lateDaysWrittenAt) &&
      typeof prunedThrough === 'string' &&
      Array.isArray(held)
    ) {
      return {
        cursor,
        since,
        completeAt,
        recentDaysWrittenAt,
        lateDaysWrittenAt,
        prunedThrough,
        held: held as HeldKill[],
      };
    }
  }
  throw new Error(`${KILL_STORE_STATE_R2_KEY}: not a kill store run record`);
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
    const list = byKey.get(key);
    if (list) list.push(kill);
    else byKey.set(key, [kill]);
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
    const latest: LatestKills<StoredKill> = {
      completeAt: state.completeAt,
      since: state.since,
      kills,
    };
    await deps.put(key, gzipSync(JSON.stringify(latest)), LATEST_HEADERS);
  });
}

function fightKill(kill: StoredKill): FightKill {
  const party = (raw: StoredKill['victim']) => ({
    characterId: raw.character_id,
    corporationId: raw.corporation_id,
    allianceId: raw.alliance_id,
    shipTypeId: raw.ship_type_id,
  });
  return {
    killmailId: kill.killmail_id,
    time: Date.parse(kill.killmail_time),
    systemId: kill.solar_system_id,
    value: kill.zkb.totalValue,
    victim: party(kill.victim),
    attackers: kill.attackers.map(party),
  };
}

async function writeFights(deps: KillStoreDeps, state: KillStoreState, now: number): Promise<void> {
  const { completeAt } = state;
  if (completeAt === null) return;
  const windowStart = now - LATEST_KILLS_COVER_MS;
  const recent = mergeKills(
    [],
    state.held.map(({ kill }) => kill)
  )
    .map(fightKill)
    .filter((kill) => kill.time >= windowStart);
  const previous = await deps.get(FIGHTS_R2_KEY);
  const list: FightList = {
    completeAt,
    fights: mergeFights(
      isPlainRecord(previous) && Array.isArray(previous.fights)
        ? (previous.fights as FightList['fights'])
        : [],
      findFights(recent),
      windowStart
    ),
  };
  await deps.put(FIGHTS_R2_KEY, gzipSync(JSON.stringify(list)), LATEST_HEADERS);
}

async function pruneDays(deps: KillStoreDeps, prunedThrough: string, through: string) {
  const keys = dateRange(addDays(prunedThrough, 1), through).flatMap((date) =>
    Array.from({ length: DAY_KILLS_SHARDS }, (_, shard) => dayKillsShardKey(date, shard))
  );
  await runPool(keys, R2_CONCURRENCY, deps.remove);
}

function planDayWrites(stored: KillStoreState | null, now: number) {
  const yesterday = addDays(utcDay(now), -1);
  const lastRecent = stored?.recentDaysWrittenAt ?? 0;
  const lastLate = stored?.lateDaysWrittenAt ?? 0;
  const recentDue = now - lastRecent >= RECENT_DAYS_WRITE_EVERY_MS;
  const lateDue = now - lastLate >= LATE_DAYS_WRITE_EVERY_MS;
  const isRecent = (kill: StoredKill) => utcDayOf(kill.killmail_time) >= yesterday;
  return {
    isRecent,
    isDue: ({ kill, dayFileAt }: HeldKill) =>
      dayFileAt === null && (isRecent(kill) ? recentDue : lateDue),
    recentDaysWrittenAt: recentDue ? now : lastRecent,
    lateDaysWrittenAt: lateDue ? now : lastLate,
  };
}

function isStillNeeded({ kill, dayFileAt }: HeldKill, now: number): boolean {
  return (
    dayFileAt === null ||
    now - dayFileAt < HELD_AFTER_DAY_WRITE_MS ||
    now - Date.parse(kill.killmail_time) < LATEST_KILLS_COVER_MS
  );
}

export async function updateKillStore(deps: KillStoreDeps): Promise<KillStoreState> {
  const startedAt = deps.now();
  const oldestKept = utcDay(startedAt - KILL_STORE_DAYS * DAY_MS);
  const pruneThrough = addDays(oldestKept, -1);
  const stored = parseState(await deps.get(KILL_STORE_STATE_R2_KEY));
  if (stored?.completeAt && startedAt - stored.completeAt < REPEAT_RUN_MS) {
    console.info('Kill store is already up to date', { completeAt: stored.completeAt });
    return stored;
  }
  const head = await readFeedHead(deps);
  const place =
    stored === null ||
    head - stored.cursor > MAX_BACKLOG_FILES ||
    stored.cursor - head > HEAD_LAG_FILES
      ? { cursor: head - FIRST_RUN_FILES, since: null }
      : { cursor: stored.cursor, since: stored.since };
  const batch = await readKillFeed(deps, { ...place, head, maxFiles: MAX_FILES_PER_RUN });

  const fresh = batch.kills.map((kill): HeldKill => ({ kill, dayFileAt: null }));
  const held = [...(stored?.held ?? []), ...fresh].filter(({ kill }) => {
    const day = utcDayOf(kill.killmail_time);
    return day >= oldestKept && day <= utcDay(startedAt);
  });
  const plan = planDayWrites(stored, startedAt);
  const dayFiles = await writeDays(
    deps,
    held.filter(plan.isDue).map(({ kill }) => kill)
  );

  const state: KillStoreState = {
    cursor: batch.cursor,
    since: batch.since,
    completeAt: batch.completeAt ?? stored?.completeAt ?? null,
    recentDaysWrittenAt: plan.recentDaysWrittenAt,
    lateDaysWrittenAt: plan.lateDaysWrittenAt,
    prunedThrough: pruneThrough,
    held: held
      .map((entry) => (plan.isDue(entry) ? { ...entry, dayFileAt: startedAt } : entry))
      .filter((entry) => isStillNeeded(entry, startedAt)),
  };
  await writeLatest(deps, state, plan.isRecent);
  if (stored) await pruneDays(deps, stored.prunedThrough, pruneThrough);
  await deps.put(KILL_STORE_STATE_R2_KEY, gzipSync(JSON.stringify(state)), STATE_HEADERS);
  await writeFights(deps, state, startedAt).catch((error: unknown) => {
    console.warn('Fight list not written', { error });
  });
  console.info('Kill store updated', {
    newKills: fresh.length,
    behind: head - state.cursor,
    held: state.held.length,
    dayFiles,
    lost: batch.lost,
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
    sleepImpl: sleep,
    now: Date.now,
    regionOf: (systemId) => regions.get(systemId),
  });
}
