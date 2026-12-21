import type { Firestore } from 'firebase-admin/firestore';
import { chunk, IN_QUERY_LIMIT } from './chunk.js';
import { findDiscordApp } from './discordApps.js';
import { DISCORD_DMS, dmOffOf, type DmMessage, type QueuedDm, dmRef } from './discordDmQueue.js';
import { installRef } from './discordInstallStore.js';
import type { DiscordInstall, DmKind, DmOff } from './discordInstallModel.js';
import { DISCORD_LINKS } from './discordInstallTypes.js';
import { cleanName, formatIsk, postBody } from './discordFormat.js';
import type { OfficerPostDeps } from './discordOfficerPost.js';
import { DiscordApiError } from './discordRest.js';
import { isPlainRecord } from './guards.js';
import { linkIsCurrent, provenGroup, type DiscordLink } from './discordLinkStore.js';
import { PLAYER_CHARACTERS_COLLECTION } from './playerLayerStore.js';
import { DAY_MS } from './timeConstants.js';

export const DMS_PER_RUN = 40;
export const DM_GAP_MS = 1_000;
export const DM_STALE_MS = 2 * DAY_MS;
const DMS_CLOSED = 50007;

export type DmOutcome = 'sent' | 'dm-off' | 'not-linked' | 'failed';

export interface DmRunDeps extends OfficerPostDeps {
  appUrl: string;
  sleep?: (ms: number) => Promise<void>;
}

export function dmContent(message: DmMessage, appUrl: string): string {
  if (message.kind === 'lateNotice') {
    const corp = cleanName(message.corporationName ?? '') || 'Your corporation';
    const what = message.final
      ? 'a final statement for your mining tax account'
      : 'a Late notice for mining tax';
    return `${corp} sent you ${what}. Read it: ${appUrl}${message.path}`;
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
  const groups = await Promise.all(
    [...new Set(characterIds)].map((id) => provenGroup(db, id, null))
  );
  return [...new Set(groups.flat())];
}

async function linksFor(
  db: Firestore,
  guildId: string,
  named: readonly number[],
  characterIds: readonly number[]
): Promise<LinkRow[]> {
  const links: (DiscordLink & { ownerHash: string })[] = [];
  for (const part of chunk(characterIds, IN_QUERY_LIMIT)) {
    const found = await db
      .collection(DISCORD_LINKS)
      .where('guildId', '==', guildId)
      .where('characterId', 'in', part)
      .get();
    for (const doc of found.docs) {
      const link = doc.data() as DiscordLink;
      if (typeof link.discordUserId === 'string' && linkIsCurrent(link)) links.push(link);
    }
  }
  const alts = links.filter((link) => !named.includes(link.characterId));
  const owners = new Map<number, unknown>();
  if (alts.length > 0) {
    const snaps = await db.getAll(
      ...alts.map((link) =>
        db.collection(PLAYER_CHARACTERS_COLLECTION).doc(String(link.characterId))
      )
    );
    snaps.forEach((snap) => owners.set(Number(snap.id), snap.get('ownerHash')));
  }
  return links
    .filter(
      (link) => named.includes(link.characterId) || owners.get(link.characterId) === link.ownerHash
    )
    .map((link) => ({ discordUserId: link.discordUserId, dmOff: dmOffOf(link.dmOff) }));
}

async function claim(db: Firestore, id: string): Promise<QueuedDm | null> {
  return db.runTransaction(async (tx) => {
    const ref = dmRef(db, id);
    const queued = (await tx.get(ref)).data() as QueuedDm | undefined;
    if (!queued) return null;
    tx.delete(ref);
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
    await linksFor(deps.db, install.guildId, queued.characterIds, group),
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
  const pending = await deps.db.collection(DISCORD_DMS).limit(DMS_PER_RUN).get();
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
  }
  return summary;
}
