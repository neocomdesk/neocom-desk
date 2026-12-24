import { PassThrough, Readable, pipeline } from 'node:stream';
import { json } from 'node:stream/consumers';
import unbzip2Stream from 'unbzip2-stream';
import { ESI_USER_AGENT } from './esiClient.js';
import {
  FW_HISTORY_DAYS,
  heldBy,
  parseFactionWarfareState,
  parseWarSystems,
  withPastDays,
  type HeldDay,
} from './factionWarfareSnapshot.js';
import { addDays, dateRange, pickLastSnapshot } from './marketOpenPrices.js';
import {
  FACTION_WARFARE_STATE_HEADERS,
  FACTION_WARFARE_STATE_R2_KEY,
} from './publicDataFactionWarfare.js';
import { createR2Get, createR2Put, r2ConfigFromEnv, type R2Get, type R2Put } from './r2Client.js';
import { utcDay } from './timeConstants.js';

const ARCHIVE_BASE = 'https://data.everef.net/faction-warfare-systems/history';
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

async function fetchArchive(url: string, fetchImpl: typeof fetch): Promise<Response | null> {
  const response = await fetchImpl(url, {
    headers: { 'User-Agent': ESI_USER_AGENT },
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (response.status === 404) return null;
  if (!response.ok || !response.body) {
    throw new Error(`EVE Ref faction warfare archive: HTTP ${response.status} for ${url}`);
  }
  return response;
}

async function readHeldDay(date: string, fetchImpl: typeof fetch): Promise<HeldDay | null> {
  const listing = await fetchArchive(factionWarfareDayIndexUrl(date), fetchImpl);
  if (listing === null) return null;
  const snapshot = pickLastSnapshot(await listing.json(), date, '.json.bz2');
  if (snapshot === null) throw new Error(`EVE Ref faction warfare archive: no file for ${date}`);
  const file = await fetchArchive(snapshot.url, fetchImpl);
  if (file === null) return null;
  const compressed = Readable.fromWeb(
    file.body as import('node:stream/web').ReadableStream<Uint8Array>
  );
  const unpacked = pipeline(compressed, unbzip2Stream(), new PassThrough(), () => {});
  const systems = parseWarSystems(await json(unpacked));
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
  const wanted = dateRange(addDays(today, 1 - FW_HISTORY_DAYS), addDays(today, -1)).filter(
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
    await deps.put(
      FACTION_WARFARE_STATE_R2_KEY,
      JSON.stringify(withPastDays(state, past)),
      FACTION_WARFARE_STATE_HEADERS
    );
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
