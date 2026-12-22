import type { DocumentReference, Firestore } from 'firebase-admin/firestore';

export const DIGEST_KEYS_BUDGET = 3000;
export const DIGEST_SENT_DAY_FIELD = 'digestSentDay';

export interface DigestBatch<TDevice> {
  device: TDevice;
  rows: { ref: DocumentReference; occurrenceKey: string }[];
}

function localDay(nowMs: number, timeZone: unknown): string {
  const zone = typeof timeZone === 'string' ? timeZone : 'UTC';
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(nowMs);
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
  let previous: unknown = null;
  const claimed = await db.runTransaction(async (tx) => {
    const data = (await tx.get(device.ref)).data();
    if (!data) return false;
    const today = localDay(now, data.digestTimeZone);
    if (data[DIGEST_SENT_DAY_FIELD] === today) return false;
    previous = data[DIGEST_SENT_DAY_FIELD] ?? null;
    tx.update(device.ref, { [DIGEST_SENT_DAY_FIELD]: today });
    return true;
  });
  if (!claimed) return;

  if (await sendTo(device, buildDigestData(rows.map((row) => row.occurrenceKey)))) {
    await Promise.all(rows.map((row) => row.ref.update({ fired: true, firedAt: now })));
    return;
  }
  await device.ref.update({ [DIGEST_SENT_DAY_FIELD]: previous }).catch(() => {});
}
