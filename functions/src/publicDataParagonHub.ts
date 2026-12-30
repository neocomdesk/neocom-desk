import { runPool } from './asyncPool.js';
import { contentHash, gzipObjectBody } from './contractOfferObjects.js';
import { ESI_ROOT, esiGet } from './esiClient.js';
import { isPlainRecord } from './guards.js';
import {
  PARAGON_HUB_PREFIX,
  PARAGON_INDEX_KEY,
  packDesign,
  paragonShipKey,
  type PackedDesign,
  type ParagonIndexFile,
  type ParagonShipFile,
} from './paragonHubFiles.js';
import { applyPage, liveListings, type StoredListing } from './paragonHubListings.js';
import {
  createR2Delete,
  createR2Get,
  createR2Put,
  r2ConfigFromEnv,
  type R2Delete,
  type R2Get,
  type R2Put,
} from './r2Client.js';
import { DAY_MS } from './timeConstants.js';

export const PARAGON_STATE_KEY = `${PARAGON_HUB_PREFIX}state.json`;

const FIRST_CURSOR = '0';
const PAGE_LIMIT = 100;
const MAX_PAGES = 500;
const ENDED_LISTINGS_KEPT_MS = 6 * DAY_MS;
const DESIGN_CONCURRENCY = 10;
const UPLOAD_CONCURRENCY = 8;
const MAX_UNNAMED_SHARE = 0.02;
const MIN_KEPT_SHARE = 0.5;

const FILE_HEADERS = {
  'Content-Type': 'application/json',
  'Content-Encoding': 'gzip',
  'Cache-Control': 'public, max-age=300',
};
const STATE_HEADERS = { ...FILE_HEADERS, 'Cache-Control': 'no-store' };

interface ParagonState {
  cursor: string;
  syncedAt: number;
  listings: Map<string, StoredListing>;
  designs: Map<string, PackedDesign>;
  shipHashes: Map<number, string>;
  publishedListings: number;
}

export interface ParagonHubDeps {
  get: R2Get;
  put: R2Put;
  remove: R2Delete;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const entriesOf = <T>(value: unknown): [string, T][] =>
  isPlainRecord(value) ? (Object.entries(value) as [string, T][]) : [];

async function readState(get: R2Get): Promise<ParagonState> {
  const raw = await get(PARAGON_STATE_KEY);
  const doc = isPlainRecord(raw) ? raw : {};
  return {
    cursor: typeof doc.cursor === 'string' ? doc.cursor : FIRST_CURSOR,
    syncedAt: typeof doc.syncedAt === 'number' ? doc.syncedAt : 0,
    listings: new Map(entriesOf<StoredListing>(doc.listings)),
    designs: new Map(entriesOf<PackedDesign>(doc.designs)),
    shipHashes: new Map(entriesOf<string>(doc.shipHashes).map(([id, hash]) => [Number(id), hash])),
    publishedListings: typeof doc.publishedListings === 'number' ? doc.publishedListings : 0,
  };
}

async function writeState(put: R2Put, state: ParagonState): Promise<void> {
  const body = JSON.stringify({
    ...state,
    listings: Object.fromEntries(state.listings),
    designs: Object.fromEntries(state.designs),
    shipHashes: Object.fromEntries(state.shipHashes),
  });
  await put(PARAGON_STATE_KEY, gzipObjectBody(body), STATE_HEADERS);
}

function startOver(state: ParagonState): void {
  state.cursor = FIRST_CURSOR;
  state.syncedAt = 0;
  state.listings.clear();
}

async function readListings(
  state: ParagonState,
  now: number,
  fetchImpl: typeof fetch
): Promise<{ unreadable: number; stoppedBy: string | null }> {
  let unreadable = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = new URLSearchParams({ limit: String(PAGE_LIMIT), after: state.cursor });
    const result = await esiGet(`${ESI_ROOT}/paragon-hub/skinr?${query}`, { fetchImpl });
    const refusedCursor =
      result.kind === 'error' &&
      (result.status === 400 || result.status === 422) &&
      state.cursor !== FIRST_CURSOR;
    if (refusedCursor) {
      console.warn('Paragon Hub: ESI refused the stored cursor; reading every listing again');
      startOver(state);
      continue;
    }
    if (result.kind !== 'ok') return { unreadable, stoppedBy: result.kind };
    const body = isPlainRecord(result.body) ? result.body : {};
    if (!Array.isArray(body.listings)) return { unreadable, stoppedBy: 'unexpected body' };
    if (body.listings.length === 0) {
      state.syncedAt = now;
      return { unreadable, stoppedBy: null };
    }
    const next = isPlainRecord(body.cursor) ? body.cursor.after : undefined;
    if (typeof next !== 'string' || next === state.cursor) {
      return { unreadable, stoppedBy: 'no next cursor' };
    }
    unreadable += applyPage(state.listings, body.listings);
    state.cursor = next;
    if (result.budgetLow) return { unreadable, stoppedBy: 'low rate budget' };
  }
  return { unreadable, stoppedBy: 'too many pages' };
}

async function readNewDesigns(state: ParagonState, fetchImpl: typeof fetch): Promise<number> {
  const wanted = new Set([...state.listings.values()].map((listing) => listing.skinrId));
  for (const id of state.designs.keys()) if (!wanted.has(id)) state.designs.delete(id);
  const missing = [...wanted].filter((id) => !state.designs.has(id));
  let stop = false;
  await runPool(
    missing,
    DESIGN_CONCURRENCY,
    async (id) => {
      const result = await esiGet(`${ESI_ROOT}/cosmetics/skinr/${id}`, { fetchImpl });
      if (result.kind === 'backoff' || result.budgetLow) stop = true;
      const design = result.kind === 'ok' ? packDesign(result.body) : null;
      if (design !== null) state.designs.set(id, design);
    },
    () => stop
  );
  return missing.filter((id) => state.designs.has(id)).length;
}

function shipFiles(state: ParagonState): Map<number, ParagonShipFile> {
  const files = new Map<number, ParagonShipFile>();
  const entries = new Map<string, ParagonShipFile['designs'][number]>();
  const newestFirst = [...state.listings]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .sort(([, a], [, b]) => b.created - a.created);
  for (const [, { skinrId, seller, expires, quantity, price }] of newestFirst) {
    const design = state.designs.get(skinrId);
    if (!design) continue;
    let entry = entries.get(skinrId);
    if (!entry) {
      entry = { id: skinrId, ...design.look, listings: [] };
      entries.set(skinrId, entry);
      const file = files.get(design.shipTypeId) ?? { designs: [] };
      file.designs.push(entry);
      files.set(design.shipTypeId, file);
    }
    entry.listings.push({
      ...price,
      expires,
      quantity,
      ...(seller === design.look.creator ? {} : { seller }),
    });
  }
  return files;
}

async function publishFiles(
  deps: ParagonHubDeps,
  state: ParagonState,
  now: number
): Promise<{ written: number; ships: number }> {
  const files = shipFiles(state);
  const changed = [...files]
    .map(([typeId, file]) => ({ typeId, body: JSON.stringify(file) }))
    .map((ship) => ({ ...ship, hash: contentHash(ship.body) }))
    .filter(({ typeId, hash }) => state.shipHashes.get(typeId) !== hash);
  await runPool(changed, UPLOAD_CONCURRENCY, async ({ typeId, body, hash }) => {
    await deps.put(paragonShipKey(typeId), gzipObjectBody(body), FILE_HEADERS);
    state.shipHashes.set(typeId, hash);
  });
  const index: ParagonIndexFile = {
    updatedAt: now,
    ships: Object.fromEntries([...files].map(([typeId, file]) => [typeId, file.designs.length])),
  };
  await deps.put(PARAGON_INDEX_KEY, gzipObjectBody(JSON.stringify(index)), FILE_HEADERS);
  state.publishedListings = state.listings.size;
  const gone = [...state.shipHashes.keys()].filter((typeId) => !files.has(typeId));
  await runPool(gone, UPLOAD_CONCURRENCY, async (typeId) => {
    await deps.remove(paragonShipKey(typeId));
    state.shipHashes.delete(typeId);
  });
  return { written: changed.length, ships: files.size };
}

async function syncAndPublish(deps: ParagonHubDeps, state: ParagonState): Promise<void> {
  const now = (deps.now ?? Date.now)();
  const fetchImpl = deps.fetchImpl ?? fetch;
  if (state.syncedAt > 0 && now - state.syncedAt > ENDED_LISTINGS_KEPT_MS) startOver(state);

  const { unreadable, stoppedBy } = await readListings(state, now, fetchImpl);
  if (stoppedBy !== null) {
    throw new Error(
      `Paragon Hub: listings stopped (${stoppedBy}) with ${state.listings.size} read and ${unreadable} unreadable; nothing published, the next run carries on`
    );
  }
  state.listings = liveListings(state.listings, now);
  const newDesigns = await readNewDesigns(state, fetchImpl);

  const total = state.listings.size;
  const unnamed = [...state.listings.values()].filter((l) => !state.designs.has(l.skinrId)).length;
  if (total === 0 || total < state.publishedListings * MIN_KEPT_SHARE) {
    startOver(state);
    throw new Error(
      `Paragon Hub: listings shrank from ${state.publishedListings} to ${total}; nothing published, the next run reads them all again. If the drop is real, delete ${PARAGON_STATE_KEY}`
    );
  }
  if (unnamed > total * MAX_UNNAMED_SHARE) {
    throw new Error(
      `Paragon Hub: ${unnamed} of ${total} listings have designs ESI did not give; nothing published`
    );
  }
  const { written, ships } = await publishFiles(deps, state, now);
  console.info('Paragon Hub published', { listings: total, newDesigns, unnamed, ships, written });
  if (unreadable > 0) {
    throw new Error(`Paragon Hub: published without ${unreadable} listing(s) it could not read`);
  }
}

export async function publishParagonHub(deps: ParagonHubDeps): Promise<void> {
  const state = await readState(deps.get);
  try {
    await syncAndPublish(deps, state);
  } finally {
    await writeState(deps.put, state);
  }
}

export async function runPublicParagonHub(env: Record<string, string | undefined>): Promise<void> {
  const config = r2ConfigFromEnv(env);
  await publishParagonHub({
    get: createR2Get(config),
    put: createR2Put(config),
    remove: createR2Delete(config),
  });
}
