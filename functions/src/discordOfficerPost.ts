import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { findDiscordApp, type DiscordApp } from './discordApps.js';
import { postBody } from './discordOfficerFeed.js';
import { DiscordApiError } from './discordRest.js';
import { installRef } from './discordInstallStore.js';
import { DISCORD_GUILDS } from './discordInstallTypes.js';
import type { DiscordFeed, DiscordInstall } from './discordInstallModel.js';
import { isFiniteNumber } from './guards.js';
import { DAY_MS } from './timeConstants.js';

export const DISCORD_POSTS = 'discordPosts';
export const DISCORD_FEED_STATS = 'discordFeedStats';
export const POST_RETENTION_MS = 30 * DAY_MS;
const PURGE_BATCH = 400;
const PURGE_PASSES = 25;
const ALREADY_EXISTS = 6;

export interface OfficerPostDeps {
  db: Firestore;
  now: () => number;
  apps: readonly DiscordApp[];
  rest: (app: DiscordApp, method: string, path: string, body?: unknown) => Promise<unknown>;
  log: (message: string, data?: Record<string, unknown>) => void;
}

export type PostOutcome = 'sent' | 'duplicate' | 'skipped' | 'channel-gone' | 'failed';

const postRef = (db: Firestore, corporationId: number, key: string) =>
  db.collection(DISCORD_POSTS).doc(`${corporationId}_${key}`);

const statsRef = (db: Firestore, corporationId: number) =>
  db.collection(DISCORD_FEED_STATS).doc(String(corporationId));

const isAlreadyExists = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === ALREADY_EXISTS;

export async function readFeedInstall(
  db: Firestore,
  corporationId: number,
  feed: DiscordFeed
): Promise<{ install: DiscordInstall; channelId: string } | null> {
  const snap = await installRef(db, corporationId).get();
  if (!snap.exists) return null;
  const install = snap.data() as DiscordInstall;
  const channelId = install.channels?.[feed];
  return channelId ? { install, channelId } : null;
}

export async function installedCorporationIds(db: Firestore): Promise<number[]> {
  const guilds = await db.collection(DISCORD_GUILDS).get();
  return [
    ...new Set(
      guilds.docs
        .map((doc) => doc.data().corporationId)
        .filter((id): id is number => isFiniteNumber(id))
    ),
  ];
}

export async function forEachFeedCorporation(
  deps: Pick<OfficerPostDeps, 'db' | 'log'>,
  feed: DiscordFeed,
  failure: string,
  run: (
    corporationId: number,
    target: { install: DiscordInstall; channelId: string }
  ) => Promise<void>
): Promise<number> {
  let corporations = 0;
  for (const corporationId of await installedCorporationIds(deps.db)) {
    try {
      const target = await readFeedInstall(deps.db, corporationId, feed);
      if (!target) continue;
      corporations++;
      await run(corporationId, target);
    } catch (err) {
      deps.log(failure, { corporationId, error: err instanceof Error ? err.name : 'unknown' });
    }
  }
  return corporations;
}

async function countFailure(deps: OfficerPostDeps, corporationId: number, feed: DiscordFeed) {
  try {
    await statsRef(deps.db, corporationId).set(
      {
        [`${feed}ChannelFailures`]: FieldValue.increment(1),
        lastFailureAt: deps.now(),
      },
      { merge: true }
    );
  } catch {
    deps.log('Discord feed failure count not saved', { corporationId, feed });
  }
}

export async function wasPosted(
  deps: OfficerPostDeps,
  corporationId: number,
  key: string
): Promise<boolean> {
  return (await postRef(deps.db, corporationId, key).get()).exists;
}

export async function postOnce(
  deps: OfficerPostDeps,
  corporationId: number,
  feed: DiscordFeed,
  key: string,
  content: string,
  extra: { components?: unknown[] } = {}
): Promise<PostOutcome> {
  try {
    const target = await readFeedInstall(deps.db, corporationId, feed);
    if (!target) return 'skipped';
    const app = findDiscordApp(deps.apps, target.install.applicationId);
    if (!app) {
      deps.log('Discord feed: no bot for the Install application', { corporationId });
      return 'skipped';
    }
    const ref = postRef(deps.db, corporationId, key);
    try {
      await ref.create({ corporationId, feed, key, state: 'sending', at: deps.now() });
    } catch (err) {
      if (isAlreadyExists(err)) return 'duplicate';
      throw err;
    }
    try {
      await deps.rest(app, 'POST', `/channels/${target.channelId}/messages`, {
        ...postBody(content),
        ...extra,
      });
    } catch (err) {
      if (err instanceof DiscordApiError && (err.status === 403 || err.status === 404)) {
        await ref.update({ state: 'channel-gone' });
        deps.log('Discord feed: channel not reachable', {
          corporationId,
          feed,
          status: err.status,
        });
        await countFailure(deps, corporationId, feed);
        return 'channel-gone';
      }
      await ref
        .delete()
        .catch(() => deps.log('Discord feed claim not released', { corporationId, feed }));
      throw err;
    }
    await ref.update({ state: 'sent' }).catch(() => undefined);
    return 'sent';
  } catch (err) {
    deps.log('Discord feed post failed', {
      corporationId,
      feed,
      error: err instanceof Error ? err.name : 'unknown',
    });
    return 'failed';
  }
}

export async function purgeDiscordPosts(db: Firestore, now: number): Promise<number> {
  let deleted = 0;
  for (let pass = 0; pass < PURGE_PASSES; pass++) {
    const old = await db
      .collection(DISCORD_POSTS)
      .where('at', '<', now - POST_RETENTION_MS)
      .limit(PURGE_BATCH)
      .get();
    if (old.empty) break;
    const batch = db.batch();
    for (const doc of old.docs) batch.delete(doc.ref);
    await batch.commit();
    deleted += old.size;
  }
  return deleted;
}
