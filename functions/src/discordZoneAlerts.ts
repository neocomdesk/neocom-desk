import type { Firestore } from 'firebase-admin/firestore';
import { ESI_BASE, esiGet } from './esiClient.js';
import { DISCORD_ZONE_WATCHES, dmDeviceId, dmToken } from './discordPersonalLink.js';
import { withDiscordDms } from './discordDmPush.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { esiNames } from './esiNames.js';
import { isFiniteNumber, isId, isPlainRecord } from './guards.js';
import { readZone, type ZoneHistoryPoint, type ZoneReading } from './priceZoneRule.js';
import {
  DEVICE_REGISTRATIONS_COLLECTION,
  readQuietHours,
  type PushSender,
} from './projectionStore.js';
import { suppressPush } from './quietHours.js';
import { utcDay } from './timeConstants.js';

export const ZONE_TYPES_PER_CHARACTER = 100;
export const ZONE_HISTORY_READS_PER_RUN = 200;
export const ZONE_WATCHES_PER_RUN = 200;
export const ZONE_READINGS = 'discordZoneReadings';

export interface ZoneInput {
  regionId: number;
  typeIds: number[];
}

interface ZoneWatch extends ZoneInput {
  characterId: number;
  seen: Record<string, ZoneReading['state']>;
  checkedDay: string;
}

export function parseZoneInput(raw: unknown): ZoneInput | null {
  if (!isPlainRecord(raw) || !isId(raw.regionId) || !Array.isArray(raw.typeIds)) return null;
  const typeIds = [...new Set(raw.typeIds.filter(isId))]
    .slice(0, ZONE_TYPES_PER_CHARACTER)
    .sort((a, b) => a - b);
  return typeIds.length === 0 ? null : { regionId: raw.regionId, typeIds };
}

export async function saveZoneWatch(
  db: Firestore,
  characterId: number,
  input: ZoneInput | null
): Promise<void> {
  const ref = db.collection(DISCORD_ZONE_WATCHES).doc(String(characterId));
  if (!input) {
    await ref.delete();
    return;
  }
  await db.runTransaction(async (tx) => {
    const held = (await tx.get(ref)).data() as ZoneWatch | undefined;
    const same = held?.regionId === input.regionId;
    if (same && held.typeIds.join() === input.typeIds.join()) return;
    const seen = same
      ? Object.fromEntries(
          Object.entries(held.seen).filter(([type]) => input.typeIds.includes(Number(type)))
        )
      : {};
    const watch: ZoneWatch = { characterId, ...input, seen, checkedDay: '' };
    tx.set(ref, watch);
  });
}

export interface HistoryRead {
  points: ZoneHistoryPoint[] | null;
  stop: boolean;
}

export async function fetchRegionHistory(
  regionId: number,
  typeId: number,
  fetchImpl: typeof fetch = fetch
): Promise<HistoryRead> {
  const got = await esiGet(`${ESI_BASE}/markets/${regionId}/history/?type_id=${typeId}`, {
    fetchImpl,
  });
  if (got.kind === 'backoff') return { points: null, stop: true };
  if (got.kind !== 'ok' || !Array.isArray(got.body)) return { points: null, stop: false };
  const points = got.body.filter(
    (p): p is ZoneHistoryPoint =>
      isPlainRecord(p) && typeof p.date === 'string' && isFiniteNumber(p.average)
  );
  return { points, stop: got.budgetLow };
}

export interface ZoneRunDeps {
  db: Firestore;
  now: () => number;
  push: PushSender;
  history: (regionId: number, typeId: number) => Promise<HistoryRead>;
  names?: (ids: readonly number[]) => Promise<Map<number, string>>;
  log: (message: string, data?: Record<string, unknown>) => void;
}

export interface ZoneRunSummary {
  watches: number;
  reads: number;
  sent: number;
}

async function readingsFor(
  deps: ZoneRunDeps,
  watch: ZoneWatch,
  today: string,
  budget: { left: number; stopped: boolean }
): Promise<Map<number, ZoneReading | null> | null> {
  const refs = watch.typeIds.map((type) =>
    deps.db.collection(ZONE_READINGS).doc(`${watch.regionId}_${type}`)
  );
  const snaps = await deps.db.getAll(...refs);
  const readings = new Map<number, ZoneReading | null>();
  let complete = true;
  for (const [index, typeId] of watch.typeIds.entries()) {
    const cached = snaps[index]?.data();
    if (cached?.day === today) {
      readings.set(typeId, cached.reading as ZoneReading | null);
      continue;
    }
    if (budget.stopped || budget.left === 0) {
      complete = false;
      continue;
    }
    budget.left--;
    const { points, stop } = await deps.history(watch.regionId, typeId);
    if (stop) budget.stopped = true;
    if (stop && points === null) {
      complete = false;
      continue;
    }
    const reading = points === null ? null : readZone(points, deps.now());
    readings.set(typeId, reading);
    await refs[index]!.set({ day: today, reading });
  }
  return complete ? readings : null;
}

async function sendZoneFires(
  deps: ZoneRunDeps,
  watch: ZoneWatch,
  today: string,
  fires: readonly { typeId: number; reading: ZoneReading }[]
): Promise<number> {
  if (fires.length === 0) return 0;
  const names = await (deps.names ?? esiNames)(fires.map((fire) => fire.typeId));
  let sent = 0;
  for (const { typeId, reading } of fires) {
    const name = names.get(typeId) ?? `Type ${typeId}`;
    await deps.push.send({
      token: dmToken(watch.characterId),
      data: {
        characterId: String(watch.characterId),
        eventId: 'priceZoneEntered',
        occurrenceKey: `${watch.characterId}:priceZoneEntered:${typeId}:${watch.regionId}:${today}`,
        title: `${name} is low`,
        body: `${Math.abs(reading.pct)}% under its 90-day median.`,
        fireAt: today,
      },
    });
    sent++;
  }
  return sent;
}

export async function runDiscordZoneAlerts(deps: ZoneRunDeps): Promise<ZoneRunSummary> {
  const now = deps.now();
  const today = utcDay(now);
  const due = await deps.db
    .collection(DISCORD_ZONE_WATCHES)
    .where('checkedDay', '<', today)
    .orderBy('checkedDay')
    .limit(ZONE_WATCHES_PER_RUN)
    .get();
  const budget = { left: ZONE_HISTORY_READS_PER_RUN, stopped: false };
  const summary: ZoneRunSummary = { watches: 0, reads: 0, sent: 0 };
  for (const doc of due.docs) {
    const watch = doc.data() as ZoneWatch;
    try {
      const device = await deps.db
        .collection(DEVICE_REGISTRATIONS_COLLECTION)
        .doc(dmDeviceId(watch.characterId))
        .get();
      const quiet = readQuietHours(device.get('quietHours'));
      if (suppressPush(now, quiet, undefined, 'priceZoneEntered')) continue;
      const readings = await readingsFor(deps, watch, today, budget);
      if (!readings) continue;
      const seen: ZoneWatch['seen'] = {};
      const fires: { typeId: number; reading: ZoneReading }[] = [];
      for (const typeId of watch.typeIds) {
        const reading = readings.get(typeId);
        const before = watch.seen[String(typeId)];
        const state = reading?.state ?? before;
        if (state !== undefined) seen[String(typeId)] = state;
        if (reading?.state === 'low' && before !== undefined && before !== 'low') {
          fires.push({ typeId, reading });
        }
      }
      summary.sent += await sendZoneFires(deps, watch, today, fires);
      await doc.ref.update({ seen, checkedDay: today });
      summary.watches++;
    } catch (err) {
      deps.log('Discord price zone check failed', {
        characterId: watch.characterId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  summary.reads = ZONE_HISTORY_READS_PER_RUN - budget.left;
  return summary;
}

const noDevicePush: PushSender = {
  send: async () => {
    throw new Error('Price zone alerts send only Discord DMs');
  },
};

export function runDiscordZoneAlertsJob(deps: DiscordFeedDeps): Promise<ZoneRunSummary> {
  return runDiscordZoneAlerts({
    db: deps.db,
    now: deps.now,
    push: withDiscordDms(noDevicePush, () => deps),
    history: (regionId, typeId) => fetchRegionHistory(regionId, typeId, deps.fetchImpl),
    log: deps.log,
  });
}
