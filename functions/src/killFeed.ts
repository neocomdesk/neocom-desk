import { runPool } from './asyncPool.js';
import { ESI_USER_AGENT } from './esiClient.js';
import { isFiniteNumber, isId, isPlainRecord } from './guards.js';

const FEED_URL = 'https://r2z2.zkillboard.com/ephemeral';
const REQUEST_GAP_MS = 125;
const READ_CONCURRENCY = 6;
const READ_TIMEOUT_MS = 20_000;
const ESI_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

interface StoredParty {
  character_id?: number;
  corporation_id?: number;
  alliance_id?: number;
  ship_type_id?: number;
}

export interface StoredKill {
  killmail_id: number;
  killmail_time: string;
  solar_system_id: number;
  region_id: number;
  victim: StoredParty & { position?: { x: number; y: number; z: number } };
  attackers: (StoredParty & {
    weapon_type_id?: number;
    damage_done?: number;
    final_blow?: true;
  })[];
  zkb: { hash?: string; locationID?: number; totalValue?: number; npc?: true };
}

interface FeedFile {
  kill: StoredKill;
  uploadedAt: number;
}

export interface KillFeedBatch {
  kills: StoredKill[];
  cursor: number;
  since: number | null;
  completeAt: number | null;
  lost: number;
  stoppedBy: string | null;
}

interface KillFeedPlace {
  cursor: number;
  since: number | null;
  head: number;
  maxFiles: number;
}

export interface KillFeedDeps {
  fetchImpl: typeof fetch;
  sleepImpl: (ms: number) => Promise<void>;
  now: () => number;
  regionOf: (systemId: number) => number | undefined;
}

function partyOf(value: Record<string, unknown>): StoredParty {
  const party: StoredParty = {};
  for (const key of ['character_id', 'corporation_id', 'alliance_id', 'ship_type_id'] as const) {
    const id = value[key];
    if (isId(id)) party[key] = id;
  }
  return party;
}

function positionOf(value: unknown): StoredKill['victim']['position'] {
  if (!isPlainRecord(value)) return undefined;
  const { x, y, z } = value;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) ? { x, y, z } : undefined;
}

function attackerOf(value: Record<string, unknown>): StoredKill['attackers'][number] {
  return {
    ...partyOf(value),
    ...(isId(value.weapon_type_id) ? { weapon_type_id: value.weapon_type_id } : {}),
    ...(isFiniteNumber(value.damage_done) ? { damage_done: value.damage_done } : {}),
    ...(value.final_blow === true ? { final_blow: true as const } : {}),
  };
}

export function slimKill(
  body: unknown,
  regionOf: (systemId: number) => number | undefined
): StoredKill | null {
  if (!isPlainRecord(body) || !isPlainRecord(body.esi) || !isPlainRecord(body.zkb)) return null;
  const { esi, zkb } = body;
  const { killmail_id, killmail_time, solar_system_id, victim, attackers } = esi;
  if (!isId(killmail_id) || !isId(solar_system_id) || !isPlainRecord(victim)) return null;
  if (typeof killmail_time !== 'string' || !ESI_TIME.test(killmail_time)) return null;
  const position = positionOf(victim.position);
  return {
    killmail_id,
    killmail_time,
    solar_system_id,
    region_id: regionOf(solar_system_id) ?? 0,
    victim: { ...partyOf(victim), ...(position ? { position } : {}) },
    attackers: (Array.isArray(attackers) ? attackers : []).filter(isPlainRecord).map(attackerOf),
    zkb: {
      ...(typeof zkb.hash === 'string' ? { hash: zkb.hash } : {}),
      ...(isId(zkb.locationID) ? { locationID: zkb.locationID } : {}),
      ...(isFiniteNumber(zkb.totalValue) ? { totalValue: zkb.totalValue } : {}),
      ...(zkb.npc === true ? { npc: true as const } : {}),
    },
  };
}

function pacedReader({ fetchImpl, sleepImpl, now }: KillFeedDeps) {
  let nextStart = 0;
  return async (name: string): Promise<Response> => {
    const start = Math.max(now(), nextStart);
    nextStart = start + REQUEST_GAP_MS;
    if (start > now()) await sleepImpl(start - now());
    return fetchImpl(`${FEED_URL}/${name}.json`, {
      headers: { 'User-Agent': ESI_USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    });
  };
}

export async function readFeedHead(deps: KillFeedDeps): Promise<number> {
  const response = await pacedReader(deps)('sequence');
  if (!response.ok) throw new Error(`Kill feed head: HTTP ${response.status}`);
  const body: unknown = await response.json();
  if (!isPlainRecord(body) || !isId(body.sequence)) throw new Error('Kill feed head: no sequence');
  return body.sequence;
}

function uploadedMs(body: unknown, now: number): number {
  return isPlainRecord(body) && isId(body.uploaded_at) ? body.uploaded_at * 1000 : now;
}

export async function readKillFeed(
  deps: KillFeedDeps,
  { cursor, since, head, maxFiles }: KillFeedPlace
): Promise<KillFeedBatch> {
  const read = pacedReader(deps);
  const files = new Map<number, FeedFile | null>();
  let stoppedBy: string | null = null;

  const readFile = async (sequence: number): Promise<void> => {
    try {
      const response = await read(String(sequence));
      if (response.status === 404) {
        files.set(sequence, null);
      } else if (response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const kill = slimKill(body, deps.regionOf);
        files.set(sequence, kill && { kill, uploadedAt: uploadedMs(body, deps.now()) });
      } else {
        stoppedBy ??= `HTTP ${response.status}`;
      }
    } catch (error) {
      stoppedBy ??= String(error);
    }
  };

  const last = Math.max(cursor, Math.min(head, cursor + maxFiles));
  const sequences = Array.from({ length: Math.max(0, last - cursor) }, (_, i) => cursor + 1 + i);
  await runPool(sequences, READ_CONCURRENCY, readFile, () => stoppedBy !== null);

  let end = last;
  let caughtUpAt: number | null = null;
  while (stoppedBy === null && last >= head && end - cursor < maxFiles) {
    const askedAt = deps.now();
    await readFile(end + 1);
    const file = files.get(end + 1);
    if (file === null) caughtUpAt = askedAt;
    if (!file) break;
    end += 1;
  }

  const batch: KillFeedBatch = { kills: [], cursor, since, completeAt: null, lost: 0, stoppedBy };
  for (let sequence = cursor + 1; sequence <= end; sequence += 1) {
    const file = files.get(sequence);
    if (file === undefined) break;
    batch.cursor = sequence;
    if (file === null) {
      batch.lost += 1;
      batch.since = null;
      continue;
    }
    batch.since ??= file.uploadedAt;
    batch.completeAt = file.uploadedAt;
    batch.kills.push(file.kill);
  }
  if (caughtUpAt !== null) {
    batch.since ??= caughtUpAt;
    batch.completeAt = caughtUpAt;
  }
  return batch;
}
