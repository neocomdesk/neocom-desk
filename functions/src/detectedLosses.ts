import type { Firestore } from 'firebase-admin/firestore';
import { fail } from './actorAuth.js';
import type { Caller } from './actorAuth.js';
import { boundedString, record } from './communities.js';
import { intIn } from './inputParse.js';
import { isAlreadyExists } from './firestoreErrors.js';
import type { KillmailFacts, ZkillRef } from './discordOfficerFeed.js';
import {
  killmailGrantOf,
  killmailSourceState,
  type KillmailSourceState,
} from './corpKillmailGrantDoc.js';
import {
  authorizeMember,
  authorizeSrpOfficer,
  softZkill,
  takesLossReports,
  type SrpDeps,
  type SrpFileDeps,
} from './srpStore.js';
import { withinWindow, type EsiKillmail, type SrpKillmailSource } from './srpKillmail.js';
import { takeFetchSlot } from './srpThrottle.js';
import { CORPS_COLLECTION, SRP_DETECTED_LOSSES } from './srpTypes.js';
import { DAY_MS } from './timeConstants.js';
import type { BookCall } from './corpTaxBook.js';

export const DETECTED_WINDOW_DAYS = 30;
export const DETECTED_WINDOW_MS = DETECTED_WINDOW_DAYS * DAY_MS;
export const MAX_REPORTED_LOSSES = 20;
export const POST_MAX_AGE_MS = DAY_MS;
const HASH = /^[0-9a-f]{40}$/;

export interface DetectedLoss {
  killmailId: number;
  hash: string;
  victimCharacterId: number | null;
  hullTypeId: number;
  solarSystemId: number;
  killedAt: number;
  value: number | null;
  source: 'zkillboard' | 'member' | 'corporation';
  detectedAt: number;
  expiresAt: Date;
}

export const detectedLossRef = (db: Firestore, corporationId: number, killmailId: number) =>
  db
    .collection(CORPS_COLLECTION)
    .doc(String(corporationId))
    .collection(SRP_DETECTED_LOSSES)
    .doc(String(killmailId));

export async function recordedIds(
  db: Firestore,
  corporationId: number,
  killmailIds: readonly number[]
): Promise<Set<number>> {
  if (killmailIds.length === 0) return new Set();
  const snaps = await db.getAll(...killmailIds.map((id) => detectedLossRef(db, corporationId, id)));
  return new Set(snaps.filter((snap) => snap.exists).map((snap) => Number(snap.id)));
}

export async function recordDetectedLoss(
  db: Firestore,
  corporationId: number,
  loss: Omit<DetectedLoss, 'expiresAt'>
): Promise<boolean> {
  try {
    await detectedLossRef(db, corporationId, loss.killmailId).create({
      ...loss,
      expiresAt: new Date(loss.killedAt + DETECTED_WINDOW_MS),
    });
    return true;
  } catch (err) {
    if (isAlreadyExists(err)) return false;
    throw err;
  }
}

export interface ReportedLoss {
  killmailId: number;
  hash: string;
}

export function parseReportedLosses(data: unknown): ReportedLoss[] {
  const list = record(data).losses;
  if (!Array.isArray(list) || list.length > MAX_REPORTED_LOSSES) {
    fail('invalid-argument', 'losses must be a short list', 'bad-losses');
  }
  const parsed = list.map((entry) => {
    const item = record(entry);
    const hash = boundedString(item.hash, 'hash', 40);
    if (!HASH.test(hash)) fail('invalid-argument', 'hash is not a killmail hash', 'bad-hash');
    return { killmailId: intIn(item.killmailId, 'killmailId', 1, Number.MAX_SAFE_INTEGER), hash };
  });
  return [...new Map(parsed.map((loss) => [loss.killmailId, loss])).values()];
}

export interface LossDeps extends Pick<SrpDeps, 'db' | 'now'> {
  killmails: SrpKillmailSource;
  lossPost?: (corporationId: number, ref: ZkillRef, facts: KillmailFacts) => Promise<void>;
  log?: (message: string, data?: Record<string, unknown>) => void;
}

export async function recordAndPostLoss(
  deps: LossDeps,
  corporationId: number,
  { killmailId, hash }: ReportedLoss,
  km: EsiKillmail,
  source: DetectedLoss['source'],
  postFrom = 0
): Promise<boolean> {
  const now = deps.now();
  const { characterId, shipTypeId } = km.victim;
  const { totalValue: value } = await softZkill(deps.killmails, killmailId);
  const created = await recordDetectedLoss(deps.db, corporationId, {
    killmailId,
    hash,
    victimCharacterId: characterId,
    hullTypeId: shipTypeId,
    solarSystemId: km.solarSystemId,
    killedAt: km.killedAt,
    value,
    source,
    detectedAt: now,
  });
  if (created && km.killedAt >= postFrom && now - km.killedAt <= POST_MAX_AGE_MS) {
    await deps
      .lossPost?.(
        corporationId,
        { killmailId, hash, value },
        {
          victimCharacterId: characterId,
          victimCorporationId: corporationId,
          shipTypeId,
          systemId: km.solarSystemId,
          killedAt: km.killedAt,
        }
      )
      .catch(() => deps.log?.('Detected loss Discord post failed', { corporationId }));
  }
  return created;
}

export type ReportDeps = SrpFileDeps & LossDeps;

export async function reportLosses(
  deps: ReportDeps,
  caller: Caller,
  call: BookCall,
  losses: readonly ReportedLoss[]
): Promise<{ recorded: number }> {
  const member = await authorizeMember(deps, caller, call);
  const { corporationId } = member;
  if (!(await takesLossReports(deps, corporationId))) return { recorded: 0 };
  const known = await recordedIds(
    deps.db,
    corporationId,
    losses.map((l) => l.killmailId)
  );
  const fresh = losses.filter((l) => !known.has(l.killmailId));
  if (fresh.length === 0) return { recorded: 0 };
  const now = deps.now();
  let recorded = 0;
  for (const { killmailId, hash } of fresh) {
    await takeFetchSlot(deps, corporationId, member.characterId);
    const km = await deps.killmails.killmail(killmailId, hash).catch(() => null);
    if (
      !km ||
      km.victim.characterId !== member.characterId ||
      km.victim.corporationId !== corporationId ||
      !withinWindow(km.killedAt, now, DETECTED_WINDOW_DAYS)
    ) {
      continue;
    }
    if (await recordAndPostLoss(deps, corporationId, { killmailId, hash }, km, 'member')) {
      recorded += 1;
    }
  }
  return { recorded };
}

export const DETECTED_LIST_LIMIT = 100;

export interface DetectedLossRow {
  killmailId: number;
  hash: string;
  victimCharacterId: number | null;
  hullTypeId: number;
  solarSystemId: number;
  killedAt: number;
  value: number | null;
}

export async function listDetectedLosses(
  deps: SrpDeps,
  caller: Caller,
  call: BookCall
): Promise<{ losses: DetectedLossRow[]; capped: boolean; killmailSource: KillmailSourceState }> {
  const access = await authorizeSrpOfficer(deps, caller, call, 'edit');
  const grant = await killmailGrantOf(deps.db, call.corporationId);
  const snap = await deps.db
    .collection(CORPS_COLLECTION)
    .doc(String(call.corporationId))
    .collection(SRP_DETECTED_LOSSES)
    .where('killedAt', '>=', deps.now() - DETECTED_WINDOW_MS)
    .orderBy('killedAt', 'desc')
    .limit(DETECTED_LIST_LIMIT)
    .get();
  return {
    losses: snap.docs.map((doc) => {
      const data = doc.data() as DetectedLoss;
      return {
        killmailId: Number(doc.id),
        hash: data.hash,
        victimCharacterId: data.victimCharacterId,
        hullTypeId: data.hullTypeId,
        solarSystemId: data.solarSystemId,
        killedAt: data.killedAt,
        value: data.value,
      };
    }),
    capped: snap.size === DETECTED_LIST_LIMIT,
    killmailSource: killmailSourceState(grant, access.isDirector, deps.now()),
  };
}
