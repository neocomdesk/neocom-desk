import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { FeedTarget } from './discordInstallStore.js';
import type { DiscordPostExtra } from './discordFormat.js';
import type { DiscordFeed } from './discordInstallModel.js';
import { sendMessage, type DiscordBot } from './discordRest.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { DAY_MS } from './timeConstants.js';

export const DISCORD_POSTS = 'discordPosts';
export const DISCORD_FEED_STATS = 'discordFeedStats';
export const POST_RETENTION_MS = 30 * DAY_MS;
const PURGE_BATCH = 400;
const PURGE_PASSES = 25;
const ALREADY_EXISTS = 6;

export interface DiscordFeedDeps extends DiscordBot {
  db: Firestore;
  now: () => number;
  affiliations: AffiliationLookup;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export type PostOutcome = 'sent' | 'duplicate' | 'channel-gone' | 'failed';

const postRef = (db: Firestore, corporationId: number, key: string) =>
  db.collection(DISCORD_POSTS).doc(`${corporationId}_${key}`);

const statsRef = (db: Firestore, corporationId: number) =>
  db.collection(DISCORD_FEED_STATS).doc(String(corporationId));

export const isAlreadyExists = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === ALREADY_EXISTS;

async function countFailure(deps: DiscordFeedDeps, corporationId: number, feed: DiscordFeed) {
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
  deps: Pick<DiscordFeedDeps, 'db'>,
  corporationId: number,
  key: string
): Promise<boolean> {
  return (await postRef(deps.db, corporationId, key).get()).exists;
}

export async function postOnce(
  deps: DiscordFeedDeps,
  target: FeedTarget,
  feed: DiscordFeed,
  key: string,
  content: string,
  extra: DiscordPostExtra = {}
): Promise<PostOutcome> {
  const corporationId = target.install.corporationId;
  try {
    const ref = postRef(deps.db, corporationId, key);
    try {
      await ref.create({ corporationId, feed, key, state: 'sending', at: deps.now() });
    } catch (err) {
      if (isAlreadyExists(err)) return 'duplicate';
      throw err;
    }
    const sent = await sendMessage(deps, target.app, target.channelId, content, extra);
    if (sent !== 'sent') deps.log('Discord feed post not sent', { corporationId, feed, sent });
    if (sent === 'channel-gone') {
      await ref.update({ state: 'channel-gone' });
      await countFailure(deps, corporationId, feed);
      return 'channel-gone';
    }
    if (sent === 'failed') {
      await ref
        .delete()
        .catch(() => deps.log('Discord feed claim not released', { corporationId, feed }));
      return 'failed';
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
