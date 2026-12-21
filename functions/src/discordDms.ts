import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { chunk, IN_QUERY_LIMIT } from './chunk.js';
import type { LateNotice } from './corpTaxBookLateNotice.js';
import { findDiscordApp } from './discordApps.js';
import { installRef } from './discordInstallStore.js';
import { DISCORD_LINKS, type DiscordInstall } from './discordInstallTypes.js';
import { cleanName, formatIsk, postBody } from './discordOfficerFeed.js';
import type { OfficerPostDeps } from './discordOfficerPost.js';
import { DiscordApiError } from './discordRest.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import { PLAYERS_COLLECTION, PLAYER_CHARACTERS_COLLECTION } from './playerLayerStore.js';
import type { SrpClaimOutcome } from './srpOfficer.js';
import { DAY_MS } from './timeConstants.js';

export const DISCORD_DMS = 'discordDms';
export const DM_KINDS = ['lateNotice', 'srp'] as const;
export type DmKind = (typeof DM_KINDS)[number];
export type DmOff = Record<DmKind, boolean>;

export const DMS_PER_RUN = 40;
export const DM_GAP_MS = 1_000;
export const DM_STALE_MS = 2 * DAY_MS;
const DMS_CLOSED = 50007;

export type DmMessage =
  | { kind: 'lateNotice'; final: boolean; corporationName: string | null; path: string }
  | {
      kind: 'srp';
      state: 'approved' | 'rejected' | 'paid';
      killmailId: number;
      amount: number | null;
    };

export interface QueuedDm {
  corporationId: number;
  characterIds: number[];
  message: DmMessage;
  createdAt: number;
  state: 'pending' | 'sending';
}

export type DmOutcome = 'sent' | 'dm-off' | 'not-linked' | 'failed';

export interface DmRunDeps extends OfficerPostDeps {
  appUrl: string;
  sleep?: (ms: number) => Promise<void>;
}

const dmRef = (db: Firestore, id: string) => db.collection(DISCORD_DMS).doc(id);

export const isDmKind = (value: unknown): value is DmKind =>
  typeof value === 'string' && (DM_KINDS as readonly string[]).includes(value);

export function dmOffOf(raw: unknown): DmOff {
  const off = isPlainRecord(raw) ? raw : {};
  return { lateNotice: off.lateNotice === true, srp: off.srp === true };
}

export function queueLateNoticeDm(
  tx: Transaction,
  db: Firestore,
  corporationId: number,
  notice: Pick<LateNotice, 'id' | 'kind' | 'characterIds' | 'names'>,
  verifyPath: string,
  now: number
): void {
  const queued: QueuedDm = {
    corporationId,
    characterIds: [...notice.characterIds],
    message: {
      kind: 'lateNotice',
      final: notice.kind === 'final',
      corporationName: notice.names?.corporationName ?? null,
      path: verifyPath,
    },
    createdAt: now,
    state: 'pending',
  };
  tx.create(dmRef(db, `${corporationId}_notice_${notice.id}`), queued);
}

const SRP_DM_ACTIONS: Record<string, true> = {
  approveClaim: true,
  rejectClaim: true,
  markClaimPaid: true,
};

export function queueSrpDm(
  tx: Transaction,
  db: Firestore,
  corporationId: number,
  action: string,
  outcome: SrpClaimOutcome,
  now: number
): void {
  if (!SRP_DM_ACTIONS[action] || outcome.characterId === null) return;
  if (outcome.state === 'pending') return;
  const queued: QueuedDm = {
    corporationId,
    characterIds: [outcome.characterId],
    message: {
      kind: 'srp',
      state: outcome.state,
      killmailId: outcome.killmailId,
      amount: outcome.amount,
    },
    createdAt: now,
    state: 'pending',
  };
  tx.set(dmRef(db, `${corporationId}_srp_${outcome.killmailId}_${outcome.state}`), queued);
}

export function dmContent(message: DmMessage, appUrl: string): string {
  if (message.kind === 'lateNotice') {
    const corp = cleanName(message.corporationName ?? '') || 'Your corporation';
    const what = message.final
      ? 'a final statement for your mining tax account'
      : 'a Late notice for mining tax';
    return `${corp} sent you ${what}. It also went by EVE mail. Read it: ${appUrl}${message.path}`;
  }
  const claim = `Your SRP claim for killmail ${message.killmailId}`;
  const link = `${appUrl}/corp/srp`;
  if (message.state === 'approved')
    return `${claim} was approved for ${formatIsk(message.amount)}. ${link}`;
  if (message.state === 'paid') return `${claim} was paid: ${formatIsk(message.amount)}. ${link}`;
  return `${claim} was rejected. See why: ${link}`;
}

interface LinkRow {
  discordUserId: string;
  dmOff: DmOff;
}

export function pickRecipient(links: readonly LinkRow[], kind: DmKind): string | 'dm-off' | null {
  if (links.length === 0) return null;
  return links.find((link) => !link.dmOff[kind])?.discordUserId ?? 'dm-off';
}

async function playerGroup(db: Firestore, characterIds: readonly number[]): Promise<number[]> {
  const ids = [...new Set(characterIds)];
  if (ids.length === 0) return [];
  const links = await db.getAll(
    ...ids.map((id) => db.collection(PLAYER_CHARACTERS_COLLECTION).doc(String(id)))
  );
  const playerIds = [
    ...new Set(
      links
        .map((snap) => snap.data()?.playerId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    ),
  ];
  if (playerIds.length === 0) return ids;
  const players = await db.getAll(
    ...playerIds.map((id) => db.collection(PLAYERS_COLLECTION).doc(id))
  );
  const group = new Set(ids);
  for (const snap of players) {
    const more = snap.data()?.characterIds;
    if (Array.isArray(more)) more.filter(isFiniteNumber).forEach((id) => group.add(id));
  }
  return [...group];
}

async function linksFor(
  db: Firestore,
  guildId: string,
  characterIds: readonly number[]
): Promise<LinkRow[]> {
  const rows = new Map<string, LinkRow>();
  for (const part of chunk(characterIds, IN_QUERY_LIMIT)) {
    const found = await db
      .collection(DISCORD_LINKS)
      .where('guildId', '==', guildId)
      .where('characterId', 'in', part)
      .get();
    for (const doc of found.docs) {
      const data = doc.data();
      if (typeof data.discordUserId !== 'string') continue;
      const known = rows.get(data.discordUserId);
      const dmOff = dmOffOf(data.dmOff);
      rows.set(
        data.discordUserId,
        known
          ? {
              discordUserId: data.discordUserId,
              dmOff: {
                lateNotice: known.dmOff.lateNotice || dmOff.lateNotice,
                srp: known.dmOff.srp || dmOff.srp,
              },
            }
          : { discordUserId: data.discordUserId, dmOff }
      );
    }
  }
  return [...rows.values()];
}

async function claim(db: Firestore, id: string): Promise<QueuedDm | null> {
  return db.runTransaction(async (tx) => {
    const ref = dmRef(db, id);
    const queued = (await tx.get(ref)).data() as QueuedDm | undefined;
    if (!queued || queued.state !== 'pending') return null;
    tx.update(ref, { state: 'sending' });
    return queued;
  });
}

async function deliver(
  deps: DmRunDeps,
  queued: QueuedDm,
  pace: () => Promise<void>
): Promise<DmOutcome> {
  const install = (await installRef(deps.db, queued.corporationId).get()).data() as
    DiscordInstall | undefined;
  const app = install ? findDiscordApp(deps.apps, install.applicationId) : null;
  if (!install || !app) return 'not-linked';
  const group = await playerGroup(deps.db, queued.characterIds);
  const recipient = pickRecipient(
    await linksFor(deps.db, install.guildId, group),
    queued.message.kind
  );
  if (recipient === null) return 'not-linked';
  if (recipient === 'dm-off') return 'dm-off';
  await pace();
  try {
    const channel = await deps.rest(app, 'POST', '/users/@me/channels', {
      recipient_id: recipient,
    });
    const channelId = isPlainRecord(channel) ? channel.id : undefined;
    if (typeof channelId !== 'string') return 'failed';
    await deps.rest(
      app,
      'POST',
      `/channels/${channelId}/messages`,
      postBody(dmContent(queued.message, app.appUrl ?? deps.appUrl))
    );
    return 'sent';
  } catch (err) {
    const closed = err instanceof DiscordApiError && err.code === DMS_CLOSED;
    if (!closed) {
      deps.log('Discord DM failed', {
        corporationId: queued.corporationId,
        kind: queued.message.kind,
        status: err instanceof DiscordApiError ? err.status : undefined,
      });
    }
    return 'failed';
  }
}

async function dropStale(deps: DmRunDeps): Promise<number> {
  const stale = await deps.db
    .collection(DISCORD_DMS)
    .where('createdAt', '<', deps.now() - DM_STALE_MS)
    .limit(DMS_PER_RUN * 5)
    .get();
  if (stale.empty) return 0;
  const batch = deps.db.batch();
  stale.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
  return stale.size;
}

export type DmRunSummary = Record<DmOutcome, number> & { stale: number };

export async function runDiscordDms(deps: DmRunDeps): Promise<DmRunSummary> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const summary: DmRunSummary = {
    sent: 0,
    'dm-off': 0,
    'not-linked': 0,
    failed: 0,
    stale: await dropStale(deps),
  };
  const pending = await deps.db
    .collection(DISCORD_DMS)
    .where('state', '==', 'pending')
    .limit(DMS_PER_RUN)
    .get();
  let paced = false;
  const pace = async () => {
    if (paced) await sleep(DM_GAP_MS);
    paced = true;
  };
  for (const doc of pending.docs) {
    const queued = await claim(deps.db, doc.id);
    if (!queued) continue;
    let outcome: DmOutcome = 'failed';
    try {
      outcome = await deliver(deps, queued, pace);
    } catch (err) {
      deps.log('Discord DM run failed for one message', {
        corporationId: queued.corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
    summary[outcome] += 1;
    await doc.ref
      .delete()
      .catch(() => deps.log('Discord DM not cleared', { corporationId: queued.corporationId }));
  }
  return summary;
}
