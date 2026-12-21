import type { Firestore } from 'firebase-admin/firestore';
import { DEVICE_REGISTRATIONS_COLLECTION, type PushSender } from './projectionStore.js';
import { DEVICE_ID_PATTERN } from './registerDevice.js';
import { MINUTE_MS } from './timeConstants.js';

export const TEST_PUSH_INTERVAL_MS = MINUTE_MS;

const LAST_TEST_FIELD = 'lastTestPushAt';

export class TestPushError extends Error {
  constructor(readonly code: 'invalid-argument' | 'failed-precondition' | 'resource-exhausted') {
    super(
      {
        'invalid-argument': 'deviceId is required',
        'failed-precondition': 'This device is not registered for this Character',
        'resource-exhausted': 'A test push was just sent',
      }[code]
    );
  }
}

export async function sendTestPush(
  db: Firestore,
  sender: PushSender,
  characterId: number,
  data: unknown,
  now: number
): Promise<{ sent: true }> {
  const deviceId = (data as { deviceId?: unknown } | null)?.deviceId;
  if (typeof deviceId !== 'string' || !DEVICE_ID_PATTERN.test(deviceId)) {
    throw new TestPushError('invalid-argument');
  }
  const ref = db.collection(DEVICE_REGISTRATIONS_COLLECTION).doc(deviceId);
  const token = await db.runTransaction(async (tx) => {
    const device = (await tx.get(ref)).data();
    const characterIds: unknown = device?.characterIds;
    if (
      typeof device?.fcmToken !== 'string' ||
      !Array.isArray(characterIds) ||
      !characterIds.includes(characterId)
    ) {
      throw new TestPushError('failed-precondition');
    }
    const last: unknown = device[LAST_TEST_FIELD];
    if (typeof last === 'number' && now - last < TEST_PUSH_INTERVAL_MS) {
      throw new TestPushError('resource-exhausted');
    }
    tx.update(ref, { [LAST_TEST_FIELD]: now });
    return device.fcmToken;
  });
  await sender.send({ token, data: { test: '1' } });
  return { sent: true };
}
