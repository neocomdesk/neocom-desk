import { db } from '@/db';
import type { ProjectionRow } from '@/engine/projection';
import { webPushSupport } from '@/sync/webPushSupport';
import { readNotificationPermission } from './permission';
import { recordPushFailure, settlePushRegistration } from './pushFailure';
import { recordSeenEveTypes } from './seenEveTypes';
import { recordProjectionUpload, recordServerSupport } from './pushReach';
import { useNotificationPreferences } from './preferencesStore';
import { quietHoursPayload } from './quietTime';
import type { ServerEventRegistration } from './serverEvents';
import { recordAlertsGrantScopes } from './alertsGrant';
import { routeRulesForServer } from './nearbyRouteRules';
import { planDigestUpload, saveDigestState } from './dailyDigestUpload';

export async function uploadProjectionRows(
  rowsByCharacter: ReadonlyMap<number, ProjectionRow[]>,
  eveTypesByCharacter: ReadonlyMap<number, readonly string[]>,
  serverEventsByCharacter: ReadonlyMap<number, ServerEventRegistration> = new Map()
): Promise<void> {
  if (webPushSupport() !== 'supported') return;
  if (readNotificationPermission() !== 'granted') return;

  try {
    const { registerDeviceForWebPush } = await import('@/sync/deviceRegistration');
    const registration = await navigator.serviceWorker.ready;
    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY ?? '';
    const { rows, digest, held } = await planDigestUpload(rowsByCharacter, [
      ...rowsByCharacter.keys(),
    ]);
    const result = await registerDeviceForWebPush(vapidKey, registration, rows, {
      digest,
      skipIfUnchanged: true,
      eveTypesByCharacter,
      serverEventsByCharacter,
      quietHours: quietHoursPayload(useNotificationPreferences.getState().value),
      routeRules: await routeRulesForServer(serverEventsByCharacter),
    });
    settlePushRegistration(result);
    if (digest && result) {
      await saveDigestState(held.filter((row) => result.registered.includes(row.characterId)));
    }
    await recordProjectionUpload(result, await db.characters.count());
    await recordServerSupport(result);
    await recordSeenEveTypes(result?.seenTypes);
    await recordAlertsGrantScopes(result);
  } catch (err) {
    console.error('Scheduled Push projection upload failed', err);
    void recordPushFailure(err);
  }
}

export async function unregisterProjectionRegistration(): Promise<void> {
  if (webPushSupport() !== 'supported') return;
  if (readNotificationPermission() !== 'granted') return;

  try {
    const { unregisterDeviceForWebPush } = await import('@/sync/deviceRegistration');
    await unregisterDeviceForWebPush();
  } catch (err) {
    console.error('Scheduled Push unregistration failed', err);
  }
}
