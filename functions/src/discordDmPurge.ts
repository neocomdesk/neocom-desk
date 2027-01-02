import type { Firestore, WriteBatch } from 'firebase-admin/firestore';
import { commitInBatches } from './commitInBatches.js';
import { DISCORD_DM_SENT, DISCORD_USED_LINKS } from './discordPersonalLink.js';
import { DAY_MS } from './timeConstants.js';

export const DM_RECORD_RETENTION_MS = 30 * DAY_MS;
const PURGE_LIMIT = 2_000;

export async function purgeDiscordDmRecords(db: Firestore, nowMs: number): Promise<void> {
  const [sent, used] = await Promise.all([
    db
      .collection(DISCORD_DM_SENT)
      .where('at', '<', nowMs - DM_RECORD_RETENTION_MS)
      .limit(PURGE_LIMIT)
      .get(),
    db.collection(DISCORD_USED_LINKS).where('expiresAt', '<', nowMs).limit(PURGE_LIMIT).get(),
  ]);
  await commitInBatches(
    db,
    [...sent.docs, ...used.docs].map((doc) => (batch: WriteBatch) => batch.delete(doc.ref))
  );
}
