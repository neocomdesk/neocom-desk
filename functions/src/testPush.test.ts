import { describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { sendTestPush, TEST_PUSH_INTERVAL_MS } from './testPush.js';

const NOW = 1_000_000;

function fakeDb(doc: Record<string, unknown> | undefined) {
  const state = { doc };
  const db = {
    collection: () => ({ doc: () => ({}) }),
    runTransaction: <T>(work: (tx: unknown) => Promise<T>) =>
      work({
        get: async () => ({ data: () => state.doc }),
        update: (_ref: unknown, patch: Record<string, unknown>) => {
          state.doc = { ...state.doc, ...patch };
        },
      }),
  };
  return db as unknown as Firestore;
}

const sender = () => ({ send: vi.fn(async () => 'ok') });
const DEVICE = { fcmToken: 'tok', characterIds: [7] };

describe('sendTestPush', () => {
  it('sends to the stored token of a device the caller is registered on', async () => {
    const push = sender();
    await sendTestPush(fakeDb(DEVICE), push, 7, { deviceId: 'd', fcmToken: 'evil' }, NOW);
    expect(push.send).toHaveBeenCalledWith({ token: 'tok', data: { test: '1' } });
  });

  it('refuses another Character’s device and an unknown one', async () => {
    const push = sender();
    for (const db of [fakeDb(DEVICE), fakeDb(undefined)]) {
      await expect(sendTestPush(db, push, 8, { deviceId: 'd' }, NOW)).rejects.toMatchObject({
        code: 'failed-precondition',
      });
    }
    expect(push.send).not.toHaveBeenCalled();
  });

  it('allows one per interval', async () => {
    const db = fakeDb(DEVICE);
    const push = sender();
    await sendTestPush(db, push, 7, { deviceId: 'd' }, NOW);
    await expect(sendTestPush(db, push, 7, { deviceId: 'd' }, NOW + 1)).rejects.toMatchObject({
      code: 'resource-exhausted',
    });
    await sendTestPush(db, push, 7, { deviceId: 'd' }, NOW + TEST_PUSH_INTERVAL_MS);
    expect(push.send).toHaveBeenCalledTimes(2);
  });

  it('rejects a missing or path-like device id', async () => {
    for (const deviceId of [undefined, '', 'a/b']) {
      await expect(
        sendTestPush(fakeDb(DEVICE), sender(), 7, { deviceId }, NOW)
      ).rejects.toMatchObject({ code: 'invalid-argument' });
    }
  });
});
