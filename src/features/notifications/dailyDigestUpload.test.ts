import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import type { ProjectionRow } from '@/engine/projection';
import { DEFAULT_NOTIFICATION_PREFERENCES, useNotificationPreferences } from './preferencesStore';
import { withDailyDigest } from './dailyDigestPrefs';
import { planDigestUpload, readSummarizedKeys, saveDigestState } from './dailyDigestUpload';
import { DIGEST_STATE_KEY } from './dailyDigestPush';

const NOW = Date.now();
const row = (eventId: ProjectionRow['eventId'], characterId: number): ProjectionRow => ({
  characterId,
  eventId,
  occurrenceKey: `${characterId}:${eventId}:1`,
  fireAt: NOW + 1000,
  title: 't',
  body: 'b',
});
const rows = new Map([
  [1, [row('industryJobComplete', 1), row('skillLevelComplete', 1)]],
  [2, [row('industryJobComplete', 2)]],
]);
const on = withDailyDigest(
  { ...DEFAULT_NOTIFICATION_PREFERENCES, perCharacter: { 2: { industryJobComplete: false } } },
  { enabled: true }
);

describe('planDigestUpload', () => {
  beforeEach(() => db.settings.clear());

  it('leaves rows untouched when off', async () => {
    useNotificationPreferences.setState({ value: DEFAULT_NOTIFICATION_PREFERENCES });
    const plan = await planDigestUpload(rows, [1, 2], NOW);
    expect(plan.rows).toBe(rows);
    expect(plan.digest).toBeNull();
  });

  it('holds only summary events a character has on, and lists them for popups', async () => {
    useNotificationPreferences.setState({ value: on });
    const plan = await planDigestUpload(rows, [1, 2], NOW);
    expect(plan.rows.get(1)?.map((r) => r.digestAt !== undefined)).toEqual([true, false]);
    expect(plan.rows.get(2)?.[0].digestAt).toBeUndefined();
    expect(await db.settings.get(DIGEST_STATE_KEY)).toBeUndefined();
    await saveDigestState(plan.held);

    expect((await readSummarizedKeys(on)).size).toBe(0);
    await db.settings.put({ key: 'notifications.dailyDigestSupported', value: true });
    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      value: { permission: 'granted' },
    });
    expect([...(await readSummarizedKeys(on))]).toEqual(['1:industryJobComplete:1']);
  });
});
