import { collection, deleteDoc, doc, getDocs, type Firestore } from 'firebase/firestore/lite';
import type { SyncedCollectionName } from './syncedCollections';

async function deleteAllDocs(firestore: Firestore, uid: string, name: string): Promise<void> {
  const col = collection(firestore, 'characters', uid, name);
  const snapshot = await getDocs(col);
  await Promise.all(snapshot.docs.map((d) => deleteDoc(doc(col, d.id))));
}

export async function deleteRemoteCollections(
  firestore: Firestore,
  uid: string,
  names: readonly SyncedCollectionName[]
): Promise<void> {
  for (const name of names) await deleteAllDocs(firestore, uid, name);
}
