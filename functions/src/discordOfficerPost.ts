import { FieldValue, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import type { FeedTarget } from './discordInstallStore.js';
import type { DiscordPostExtra } from './discordFormat.js';
import type { DiscordFeed } from './discordInstallModel.js';
import { postMessage, type DiscordBot, type SendOutcome } from './discordRest.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { isAlreadyExists } from './firestoreErrors.js';
import { DAY_MS } from './timeConstants.js';

export const DISCORD_POSTS = 'discordPosts';
export const DISCORD_FEED_STATS = 'discordFeedStats';
export const POST_RETENTION_MS = 30 * DAY_MS;
const PURGE_BATCH = 400;
const PURGE_PASSES = 25;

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

export async function claimAndSend(
  ref: DocumentReference,
  claim: Record<string, unknown>,
  send: () => ReturnType<typeof postMessage>,
  onUnreleased: () => void
): Promise<SendOutcome | 'duplicate'> {
  try {
    await ref.create({ ...claim, state: 'sending' });
  } catch (err) {
    if (isAlreadyExists(err)) return 'duplicate';
    throw err;
  }
  const release = () => ref.delete().catch(onUnreleased);
  let sent: Awaited<ReturnType<typeof postMessage>>;
  try {
    sent = await send();
  } catch (err) {
    await release();
    throw err;
  }
  const { outcome, messageId } = sent;
  if (outcome === 'failed') await release();
  else if (outcome === 'channel-gone') await ref.update({ state: outcome });
  else {
    await ref
      .update({ state: outcome, ...(messageId === undefined ? {} : { messageId }) })
      .catch(() => undefined);
  }
  return outcome;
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
    const sent = await claimAndSend(
      postRef(deps.db, corporationId, key),
      { corporationId, feed, key, at: deps.now() },
      () => postMessage(deps, target.app, target.channelId, content, extra),
      () => deps.log('Discord feed claim not released', { corporationId, feed })
    );
    if (sent === 'channel-gone' || sent === 'failed') {
      deps.log('Discord feed post not sent', { corporationId, feed, sent });
    }
    if (sent === 'channel-gone') await countFailure(deps, corporationId, feed);
    return sent;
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
