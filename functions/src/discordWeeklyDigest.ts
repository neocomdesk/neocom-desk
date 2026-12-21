import type { Firestore } from 'firebase-admin/firestore';
import { chunk } from './chunk.js';
import { activeBook, bookRef, liveRunningAccountFor, overdueDaysOf } from './corpTaxBookStore.js';
import { RUNNING_ACCOUNTS } from './corpTaxBookVersionKeys.js';
import { forEachInstall, linksOfGuild } from './discordInstallStore.js';
import type { DiscordInstall } from './discordInstallModel.js';
import { DISCORD_POSTS, postOnce, wasPosted, type DiscordFeedDeps } from './discordOfficerPost.js';
import { digestKey, digestMessage, type DigestFacts } from './discordPostMessages.js';
import { parseStructureAlertKey, type StructureAlertKind } from './discordStructureFeed.js';
import { esiGet, ESI_BASE } from './esiClient.js';
import { corporationOps, opEndedAt } from './fleetOpsDocs.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import { claimsOf, OPEN_SRP_STATES, srpSettingsRef } from './srpStore.js';
import { DAY_MS, utcDay } from './timeConstants.js';

export const DIGEST_UTC_DAY = 1;
const WEEK_MS = 7 * DAY_MS;
const ACCOUNT_READS_AT_ONCE = 20;
const FUEL_KINDS: ReadonlySet<StructureAlertKind> = new Set(['fuelLow', 'fuelOut']);

export const weekStartOf = (now: number): string =>
  utcDay(now - ((new Date(now).getUTCDay() + 6) % 7) * DAY_MS);

export async function corporationMemberCount(
  corporationId: number,
  fetchImpl: typeof fetch = fetch
): Promise<number | null> {
  const got = await esiGet(`${ESI_BASE}/corporations/${corporationId}/`, { fetchImpl });
  if (got.kind !== 'ok' || !isPlainRecord(got.body)) return null;
  const count = got.body.member_count;
  return isFiniteNumber(count) && count >= 0 ? count : null;
}

async function lateTax(
  db: Firestore,
  corporationId: number,
  now: number
): Promise<DigestFacts['lateTax']> {
  const book = await activeBook(db, corporationId);
  if (!book) return null;
  const days = overdueDaysOf(book);
  const dueBefore = utcDay(now - days * DAY_MS);
  const owing = await bookRef(db, corporationId)
    .collection(RUNNING_ACCOUNTS)
    .where('owed', '>', 0)
    .select()
    .get();
  let members = 0;
  for (const part of chunk(owing.docs, ACCOUNT_READS_AT_ONCE)) {
    const live = await Promise.all(
      part.map((doc) => liveRunningAccountFor(db, corporationId, book, doc.id))
    );
    members += live.filter(
      (a) => a && a.owed > 0 && a.oldest !== null && a.oldest < dueBefore
    ).length;
  }
  return { members, days };
}

async function openSrp(db: Firestore, corporationId: number): Promise<DigestFacts['srp']> {
  if ((await srpSettingsRef(db, corporationId).get()).get('enabled') !== true) return null;
  const open = await claimsOf(db, corporationId)
    .where('state', 'in', [...OPEN_SRP_STATES])
    .select('state')
    .get();
  const pending = open.docs.filter((d) => d.get('state') === 'pending').length;
  return { pending, approved: open.size - pending };
}

async function fuelStructures(db: Firestore, corporationId: number, now: number) {
  const posts = await db
    .collection(DISCORD_POSTS)
    .where('corporationId', '==', corporationId)
    .where('feed', '==', 'structures')
    .get();
  const structures = new Set<number>();
  for (const doc of posts.docs) {
    const at = doc.get('at') as unknown;
    const alert = parseStructureAlertKey(String(doc.get('key') ?? ''));
    if (alert && FUEL_KINDS.has(alert.kind) && isFiniteNumber(at) && at >= now - WEEK_MS) {
      structures.add(alert.structureId);
    }
  }
  return structures.size;
}

async function weekOps(db: Firestore, corporationId: number, now: number) {
  const ended = (await corporationOps(db, corporationId, now - WEEK_MS)).filter((op) => {
    const endedAt = opEndedAt(op, now);
    return endedAt !== null && endedAt >= now - WEEK_MS;
  });
  const pilots = new Set(ended.flatMap((op) => op.attendeeIds ?? []));
  return { count: ended.length, pilots: pilots.size };
}

export async function digestFacts(
  deps: DiscordFeedDeps,
  corporationId: number,
  install: Pick<DiscordInstall, 'guildId' | 'channels'>
): Promise<DigestFacts> {
  const guildId = install.guildId;
  const now = deps.now();
  const [links, memberCount, late, srp, fuel, ops] = await Promise.all([
    linksOfGuild(deps.db, guildId).where('role', '==', 'corpMember').count().get(),
    corporationMemberCount(corporationId, deps.fetchImpl),
    lateTax(deps.db, corporationId, now),
    openSrp(deps.db, corporationId),
    install.channels.structures ? fuelStructures(deps.db, corporationId, now) : null,
    weekOps(deps.db, corporationId, now),
  ]);
  return {
    linkedMembers: links.data().count,
    memberCount,
    lateTax: late,
    srp,
    fuelStructures: fuel,
    ops,
  };
}

export async function runWeeklyDigest(
  deps: DiscordFeedDeps
): Promise<{ corporations: number; posted: number }> {
  const now = deps.now();
  if (new Date(now).getUTCDay() !== DIGEST_UTC_DAY) return { corporations: 0, posted: 0 };
  const key = digestKey(weekStartOf(now));
  let posted = 0;
  const corporations = await forEachInstall(
    deps,
    { feed: 'officer', failure: 'Discord weekly digest failed for a corporation' },
    async (target) => {
      const corporationId = target.install.corporationId;
      if (await wasPosted(deps, corporationId, key)) return;
      const facts = await digestFacts(deps, corporationId, target.install);
      const outcome = await postOnce(
        deps,
        target,
        'officer',
        key,
        digestMessage(facts, target.appUrl)
      );
      if (outcome === 'sent') posted++;
    }
  );
  return { corporations, posted };
}
