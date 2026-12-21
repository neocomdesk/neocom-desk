import type { Firestore } from 'firebase-admin/firestore';
import { bookRef, readLiveRunningAccount } from './corpTaxBookStore.js';
import { dbReader } from './corpTaxBookLateNoticeStore.js';
import { BOOK_DEFAULTS } from './corpTaxBookEngine.js';
import { RUNNING_ACCOUNTS } from './corpTaxBookVersionKeys.js';
import { corporationOps, type FleetOpPostDeps } from './discordFleetOpPost.js';
import { linksOfGuild } from './discordInstallStore.js';
import {
  DISCORD_POSTS,
  installedCorporationIds,
  postOnce,
  readFeedInstall,
  wasPosted,
} from './discordOfficerPost.js';
import { digestKey, digestMessage, type DigestFacts } from './discordPostMessages.js';
import { esiGet, ESI_BASE } from './esiClient.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import { claimsOf, OPEN_SRP_STATES, srpSettingsRef } from './srpStore.js';
import { DAY_MS, utcDay } from './timeConstants.js';

export const DIGEST_UTC_DAY = 1;
const WEEK_MS = 7 * DAY_MS;
const OVERDUE_ACCOUNTS_READ = 200;
const FUEL_KEY = /^str-(fuelLow|fuelOut)-(\d+)-/;

export interface DigestDeps extends FleetOpPostDeps {
  fetchImpl?: typeof fetch;
}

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

async function overdueMiners(
  db: Firestore,
  corporationId: number,
  now: number
): Promise<number | null> {
  const book = (await bookRef(db, corporationId).get()).data();
  if (book?.active !== true) return null;
  const overdueDays = isFiniteNumber(book.overdueDays)
    ? book.overdueDays
    : BOOK_DEFAULTS.overdueDays;
  const dueBy = utcDay(now - overdueDays * DAY_MS);
  const owing = await bookRef(db, corporationId)
    .collection(RUNNING_ACCOUNTS)
    .where('owed', '>', 0)
    .limit(OVERDUE_ACCOUNTS_READ)
    .get();
  const reader = dbReader(db);
  let overdue = 0;
  for (const doc of owing.docs) {
    const live = await readLiveRunningAccount(reader, db, corporationId, book, doc.id);
    if (live && live.owed > 0 && live.oldest !== null && live.oldest <= dueBy) overdue++;
  }
  return overdue;
}

async function openSrp(
  db: Firestore,
  corporationId: number
): Promise<{ pending: number; approved: number } | null> {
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
  const structures = new Set<string>();
  for (const doc of posts.docs) {
    const at = doc.get('at') as unknown;
    const match = FUEL_KEY.exec(String(doc.get('key') ?? ''));
    if (match && isFiniteNumber(at) && at >= now - WEEK_MS) structures.add(match[2]!);
  }
  return structures.size;
}

async function weekOps(db: Firestore, corporationId: number, now: number) {
  const ended = (await corporationOps(db, corporationId, now)).filter(
    (op) => op.endedAt !== null && op.endedAt >= now - WEEK_MS && op.endedAt <= now
  );
  const pilots = new Set(ended.flatMap((op) => op.attendeeIds ?? []));
  return { count: ended.length, pilots: pilots.size };
}

export async function digestFacts(
  deps: DigestDeps,
  corporationId: number,
  guildId: string
): Promise<DigestFacts> {
  const now = deps.now();
  const [links, memberCount, overdue, srp, fuel, ops] = await Promise.all([
    linksOfGuild(deps.db, guildId).where('role', '==', 'corpMember').count().get(),
    corporationMemberCount(corporationId, deps.fetchImpl),
    overdueMiners(deps.db, corporationId, now),
    openSrp(deps.db, corporationId),
    fuelStructures(deps.db, corporationId, now),
    weekOps(deps.db, corporationId, now),
  ]);
  return {
    linkedMembers: links.data().count,
    memberCount,
    overdueMiners: overdue,
    srp,
    fuelStructures: fuel,
    ops,
  };
}

export async function runWeeklyDigest(
  deps: DigestDeps
): Promise<{ corporations: number; posted: number }> {
  const now = deps.now();
  if (new Date(now).getUTCDay() !== DIGEST_UTC_DAY) return { corporations: 0, posted: 0 };
  const key = digestKey(weekStartOf(now));
  let corporations = 0;
  let posted = 0;
  for (const corporationId of await installedCorporationIds(deps.db)) {
    try {
      const target = await readFeedInstall(deps.db, corporationId, 'officer');
      if (!target) continue;
      corporations++;
      if (await wasPosted(deps, corporationId, key)) continue;
      const facts = await digestFacts(deps, corporationId, target.install.guildId);
      const outcome = await postOnce(
        deps,
        corporationId,
        'officer',
        key,
        digestMessage(facts, deps.appUrl)
      );
      if (outcome === 'sent') posted++;
    } catch (err) {
      deps.log('Discord weekly digest failed for a corporation', {
        corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return { corporations, posted };
}
