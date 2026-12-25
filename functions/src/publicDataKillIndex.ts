import type { Readable } from 'node:stream';
import { gzipSync } from 'node:zlib';
import { runPool } from './asyncPool.js';
import { isPlainRecord } from './guards.js';
import {
  KILL_INDEX,
  KILL_INDEX_KINDS,
  KILL_INDEX_R2_PREFIX,
  KILL_SUMMARY_DAYS,
  killIndexShardKey,
  killReportShardKey,
  killSummaryShardKey,
  type KillIndexCoverage,
  type KillIndexEntry,
  type KillIndexKind,
  type KillIndexShard,
  type KillReportShard,
  type KillSummaryShard,
} from './killIndexKeys.js';
import { groupReport, type ShipFacts } from './killGroupReport.js';
import {
  emptyKillIndexRows,
  indexKillmail,
  mergeEntries,
  summarizeEntries,
  type KillIndexRows,
} from './killIndexRows.js';
import {
  MIN_PLAUSIBLE_KILLMAILS,
  killmailArchiveUrl,
  openKillmailArchive,
  readKillmailTar,
} from './killmailArchive.js';
import { addDays, dateRange, previousUtcDate } from './marketOpenPrices.js';
import { isNpcCorporation } from './npcCorporation.js';
import { createR2Get, createR2Put, r2ConfigFromEnv, type R2Get, type R2Put } from './r2Client.js';

export const KILL_INDEX_STATE_R2_KEY = `${KILL_INDEX_R2_PREFIX}last-run.json`;
export const MAX_NEW_DAYS_PER_RUN = 30;
export const REREAD_DAYS = 7;
const LONGEST_DAYS = Math.max(...KILL_INDEX_KINDS.map((kind) => KILL_INDEX[kind].days));
const R2_CONCURRENCY = 32;
const STATE_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const SHARD_HEADERS = {
  'Content-Type': 'application/json',
  'Content-Encoding': 'gzip',
  'Cache-Control': 'public, max-age=3600',
};

export interface KillIndexDeps {
  get: R2Get;
  put: R2Put;
  now: () => number;
  openArchive: (url: string) => Promise<Readable | null>;
  shipFacts: ShipFacts;
  minKillmails?: number;
}

function parseState(raw: unknown): KillIndexCoverage | null {
  if (raw === null) return null;
  if (
    isPlainRecord(raw) &&
    typeof raw.from === 'string' &&
    typeof raw.through === 'string' &&
    Array.isArray(raw.missing)
  ) {
    return { from: raw.from, through: raw.through, missing: raw.missing as string[] };
  }
  throw new Error(`${KILL_INDEX_STATE_R2_KEY}: not a kill index run record`);
}

const windowStart = (latest: string, days: number): string => addDays(latest, -(days - 1));
const laterOf = (a: string, b: string): string => (a > b ? a : b);

function planRun(stored: KillIndexCoverage | null, latest: string) {
  const oldest = windowStart(latest, LONGEST_DAYS);
  if (stored === null || stored.through < oldest) {
    return { from: oldest, dates: dateRange(oldest, addDays(oldest, MAX_NEW_DAYS_PER_RUN - 1)) };
  }
  const end = addDays(stored.through, MAX_NEW_DAYS_PER_RUN);
  const recent = dateRange(
    laterOf(oldest, addDays(stored.through, 1 - REREAD_DAYS)),
    end < latest ? end : latest
  );
  const retried = stored.missing.filter((date) => date >= oldest && date < recent[0]);
  return { from: laterOf(oldest, stored.from), dates: [...retried, ...recent] };
}

async function readDays(deps: KillIndexDeps, dates: readonly string[], latest: string) {
  const rows = emptyKillIndexRows();
  const missing: string[] = [];
  let through: string | null = null;
  for (const date of dates) {
    const kinds = KILL_INDEX_KINDS.filter(
      (kind) => date >= windowStart(latest, KILL_INDEX[kind].days)
    );
    const archive = await deps.openArchive(killmailArchiveUrl(date));
    if (archive === null && date === latest) {
      console.info('Kill index: archive not posted yet', { date });
      continue;
    }
    const killmails =
      archive === null
        ? 0
        : await readKillmailTar(archive, (killmail) => indexKillmail(killmail, rows, kinds));
    if (killmails < (deps.minKillmails ?? MIN_PLAUSIBLE_KILLMAILS)) missing.push(date);
    through = date;
    console.info('Kill index day read', { date, killmails });
  }
  return { rows, missing, through };
}

async function readEntries(get: R2Get, key: string): Promise<Record<string, KillIndexEntry>> {
  const body = await get(key);
  if (body === null) return {};
  if (!isPlainRecord(body) || !isPlainRecord(body.entries)) {
    throw new Error(`${key}: not a kill index shard`);
  }
  return body.entries as Record<string, KillIndexEntry>;
}

async function writeKind(
  deps: KillIndexDeps,
  kind: KillIndexKind,
  rows: KillIndexRows[KillIndexKind],
  state: KillIndexCoverage,
  latest: string
): Promise<void> {
  const { shards, days } = KILL_INDEX[kind];
  const from = laterOf(state.from, windowStart(latest, days));
  if (from > state.through) return;
  const added = Array.from({ length: shards }, () => new Map<number, KillIndexEntry>());
  for (const [id, entry] of rows) added[id % shards].set(id, entry);
  await runPool([...added.entries()], R2_CONCURRENCY, async ([shard, fresh]) => {
    const key = killIndexShardKey(kind, shard);
    const body: KillIndexShard = {
      from,
      through: state.through,
      missing: state.missing.filter((date) => date >= from),
      entries: mergeEntries(await readEntries(deps.get, key), fresh, from),
    };
    await deps.put(key, gzipSync(JSON.stringify(body)), SHARD_HEADERS);
    if (kind !== 'pilots') {
      const report: KillReportShard = {
        ...body,
        entries: Object.fromEntries(
          Object.entries(body.entries)
            .filter(([id]) => !isNpcCorporation(Number(id)))
            .map(([id, entry]) => [id, groupReport(entry, state.through, deps.shipFacts)])
        ),
      };
      await deps.put(
        killReportShardKey(kind, shard),
        gzipSync(JSON.stringify(report)),
        SHARD_HEADERS
      );
      return;
    }
    const summary: KillSummaryShard = {
      through: state.through,
      entries: summarizeEntries(body.entries, windowStart(latest, KILL_SUMMARY_DAYS)),
    };
    await deps.put(killSummaryShardKey(shard), gzipSync(JSON.stringify(summary)), SHARD_HEADERS);
  });
}

export async function publishKillIndex(deps: KillIndexDeps): Promise<KillIndexCoverage | null> {
  const latest = previousUtcDate(new Date(deps.now()));
  const stored = parseState(await deps.get(KILL_INDEX_STATE_R2_KEY));
  if (stored !== null && stored.through >= latest) {
    console.info('Kill index is already up to date', { through: stored.through });
    return stored;
  }
  const { from, dates } = planRun(stored, latest);
  const { rows, missing, through } = await readDays(deps, dates, latest);
  if (through === null || through === stored?.through) return stored;

  const state: KillIndexCoverage = { from, through, missing };
  for (const kind of KILL_INDEX_KINDS) await writeKind(deps, kind, rows[kind], state, latest);
  await deps.put(KILL_INDEX_STATE_R2_KEY, JSON.stringify(state), STATE_HEADERS);
  console.info('Kill index published', { ...state, pilots: rows.pilots.size });
  const newlyMissing = missing.filter((date) => !stored?.missing.includes(date));
  if (newlyMissing.length > 0) {
    throw new Error(`Kill index: no usable killmail archive for ${newlyMissing.join(', ')}`);
  }
  return state;
}

export async function runKillIndex(
  env: Record<string, string | undefined>,
  shipFacts: ShipFacts
): Promise<void> {
  const config = r2ConfigFromEnv(env);
  await publishKillIndex({
    get: createR2Get(config),
    put: createR2Put(config),
    now: Date.now,
    openArchive: openKillmailArchive,
    shipFacts,
  });
}
