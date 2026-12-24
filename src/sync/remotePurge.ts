import { db } from '@/db';
import { getSyncFirestore } from './firebaseApp';
import { deleteRemoteCollections } from './remoteCollections';
import { callRouted } from './routedCallable';
import { ensureSignedIn } from './syncAuth';
import { REMOTE_COLLECTION_NAMES } from './syncedCollections';

async function purgeOwnFleetOps(characterId: number): Promise<void> {
  const published = await db.fleetOps
    .where('characterId')
    .equals(characterId)
    .filter((op) => op.server !== undefined && ['link', 'alliance'].includes(op.audience.kind))
    .count();
  try {
    await callRouted('purgeMyFleetOpsCallable', {}, characterId);
  } catch (error) {
    if (published > 0) throw error;
  }
}

export async function purgeCharacterRemoteData(characterId: number): Promise<void> {
  const uid = await ensureSignedIn(characterId);
  await deleteRemoteCollections(getSyncFirestore(characterId), uid, REMOTE_COLLECTION_NAMES);
  await purgeOwnFleetOps(characterId);
}
