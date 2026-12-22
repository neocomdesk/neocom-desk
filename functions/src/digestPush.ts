import type { DocumentReference, Firestore } from 'firebase-admin/firestore';

export const DIGEST_KEYS_BUDGET = 3000;
export const DIGEST_SENT_SLOT_FIELD = 'digestSentSlot';

export interface DigestBatch<TDevice> {
  device: TDevice;
  rows: { ref: DocumentReference; occurrenceKey: string; fireAt: number }[];
}

export function buildDigestData(occurrenceKeys: readonly string[]): Record<string, string> {
  const jobs = new Set<string>();
  const planets = new Set<string>();
  for (const key of occurrenceKeys) {
    const [characterId, eventId, subject] = key.split(':');
    (eventId === 'industryJobComplete' ? jobs : planets).add(`${characterId}:${subject}`);
  }
  const listed: string[] = [];
  let size = 2;
  for (const key of occurrenceKeys) {
    size += key.length + 3;
    if (size > DIGEST_KEYS_BUDGET) break;
    listed.push(key);
  }
  return {
    digest: '1',
    keys: JSON.stringify(listed),
    jobs: String(jobs.size),
    planets: String(planets.size),
  };
}

export async function sendDigest<TDevice extends { ref: DocumentReference }>(
  db: Firestore,
  { device, rows }: DigestBatch<TDevice>,
  now: number,
  sendTo: (device: TDevice, data: Record<string, string>) => Promise<boolean>
): Promise<void> {
  const slot = Math.max(...rows.map((row) => row.fireAt));
  let previous = 0;
  const claimed = await db.runTransaction(async (tx) => {
    const data = (await tx.get(device.ref)).data();
    if (!data) return false;
    previous = Number(data[DIGEST_SENT_SLOT_FIELD]) || 0;
    if (slot <= previous) return true;
    tx.update(device.ref, { [DIGEST_SENT_SLOT_FIELD]: slot });
    return true;
  });
  if (!claimed) return;

  const unsent = rows.filter((row) => row.fireAt > previous);
  if (
    unsent.length > 0 &&
    !(await sendTo(device, buildDigestData(unsent.map((row) => row.occurrenceKey))))
  ) {
    await device.ref.update({ [DIGEST_SENT_SLOT_FIELD]: previous }).catch(() => {});
    return;
  }
  await Promise.all(rows.map((row) => row.ref.update({ fired: true, firedAt: now })));
}
