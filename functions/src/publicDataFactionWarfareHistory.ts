import { json } from 'node:stream/consumers';
import { fetchEveRef, unpackBz2 } from './everefArchive.js';
import {
  heldBy,
  parseFactionWarfareState,
  parseWarSystems,
  withPastDays,
  type HeldDay,
} from './factionWarfareSnapshot.js';
import { addDays, dateRange, pickLastSnapshot } from './marketOpenPrices.js';
import {
  FACTION_WARFARE_STATE_R2_KEY,
  putFactionWarfareState,
} from './publicDataFactionWarfare.js';
import { createR2Get, createR2Put, r2ConfigFromEnv, type R2Get, type R2Put } from './r2Client.js';
import { utcDay } from './timeConstants.js';

const ARCHIVE_BASE = 'https://data.everef.net/faction-warfare-systems/history';
export const BACKFILL_DAYS = 30;
const DOWNLOAD_TIMEOUT_MS = 60_000;

export interface FactionWarfareHistoryDeps {
  get: R2Get;
  put: R2Put;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export interface FactionWarfareHistoryResult {
  added: string[];
  missing: string[];
}

export function factionWarfareDayIndexUrl(date: string): string {
  return `${ARCHIVE_BASE}/${date.slice(0, 4)}/${date}/index.json`;
}

async function readHeldDay(date: string, fetchImpl: typeof fetch): Promise<HeldDay | null> {
  const options = { fetchImpl, timeoutMs: DOWNLOAD_TIMEOUT_MS };
  const listing = await fetchEveRef(factionWarfareDayIndexUrl(date), options);
  const snapshot = listing && pickLastSnapshot(await listing.json(), date, '.json.bz2');
  const file = snapshot && (await fetchEveRef(snapshot.url, options));
  if (!file) return null;
  const systems = parseWarSystems(await json(unpackBz2(file)));
  if (systems === null) throw new Error(`EVE Ref faction warfare archive: unreadable ${date}`);
  return { date, held: heldBy(systems) };
}

export async function backfillFactionWarfare(
  deps: FactionWarfareHistoryDeps
): Promise<FactionWarfareHistoryResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const today = utcDay((deps.now ?? Date.now)());
  const state = parseFactionWarfareState(await deps.get(FACTION_WARFARE_STATE_R2_KEY));
  const saved = new Set(state.days.map((d) => d.date));
  const wanted = dateRange(addDays(today, 1 - BACKFILL_DAYS), addDays(today, -1)).filter(
    (date) => !saved.has(date)
  );
  const past: HeldDay[] = [];
  const missing: string[] = [];
  for (const date of wanted) {
    const day = await readHeldDay(date, fetchImpl);
    if (day === null) missing.push(date);
    else past.push(day);
  }
  if (past.length > 0) {
    await putFactionWarfareState(deps.put, withPastDays(state, past));
  }
  return { added: past.map((d) => d.date), missing };
}

export async function runFactionWarfareBackfill(
  env: Record<string, string | undefined>
): Promise<void> {
  const config = r2ConfigFromEnv(env);
  const { added, missing } = await backfillFactionWarfare({
    get: createR2Get(config),
    put: createR2Put(config),
  });
  console.log(`Faction warfare history: added ${added.length} days`);
  if (missing.length > 0) console.log(`Not in EVE Ref's archive: ${missing.join(', ')}`);
}
