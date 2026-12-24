import { collection, deleteDoc, doc, getDocs, type Firestore } from 'firebase/firestore/lite';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import type { SyncedCollectionName } from './syncedCollections';

const DELETE_CONCURRENCY = 20;

async function deleteAllDocs(firestore: Firestore, uid: string, name: string): Promise<void> {
  const col = collection(firestore, 'characters', uid, name);
  const snapshot = await getDocs(col);
  await mapWithConcurrencyLimit(snapshot.docs, DELETE_CONCURRENCY, async (d) => {
    await deleteDoc(doc(col, d.id));
  });
}

export async function deleteRemoteCollections(
  firestore: Firestore,
  uid: string,
  names: readonly SyncedCollectionName[]
): Promise<void> {
  for (const name of names) await deleteAllDocs(firestore, uid, name);
}
