import {
  HUB_SYSTEM_IDS,
  WORMHOLE_SHIP_SIZES,
  type TheraConnection,
  type TheraHub,
  type WormholeShipSize,
} from '@/engine/route/theraConnections';
import { STORM_KINDS, type MetaliminalStorm } from '@/engine/starMap/metaliminalStorms';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';
import { isRecord } from '@/engine/guards';
import { HOUR_MS } from '@/lib/age';

export const EVE_SCOUT_SIGNATURES_URL = 'https://api.eve-scout.com/v2/public/signatures';

export const EVE_SCOUT_OBSERVATIONS_URL = 'https://api.eve-scout.com/v2/public/observations';

export const EVE_SCOUT_CACHE_MS = 5 * 60 * 1000;
export const EVE_SCOUT_STORM_CACHE_MS = HOUR_MS;

type FeedResult<T> = ({ kind: 'ok'; fetchedAt: Date } & T) | { kind: 'unavailable' };

export type TheraConnectionsResult = FeedResult<{ connections: TheraConnection[] }>;
export type MetaliminalStormsResult = FeedResult<{ storms: MetaliminalStorm[] }>;

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function id(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

function hubOf(systemId: unknown): TheraHub | null {
  for (const [hub, hubId] of Object.entries(HUB_SYSTEM_IDS)) {
    if (systemId === hubId) return hub as TheraHub;
  }
  return null;
}

function shipSize(value: unknown): WormholeShipSize | null {
  return typeof value === 'string' && (WORMHOLE_SHIP_SIZES as readonly string[]).includes(value)
    ? (value as WormholeShipSize)
    : null;
}

export function parseEveScoutSignatures(body: unknown): TheraConnection[] {
  if (!Array.isArray(body)) return [];
  const connections: TheraConnection[] = [];
  for (const entry of body) {
    if (!isRecord(entry) || entry.signature_type !== 'wormhole') continue;
    const hub = hubOf(entry.out_system_id);
    const exitSystemId = id(entry.in_system_id);
    const expiresAt = typeof entry.expires_at === 'string' ? Date.parse(entry.expires_at) : NaN;
    const entryId = text(entry.id) ?? (typeof entry.id === 'number' ? String(entry.id) : null);
    if (hub === null || exitSystemId === null || Number.isNaN(expiresAt) || entryId === null) {
      continue;
    }
    connections.push({
      id: entryId,
      hub,
      hubSignature: text(entry.out_signature),
      exitSignature: text(entry.in_signature),
      exitSystemId,
      exitSystemName: text(entry.in_system_name),
      exitClass: text(entry.in_system_class),
      exitRegionName: text(entry.in_region_name),
      wormholeType: text(entry.wh_type),
      maxShipSize: shipSize(entry.max_ship_size),
      expiresAt,
    });
  }
  return connections;
}

export function parseEveScoutStorms(body: unknown): MetaliminalStorm[] | null {
  if (!Array.isArray(body)) return null;
  const entries = body.filter(isRecord).filter((entry) => entry.observation_category === 'storm');
  const storms: MetaliminalStorm[] = [];
  for (const entry of entries) {
    const systemId = id(entry.system_id);
    const type = text(entry.observation_type);
    const name = text(entry.display_name) ?? type;
    if (systemId === null || name === null) continue;
    const reportedAt = typeof entry.created_at === 'string' ? Date.parse(entry.created_at) : NaN;
    storms.push({
      id: text(entry.id) ?? `${systemId}:${name}`,
      kind: STORM_KINDS.find((kind) => type?.split('_')[0] === kind) ?? null,
      name,
      systemId,
      systemName: text(entry.system_name),
      reportedAt: Number.isNaN(reportedAt) ? null : reportedAt,
    });
  }
  return entries.length > 0 && storms.length === 0 ? null : storms;
}

function cachedFeed<T extends object>(
  url: string,
  ttlMs: number,
  parse: (body: unknown) => T | null
) {
  type Ok = Extract<FeedResult<T>, { kind: 'ok' }>;
  let cached: { at: number; result: Ok } | null = null;
  let inFlight: Promise<FeedResult<T>> | null = null;

  async function read(now: number): Promise<FeedResult<T>> {
    try {
      const response = await fetchWithTimeout(url);
      if (!response.ok) throw new Error(`EVE-Scout answered ${response.status}`);
      const parsed = parse(await response.json());
      if (parsed === null) throw new Error('EVE-Scout answered something unreadable');
      const result: Ok = { ...parsed, kind: 'ok', fetchedAt: new Date(now) };
      cached = { at: now, result };
      return result;
    } catch {
      return cached?.result ?? { kind: 'unavailable' };
    }
  }

  return {
    load(now: number): Promise<FeedResult<T>> {
      if (cached && now - cached.at <= ttlMs) return Promise.resolve(cached.result);
      inFlight ??= read(now).finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
    clear() {
      cached = null;
      inFlight = null;
    },
  };
}

const signatures = cachedFeed(EVE_SCOUT_SIGNATURES_URL, EVE_SCOUT_CACHE_MS, (body) => ({
  connections: parseEveScoutSignatures(body),
}));

const observations = cachedFeed(EVE_SCOUT_OBSERVATIONS_URL, EVE_SCOUT_STORM_CACHE_MS, (body) => {
  const storms = parseEveScoutStorms(body);
  return storms && { storms };
});

export function loadTheraConnections(now = Date.now()): Promise<TheraConnectionsResult> {
  return signatures.load(now);
}

export function loadMetaliminalStorms(now = Date.now()): Promise<MetaliminalStormsResult> {
  return observations.load(now);
}

export function clearEveScoutCache(): void {
  signatures.clear();
  observations.clear();
}
